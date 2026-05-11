import type { TFile, Vault, MetadataCache } from "obsidian";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION, contractFingerprint } from "../constants";
import { createDefaultContractRegistry } from "../contracts/builtin-contracts";
import type { ContractRegistry } from "../contracts/contract-registry";
import { MarkdownParserRuntime } from "../parser/markdown-parser";
import { stableHash } from "../parser/hash";
import type { DiagnosticsSnapshot, MarkdownFileSnapshot } from "../types";
import type { IndexStore } from "./index-store";

export interface SourceIndexerOptions {
  vault?: Vault;
  metadataCache?: MetadataCache;
  store: IndexStore;
  parser?: MarkdownParserRuntime;
  contracts?: ContractRegistry;
  batchSize: number;
  getDiagnosticsBase: () => Omit<DiagnosticsSnapshot, "queuePending" | "queueCompleted" | "lastIndexDuration" | "errors" | "warnings">;
}

export interface IndexerQueueState {
  pending: number;
  completed: number;
  lastIndexDuration: number;
  errors: string[];
  warnings: string[];
}

export class SourceIndexer {
  private readonly parser: MarkdownParserRuntime;
  private readonly contracts: ContractRegistry;
  private readonly queue = new Map<string, TFile | MarkdownFileSnapshot>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private state: IndexerQueueState = {
    pending: 0,
    completed: 0,
    lastIndexDuration: 0,
    errors: [],
    warnings: []
  };

  constructor(private readonly options: SourceIndexerOptions) {
    this.parser = options.parser ?? new MarkdownParserRuntime();
    this.contracts = options.contracts ?? createDefaultContractRegistry();
  }

  queueState(): IndexerQueueState {
    return { ...this.state, errors: [...this.state.errors], warnings: [...this.state.warnings] };
  }

  async fullRebuild(): Promise<void> {
    const started = Date.now();
    await this.options.store.reset();
    if (!this.options.vault) {
      this.state.lastIndexDuration = Date.now() - started;
      return;
    }
    const files = this.options.vault.getMarkdownFiles();
    for (const file of files) this.queue.set(file.path, file);
    await this.drainQueue();
    await this.options.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.options.store.setMeta("parserVersion", PARSER_VERSION);
    await this.options.store.setMeta("contractFingerprint", contractFingerprint());
    await this.options.store.setMeta("lastFullIndexAt", Date.now());
    this.state.lastIndexDuration = Date.now() - started;
  }

  async scanVault(): Promise<void> {
    if (!this.options.vault) return;
    const started = Date.now();
    const current = new Map(this.options.vault.getMarkdownFiles().map((file) => [file.path, file]));
    const existing = await this.options.store.listSourceFiles();
    for (const file of current.values()) {
      const previous = await this.options.store.getSourceFile(file.path);
      if (!previous || previous.status !== "indexed" || previous.mtime !== file.stat.mtime || previous.size !== file.stat.size) {
        this.queue.set(file.path, file);
      }
    }
    for (const record of existing) {
      if (record.status !== "deleted" && !current.has(record.path)) {
        await this.options.store.deleteFileIndex(record.path);
      }
    }
    await this.drainQueue();
    this.state.lastIndexDuration = Date.now() - started;
  }

  enqueueFile(file: TFile | MarkdownFileSnapshot, debounceMs = 250): void {
    this.queue.set(file.path, file);
    this.state.pending = this.queue.size;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.drainQueue();
    }, debounceMs);
  }

  async deleteFile(path: string): Promise<void> {
    await this.options.store.deleteFileIndex(path);
    await this.options.store.markProjectionDirty({ dependencies: [path] });
  }

  async reindexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void> {
    await this.indexSnapshot(snapshot);
  }

  async diagnostics(): Promise<DiagnosticsSnapshot> {
    const base = this.options.getDiagnosticsBase();
    return {
      ...base,
      queuePending: this.state.pending,
      queueCompleted: this.state.completed,
      lastIndexDuration: this.state.lastIndexDuration,
      errors: [...this.state.errors],
      warnings: [...this.state.warnings]
    };
  }

  private async drainQueue(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const started = Date.now();
    try {
      while (this.queue.size > 0) {
        const batch = Array.from(this.queue.values()).slice(0, Math.max(1, this.options.batchSize));
        for (const item of batch) this.queue.delete(item.path);
        this.state.pending = this.queue.size;
        for (const item of batch) {
          try {
            const snapshot = await this.toSnapshot(item);
            const previous = await this.options.store.getSourceFile(snapshot.path);
            const hash = await stableHash(snapshot.content);
            if (previous && previous.contentHash === hash && previous.parserVersion === PARSER_VERSION && previous.contractFingerprint === contractFingerprint()) {
              continue;
            }
            await this.indexSnapshot(snapshot);
            this.state.completed += 1;
          } catch (error) {
            this.state.errors.push(error instanceof Error ? error.message : String(error));
          }
        }
        await nextTick();
      }
    } finally {
      this.state.lastIndexDuration = Date.now() - started;
      this.running = false;
    }
  }

  private async indexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void> {
    const parsed = await this.parser.parse(snapshot);
    const extensions = this.contracts.apply(parsed.atoms, parsed.objects);
    const warnings = extensions.flatMap((extension) => extension.warnings.map((warning) => `${extension.namespace}:${warning.message}`));
    this.state.warnings.push(...warnings);
    await this.options.store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    await this.options.store.markProjectionDirty({ dependencies: [snapshot.path] });
  }

  private async toSnapshot(item: TFile | MarkdownFileSnapshot): Promise<MarkdownFileSnapshot> {
    if ("content" in item) return item;
    if (!this.options.vault) throw new Error("Vault is required to read TFile content");
    const content = await this.options.vault.cachedRead(item);
    const metadata = this.options.metadataCache?.getFileCache(item)?.frontmatter ?? {};
    return {
      path: item.path,
      basename: item.basename,
      stat: {
        mtime: item.stat.mtime,
        size: item.stat.size
      },
      content,
      frontmatter: metadata
    };
  }
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

