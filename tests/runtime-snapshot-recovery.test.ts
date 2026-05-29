import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../src/constants";
import {
  recoverDirtySourcesFromStoredStats,
  type RuntimeSnapshotRecoveryIndexer,
  type RuntimeSnapshotRecoveryInput,
  type RuntimeSnapshotRecoveryStore
} from "../src/core/runtime/RuntimeSnapshotRecovery";
import type { RuntimeTelemetry } from "../src/core/runtime/RuntimeTelemetry";
import type { IndexSnapshotDiagnostics } from "../src/index/index-snapshot";
import type { SourceFileInfo } from "../src/source/SourceAdapter";
import type { DiagnosticTraceEvent, SourceFileRecord } from "../src/types";

describe("RuntimeSnapshotRecovery", () => {
  it("skips startup recovery while background indexing owns reconciliation", async () => {
    const calls = recoveryCalls({
      enableBackgroundIndex: true,
      currentFiles: [sourceFile("journal/a.md")],
      storedFiles: [sourceRecord("journal/a.md")],
      snapshotExists: true
    });

    const result = await recoverDirtySourcesFromStoredStats(calls.input);

    assert.deepEqual(result, { recovered: 0, deleted: 0, skippedReason: "background-index-enabled" });
    assert.equal(calls.store.listCalls, 0);
    assert.deepEqual(calls.refreshes, []);
    assert.deepEqual(calls.telemetry, {});
    assert.equal(calls.traces[0]?.event, "startupRecover.skip");
    assert.equal(calls.traces[0]?.details?.reason, "background-index-enabled");
  });

  it("marks all current files dirty when a manifest exists but the database is empty", async () => {
    const calls = recoveryCalls({
      currentFiles: [sourceFile("journal/a.md"), sourceFile("journal/b.md")],
      storedFiles: [],
      snapshotExists: true
    });

    const result = await recoverDirtySourcesFromStoredStats(calls.input);

    assert.deepEqual(result, { recovered: 2, deleted: 0, recoverReason: "db-empty-manifest-present" });
    assert.deepEqual(calls.refreshes, [["journal/a.md", "journal/b.md"]]);
    assert.deepEqual(calls.dirtyMarks, [
      { path: "journal/a.md", reason: "startup-snapshot-db-empty" },
      { path: "journal/b.md", reason: "startup-snapshot-db-empty" }
    ]);
    assert.equal(calls.telemetry["index.startupRecoveredDirtyFiles"], 2);
    assert.equal(calls.telemetry["index.startupRecoveredDeletedFiles"], 0);
    assert.equal(calls.telemetry["index.startupRecoverReason"], "db-empty-manifest-present");
    assert.equal(calls.traces.some((trace) => trace.event === "startupRecover.end" && trace.details?.reason === "db-empty-manifest-present"), true);
  });

  it("skips without telemetry when neither indexed records nor a snapshot exist", async () => {
    const calls = recoveryCalls({
      currentFiles: [sourceFile("journal/a.md")],
      storedFiles: [],
      snapshotExists: false
    });

    const result = await recoverDirtySourcesFromStoredStats(calls.input);

    assert.deepEqual(result, { recovered: 0, deleted: 0, skippedReason: "no-indexed-files-no-snapshot" });
    assert.deepEqual(calls.refreshes, [["journal/a.md"]]);
    assert.deepEqual(calls.dirtyMarks, []);
    assert.deepEqual(calls.deletedPaths, []);
    assert.deepEqual(calls.telemetry, {});
    assert.equal(calls.traces[0]?.event, "startupRecover.skip");
    assert.equal(calls.traces[0]?.details?.reason, "no-indexed-files-no-snapshot");
  });

  it("recovers stat/schema/contract drift and deletes missing indexed files incrementally", async () => {
    const calls = recoveryCalls({
      currentFiles: [
        sourceFile("journal/current.md", 1, 1),
        sourceFile("journal/changed.md", 2, 1),
        sourceFile("journal/previously-deleted.md", 4, 1),
        sourceFile("journal/stale-contract.md", 5, 1)
      ],
      storedFiles: [
        sourceRecord("journal/current.md", { mtime: 1, size: 1 }),
        sourceRecord("journal/changed.md", { mtime: 1, size: 1 }),
        sourceRecord("journal/missing.md", { mtime: 3, size: 1 }),
        sourceRecord("journal/previously-deleted.md", { mtime: 4, size: 1, status: "deleted" }),
        sourceRecord("journal/deleted-and-still-missing.md", { mtime: 4, size: 1, status: "deleted" }),
        sourceRecord("journal/stale-contract.md", { mtime: 5, size: 1, contractFingerprint: "contract@0" })
      ],
      snapshotExists: true
    });

    const result = await recoverDirtySourcesFromStoredStats(calls.input);

    assert.deepEqual(result, { recovered: 3, deleted: 1 });
    assert.deepEqual(calls.dirtyMarks, [
      { path: "journal/changed.md", reason: "startup-recover" },
      { path: "journal/previously-deleted.md", reason: "startup-recover" },
      { path: "journal/stale-contract.md", reason: "startup-recover" }
    ]);
    assert.deepEqual(calls.deletedPaths, ["journal/missing.md"]);
    assert.equal(calls.telemetry["index.startupRecoveredDirtyFiles"], 3);
    assert.equal(calls.telemetry["index.startupRecoveredDeletedFiles"], 1);
    assert.equal(calls.telemetry["index.startupRecoverReason"], undefined);
    assert.equal(calls.traces.some((trace) => trace.event === "startupRecover.end" && trace.details?.recovered === 3), true);
  });
});

