import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DirtySourceTracker } from "../src/core/runtime/DirtySourceTracker";
import {
  flushQueuedDirtySourceFiles,
  flushSelectedDirtySourceFiles,
  type RuntimeDirtyFlushInput,
  type RuntimeDirtyFlushIndexer
} from "../src/core/runtime/RuntimeDirtyFlush";
import type { RuntimeTelemetry } from "../src/core/runtime/RuntimeTelemetry";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../src/source/SourceAdapter";
import type { DiagnosticTraceEvent, MarkdownFileSnapshot } from "../src/types";

describe("RuntimeDirtyFlush", () => {
  it("flushes selected dirty files through foreground live and missing paths", async () => {
    const live = sourceFile("journal/live.md");
    const missing = sourceFile("journal/missing.md");
    const tracker = new DirtySourceTracker(10);
    tracker.mark(live, "test");
    tracker.mark(missing, "test");
    const source = new MemorySourceAdapter([live]);
    const indexer = new RecordingIndexer();
    const calls = runtimeCalls(tracker, source, indexer);

    const flushed = await flushSelectedDirtySourceFiles(calls.input, "query", [live.path, missing.path]);

    assert.equal(flushed, true);
    assert.deepEqual(indexer.deleted, [missing.path]);
    assert.deepEqual(indexer.snapshots, [live.path]);
    assert.deepEqual(indexer.reindexedPaths, []);
    assert.equal(tracker.size(), 0);
    assert.equal(calls.telemetry["index.dirtyFiles"], 0);
    assert.equal(calls.telemetry["index.lazyFlushFiles"], 2);
    assert.equal(calls.telemetry["index.lazyFlushDeletedFiles"], 1);
    assert.equal(calls.telemetry["index.lazyFlushReason"], "query");
    assert.deepEqual(calls.invalidations, ["dirty:query"]);
    assert.deepEqual(calls.snapshotWrites, ["dirty:query"]);
    assert.deepEqual(calls.notifications, [{ immediate: true }]);
    assert.equal(calls.traces.some((trace) => trace.scope === "dirty" && trace.event === "flush.end"), true);
  });

  it("flushes queued dirty files through source path reindexing", async () => {
    const first = sourceFile("journal/a.md");
    const second = sourceFile("journal/b.md");
    const tracker = new DirtySourceTracker(10);
    tracker.mark(first, "test");
    tracker.mark(second, "test");
    const source = new MemorySourceAdapter([first, second]);
    const indexer = new RecordingIndexer();
    const calls = runtimeCalls(tracker, source, indexer);

    const flushed = await flushQueuedDirtySourceFiles(calls.input, "lazy-background");

    assert.equal(flushed, true);
    assert.deepEqual(indexer.reindexedPaths, [[first.path, second.path]]);
    assert.deepEqual(indexer.deleted, []);
    assert.deepEqual(indexer.snapshots, []);
    assert.equal(tracker.size(), 0);
    assert.equal(calls.telemetry["index.dirtyFiles"], 0);
    assert.equal(calls.telemetry["index.lazyFlushFiles"], 2);
    assert.equal(calls.telemetry["index.lazyFlushDeletedFiles"], undefined);
    assert.equal(calls.telemetry["index.lazyFlushReason"], "lazy-background");
    assert.deepEqual(calls.invalidations, ["dirty:lazy-background"]);
    assert.deepEqual(calls.snapshotWrites, ["dirty:lazy-background"]);
  });

  it("returns false without side effects when no dirty entries are selected", async () => {
    const tracker = new DirtySourceTracker(10);
    const source = new MemorySourceAdapter([]);
    const indexer = new RecordingIndexer();
    const calls = runtimeCalls(tracker, source, indexer);

    assert.equal(await flushSelectedDirtySourceFiles(calls.input, "query", ["missing.md"]), false);
    assert.equal(await flushQueuedDirtySourceFiles(calls.input, "lazy-background"), false);
    assert.deepEqual(calls.telemetry, {});
    assert.deepEqual(calls.invalidations, []);
    assert.deepEqual(calls.snapshotWrites, []);
    assert.deepEqual(calls.notifications, []);
    assert.deepEqual(calls.traces, []);
  });
});

function runtimeCalls(tracker: DirtySourceTracker, source: MemorySourceAdapter, indexer: RecordingIndexer) {
  const telemetry: RuntimeTelemetry = {};
  const traces: Array<Omit<DiagnosticTraceEvent, "time"> & { time?: number }> = [];
  const notifications: Array<{ immediate?: boolean }> = [];
  const invalidations: string[] = [];
  const snapshotWrites: string[] = [];
  const input = {
    dirtySources: tracker,
    source,
    indexer,
    telemetry,
    trace: (entry) => traces.push(entry),
    notifyStatusListeners: (options) => notifications.push(options),
    invalidateQueryCache: (reason) => invalidations.push(reason),
    scheduleIndexSnapshotWrite: (reason) => snapshotWrites.push(reason)
  } satisfies RuntimeDirtyFlushInput;
  return {
    telemetry,
    traces,
    notifications,
    invalidations,
    snapshotWrites,
    input
  };
}

function sourceFile(path: string): SourceFileInfo {
  return {
    path,
    basename: path.split("/").pop()?.replace(/\.md$/i, "") ?? path,
    extension: "md",
    stat: { mtime: 1, size: 1 }
  };
}

class RecordingIndexer implements RuntimeDirtyFlushIndexer {
  readonly deleted: string[] = [];
  readonly snapshots: string[] = [];
  readonly reindexedPaths: string[][] = [];

  async deleteFile(path: string): Promise<void> {
    this.deleted.push(path);
  }

  async reindexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void> {
    this.snapshots.push(snapshot.path);
  }

  async reindexSourcePaths(paths: string[]): Promise<void> {
    this.reindexedPaths.push([...paths]);
  }
}

class MemorySourceAdapter implements SourceAdapter {
  private readonly files: Map<string, SourceFileInfo>;

  constructor(files: SourceFileInfo[]) {
    this.files = new Map(files.map((file) => [file.path, file]));
  }

  listMarkdownFiles(): SourceFileInfo[] {
    return [...this.files.values()];
  }

  async readFile(path: string): Promise<MarkdownFileSnapshot> {
    const file = this.files.get(path);
    if (!file) throw new Error(`Missing file: ${path}`);
    return {
      path: file.path,
      basename: file.basename,
      stat: file.stat,
      content: "",
      frontmatter: {}
    };
  }

  statFile(path: string): SourceFileInfo | null {
    return this.files.get(path) ?? null;
  }

  getCurrentFile(): SourceFileInfo | null {
    return null;
  }

  onVaultEvent(_callback: (event: VaultEvent) => void): () => void {
    return () => {};
  }
}
