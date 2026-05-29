import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AtomRuntime } from "../src/core/AtomRuntime";
import { IndexSnapshotManager, runtimeNotStartedSnapshotDiagnostics } from "../src/core/runtime/IndexSnapshotManager";
import { INDEX_SNAPSHOT_MANIFEST_PATH, IndexSnapshotService } from "../src/index/index-snapshot";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import type { DiagnosticTraceEvent, SourceFileRecord } from "../src/types";

describe("IndexSnapshotManager", () => {
  it("shares runtime-not-started snapshot diagnostics with AtomRuntime", async () => {
    assert.deepEqual(runtimeNotStartedSnapshotDiagnostics(), {
      path: INDEX_SNAPSHOT_MANIFEST_PATH,
      exists: false,
      compatible: false,
      reason: "runtime-not-started"
    });

    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `snapshot-not-started-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });

    assert.deepEqual(await runtime.indexSnapshotDiagnostics(), runtimeNotStartedSnapshotDiagnostics());
  });

  it("exports and refreshes snapshot state while preserving telemetry keys", async () => {
    const adapter = new MemorySnapshotAdapter();
    const store = new MemoryIndexStore();
    await store.open();
    await store.upsertSourceFile(sourceFileRecord("journal/a.md", 10, 20));
    const telemetry: Record<string, number | string | boolean> = {};
    const traceEvents: string[] = [];
    const manager = new IndexSnapshotManager({
      service: new IndexSnapshotService(adapter, "vault-a", () => "contract@1"),
      getStore: () => store,
      listCurrentFiles: () => [{ path: "journal/a.md", stat: { mtime: 10, size: 20 } }],
      telemetry,
      trace: (entry) => traceEvents.push(`${entry.scope}.${entry.event}`)
    });

    assert.equal(await manager.exportManifest("test-export"), true);
    assert.equal(telemetry["index.snapshotExists"], true);
    assert.equal(telemetry["index.snapshotFileCount"], 1);
    assert.equal(traceEvents.includes("snapshot.export"), true);

    await manager.refreshState([{ path: "journal/a.md", stat: { mtime: 11, size: 20 } }]);

    assert.equal(telemetry["index.snapshotCompatible"], true);
    assert.equal(telemetry["index.snapshotChangedFiles"], 1);
    assert.equal(telemetry["index.snapshotDeletedFiles"], 0);
    assert.equal(manager.latestComparison()?.changed, 1);
    assert.equal(manager.latestDiagnostics()?.exists, true);
  });

  it("cancels and runs scheduled snapshot writes", async () => {
    const adapter = new MemorySnapshotAdapter();
    const store = new MemoryIndexStore();
    await store.open();
    await store.upsertSourceFile(sourceFileRecord("journal/a.md", 10, 20));
    const telemetry: Record<string, number | string | boolean> = {};
    const traces: Array<Omit<DiagnosticTraceEvent, "time">> = [];
    const manager = new IndexSnapshotManager({
      service: new IndexSnapshotService(adapter, "vault-a", () => "contract@1"),
      getStore: () => store,
      listCurrentFiles: () => [{ path: "journal/a.md", stat: { mtime: 10, size: 20 } }],
      telemetry,
      trace: (entry) => traces.push(entry),
      writeDelayMs: 5
    });

    manager.scheduleWrite("cancelled");
    manager.cancelScheduledWrite();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(telemetry["index.snapshotLastReason"], undefined);

    manager.scheduleWrite("scheduled");
    await new Promise((resolve) => setTimeout(resolve, 20));
    await manager.waitForPendingWrite();

    assert.equal(telemetry["index.snapshotLastReason"], "scheduled");
    assert.equal(telemetry["index.snapshotFileCount"], 1);
    assert.equal(traces.some((entry) => entry.scope === "snapshot" && entry.event === "write.scheduled"), true);
    assert.equal(traces.some((entry) => entry.scope === "snapshot" && entry.event === "write.end"), true);
  });
});

function sourceFileRecord(path: string, mtime: number, size: number): SourceFileRecord {
  return {
    path,
    mtime,
    size,
    contentHash: "hash",
    indexedAt: Date.now(),
    parserVersion: "1.0.2",
    contractFingerprint: "contract@1",
    schemaVersion: 4,
    status: "indexed"
  };
}

class MemorySnapshotAdapter {
  private readonly files = new Map<string, string>();
  private readonly dirs = new Set<string>();

  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.dirs.has(path);
  }

  async read(path: string): Promise<string> {
    const value = this.files.get(path);
    if (value === undefined) throw new Error(`Missing snapshot adapter file: ${path}`);
    return value;
  }

  async write(path: string, data: string): Promise<void> {
    this.files.set(path, data);
  }

  async mkdir(path: string): Promise<void> {
    this.dirs.add(path);
  }

  async rename(path: string, newPath: string): Promise<void> {
    const value = this.files.get(path);
    if (value === undefined) throw new Error(`Missing snapshot adapter file: ${path}`);
    this.files.delete(path);
    this.files.set(newPath, value);
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
    this.dirs.delete(path);
  }
}
