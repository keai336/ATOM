import type { DataAdapter } from "obsidian";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION, PLUGIN_ID } from "../constants";
import { PLUGIN_VERSION } from "../core/version";
import type { IndexStore } from "./index-store";
import type { SourceFileRecord } from "../types";

export const INDEX_SNAPSHOT_VERSION = 1;
export const INDEX_SNAPSHOT_MANIFEST_PATH = `.obsidian/plugins/${PLUGIN_ID}/.lifeos/index-snapshots/lifeos-index-manifest.json`;
export const LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH = ".lifeos/index-snapshots/lifeos-index-manifest.json";

export interface IndexSnapshotManifest {
  snapshotVersion: number;
  pluginVersion: string;
  schemaVersion: number;
  parserVersion: string;
  contractFingerprint: string;
  createdAt: number;
  deviceId?: string;
  vaultId: string;
  files: IndexSnapshotFile[];
  stats: {
    sourceFiles: number;
    atoms: number;
    objects: number;
    extensions: number;
    projections: number;
    dirtyProjections: number;
  };
}

export interface IndexSnapshotFile {
  path: string;
  mtime: number;
  size: number;
  contentHash: string;
  status: SourceFileRecord["status"];
}

export interface IndexSnapshotDiagnostics {
  path: string;
  exists: boolean;
  compatible: boolean;
  reason?: string;
  snapshotVersion?: number;
  pluginVersion?: string;
  schemaVersion?: number;
  parserVersion?: string;
  contractFingerprint?: string;
  createdAt?: number;
  fileCount?: number;
  stats?: IndexSnapshotManifest["stats"];
  lastWriteAt?: number;
  lastWriteReason?: string;
  lastWriteError?: string;
}

export interface IndexSnapshotComparison {
  compatible: boolean;
  reason?: string;
  changed: number;
  deleted: number;
  added: number;
  totalMarkdown: number;
  changedRatio: number;
}