function recoveryCalls(options: {
  enableBackgroundIndex?: boolean;
  currentFiles: SourceFileInfo[];
  storedFiles: SourceFileRecord[];
  snapshotExists: boolean;
}) {
  const telemetry: RuntimeTelemetry = {};
  const traces: Array<Omit<DiagnosticTraceEvent, "time"> & { time?: number }> = [];
  const dirtyMarks: Array<{ path: string; reason: string }> = [];
  const deletedPaths: string[] = [];
  const refreshes: string[][] = [];
  const store = new RecordingStore(options.storedFiles);
  const indexer = new RecordingIndexer(deletedPaths);
  const diagnostics: IndexSnapshotDiagnostics = {
    path: ".obsidian/plugins/atom/.atom/index-snapshot.json",
    exists: options.snapshotExists,
    compatible: options.snapshotExists,
    reason: options.snapshotExists ? undefined : "missing"
  };
  const input = {
    enableBackgroundIndex: options.enableBackgroundIndex ?? false,
    contractFingerprint: "contract@1",
    source: {
      listMarkdownFiles: () => options.currentFiles
    },
    store,
    indexer,
    telemetry,
    trace: (entry) => traces.push(entry),
    markSourceDirty: (file, reason) => dirtyMarks.push({ path: file.path, reason }),
    refreshIndexSnapshotState: async (files) => {
      refreshes.push(files.map((file) => file.path));
    },
    latestSnapshotDiagnostics: () => diagnostics
  } satisfies RuntimeSnapshotRecoveryInput;
  return {
    input,
    store,
    telemetry,
    traces,
    dirtyMarks,
    deletedPaths,
    refreshes
  };
}

function sourceFile(path: string, mtime = 1, size = 1): SourceFileInfo {
  return {
    path,
    basename: path.split("/").pop()?.replace(/\.md$/i, "") ?? path,
    extension: "md",
    stat: { mtime, size }
  };
}

function sourceRecord(path: string, overrides: Partial<SourceFileRecord> = {}): SourceFileRecord {
  return {
    path,
    mtime: 1,
    size: 1,
    contentHash: "hash",
    indexedAt: 1,
    parserVersion: PARSER_VERSION,
    contractFingerprint: "contract@1",
    schemaVersion: INDEX_SCHEMA_VERSION,
    status: "indexed",
    ...overrides
  };
}

class RecordingStore implements RuntimeSnapshotRecoveryStore {
  listCalls = 0;

  constructor(private readonly files: SourceFileRecord[]) {}

  async listSourceFiles(): Promise<SourceFileRecord[]> {
    this.listCalls += 1;
    return this.files;
  }
}

class RecordingIndexer implements RuntimeSnapshotRecoveryIndexer {
  constructor(private readonly deletedPaths: string[]) {}

  async deleteFile(path: string): Promise<void> {
    this.deletedPaths.push(path);
  }
}