export interface SnapshotAdapter {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
  mkdir(path: string): Promise<void>;
  rename(path: string, newPath: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export class IndexSnapshotService {
  private lastDiagnostics: Partial<IndexSnapshotDiagnostics> = {};

  constructor(
    private readonly adapter: SnapshotAdapter | null,
    private readonly vaultId: string,
    private readonly getContractFingerprint: () => string
  ) {}

  async exportManifest(store: IndexStore, reason = "manual"): Promise<IndexSnapshotManifest | null> {
    if (!this.adapter) {
      this.lastDiagnostics = {
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: false,
        compatible: false,
        reason: "adapter-unavailable",
        lastWriteError: "Vault adapter is unavailable."
      };
      return null;
    }
    try {
      const manifest = await this.buildManifest(store);
      const path = INDEX_SNAPSHOT_MANIFEST_PATH;
      await ensureDirectory(this.adapter, parentPath(path));
      const tmpPath = `${path}.tmp`;
      await this.adapter.write(tmpPath, JSON.stringify(manifest, null, 2));
      if (await this.adapter.exists(path)) {
        await this.adapter.remove(path);
      }
      await this.adapter.rename(tmpPath, path);
      this.lastDiagnostics = {
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: true,
        compatible: true,
        reason,
        snapshotVersion: manifest.snapshotVersion,
        pluginVersion: manifest.pluginVersion,
        schemaVersion: manifest.schemaVersion,
        parserVersion: manifest.parserVersion,
        contractFingerprint: manifest.contractFingerprint,
        createdAt: manifest.createdAt,
        fileCount: manifest.files.length,
        stats: manifest.stats,
        lastWriteAt: Date.now(),
        lastWriteReason: reason
      };
      return manifest;
    } catch (error) {
      this.lastDiagnostics = {
        ...this.lastDiagnostics,
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: false,
        compatible: false,
        lastWriteError: error instanceof Error ? error.message : String(error)
      };
      throw error;
    }
  }

  async readManifest(): Promise<IndexSnapshotManifest | null> {
    const path = await this.readableManifestPath();
    if (!this.adapter || !path) {
      return null;
    }
    const raw = await this.adapter.read(path);
    return parseManifest(raw);
  }

  async diagnostics(): Promise<IndexSnapshotDiagnostics> {
    if (!this.adapter) {
      return {
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: false,
        compatible: false,
        reason: "adapter-unavailable",
        ...this.lastDiagnostics
      };
    }
    try {
      const path = await this.readableManifestPath();
      const manifest = path ? parseManifest(await this.adapter.read(path)) : null;
      if (!manifest) {
        return {
          path: INDEX_SNAPSHOT_MANIFEST_PATH,
          exists: false,
          compatible: false,
          reason: "missing",
          ...this.lastDiagnostics
        };
      }
      const compatibility = this.compatibility(manifest);
      return {
        path: path ?? INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: true,
        compatible: compatibility.compatible,
        reason: compatibility.reason,
        snapshotVersion: manifest.snapshotVersion,
        pluginVersion: manifest.pluginVersion,
        schemaVersion: manifest.schemaVersion,
        parserVersion: manifest.parserVersion,
        contractFingerprint: manifest.contractFingerprint,
        createdAt: manifest.createdAt,
        fileCount: manifest.files.length,
        stats: manifest.stats,
        lastWriteAt: this.lastDiagnostics.lastWriteAt,
        lastWriteReason: this.lastDiagnostics.lastWriteReason,
        lastWriteError: this.lastDiagnostics.lastWriteError
      };
    } catch (error) {
      return {
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: true,
        compatible: false,
        reason: error instanceof Error ? error.message : String(error),
        lastWriteAt: this.lastDiagnostics.lastWriteAt,
        lastWriteReason: this.lastDiagnostics.lastWriteReason,
        lastWriteError: this.lastDiagnostics.lastWriteError
      };
    }
  }

  compare(manifest: IndexSnapshotManifest | null, currentFiles: Array<{ path: string; stat: { mtime: number; size: number } }>): IndexSnapshotComparison {
    if (!manifest) {
      return { compatible: false, reason: "missing", changed: 0, deleted: 0, added: 0, totalMarkdown: currentFiles.length, changedRatio: 0 };
    }
    const compatibility = this.compatibility(manifest);
    const manifestByPath = new Map(manifest.files.map((file) => [file.path, file]));
    const currentByPath = new Map(currentFiles.map((file) => [file.path, file]));
    let changed = 0;
    let added = 0;
    for (const file of currentFiles) {
      const previous = manifestByPath.get(file.path);
      if (!previous) {
        added += 1;
      } else if (previous.mtime !== file.stat.mtime || previous.size !== file.stat.size) {
        changed += 1;
      }
    }
    let deleted = 0;
    for (const file of manifest.files) {
      if (file.status !== "deleted" && !currentByPath.has(file.path)) deleted += 1;
    }
    const total = Math.max(currentFiles.length, manifest.files.length, 1);
    return {
      compatible: compatibility.compatible,
      reason: compatibility.reason,
      changed,
      deleted,
      added,
      totalMarkdown: currentFiles.length,
      changedRatio: Math.round(((changed + deleted + added) / total) * 10000) / 10000
    };
  }

  private async buildManifest(store: IndexStore): Promise<IndexSnapshotManifest> {
    const [sourceFiles, stats] = await Promise.all([
      store.listSourceFiles(),
      store.stats()
    ]);
    return {
      snapshotVersion: INDEX_SNAPSHOT_VERSION,
      pluginVersion: PLUGIN_VERSION,
      schemaVersion: INDEX_SCHEMA_VERSION,
      parserVersion: PARSER_VERSION,
      contractFingerprint: this.getContractFingerprint(),
      createdAt: Date.now(),
      vaultId: this.vaultId,
      files: sourceFiles.map((file) => ({
        path: file.path,
        mtime: file.mtime,
        size: file.size,
        contentHash: file.contentHash,
        status: file.status
      })),
      stats
    };
  }

  private compatibility(manifest: IndexSnapshotManifest): { compatible: boolean; reason?: string } {
    if (manifest.snapshotVersion !== INDEX_SNAPSHOT_VERSION) return { compatible: false, reason: "snapshot-version-mismatch" };
    if (manifest.schemaVersion !== INDEX_SCHEMA_VERSION) return { compatible: false, reason: "schema-version-mismatch" };
    if (manifest.parserVersion !== PARSER_VERSION) return { compatible: false, reason: "parser-version-mismatch" };
    if (manifest.contractFingerprint !== this.getContractFingerprint()) return { compatible: false, reason: "contract-fingerprint-mismatch" };
    if (manifest.vaultId !== this.vaultId) return { compatible: false, reason: "vault-id-mismatch" };
    return { compatible: true };
  }

  private async readableManifestPath(): Promise<string | null> {
    if (!this.adapter) return null;
    if (await this.adapter.exists(INDEX_SNAPSHOT_MANIFEST_PATH)) return INDEX_SNAPSHOT_MANIFEST_PATH;
    if (await this.adapter.exists(LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH)) return LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH;
    return null;
  }
}

export function snapshotAdapterFromDataAdapter(adapter: DataAdapter | undefined): SnapshotAdapter | null {
  if (!adapter) return null;
  return adapter as unknown as SnapshotAdapter;
}

function parseManifest(raw: string): IndexSnapshotManifest {
  const value = JSON.parse(raw) as Partial<IndexSnapshotManifest>;
  if (!value || typeof value !== "object") throw new Error("Invalid index snapshot manifest.");
  if (!Array.isArray(value.files)) throw new Error("Invalid index snapshot manifest files.");
  return value as IndexSnapshotManifest;
}

async function ensureDirectory(adapter: SnapshotAdapter, dir: string): Promise<void> {
  if (!dir || await adapter.exists(dir)) return;
  const parent = parentPath(dir);
  if (parent && !(await adapter.exists(parent))) await ensureDirectory(adapter, parent);
  await adapter.mkdir(dir);
}

function parentPath(path: string): string {
  return path.split("/").slice(0, -1).join("/");
}
