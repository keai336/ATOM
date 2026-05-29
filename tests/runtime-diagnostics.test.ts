import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runtimeDiagnosticsSnapshot } from "../src/core/runtime/RuntimeDiagnostics";
import { MemoryIndexStore } from "../src/index/memory-index-store";

describe("runtime diagnostics assembly", () => {
  it("assembles queue, app diagnostics, snapshot metadata, telemetry, and trace outside AtomRuntime", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    await store.upsertSourceFile({
      path: "journal/day.md",
      mtime: 1,
      size: 1,
      contentHash: "hash",
      indexedAt: 1,
      parserVersion: "test",
      contractFingerprint: "contract@test",
      schemaVersion: 4,
      status: "indexed"
    });
    const telemetry = { "runtime.startMs": 12 };

    const snapshot = await runtimeDiagnosticsSnapshot({
      store,
      queue: {
        pending: 2,
        completed: 3,
        failed: 1,
        running: true,
        paused: false,
        lastIndexDuration: 44,
        errors: ["failed file"],
        warnings: ["parser warning"]
      },
      contractFingerprint: "contract@test",
      applicationContracts: {
        contractCount: 1,
        templateCount: 2,
        viewCount: 3,
        resourceCount: 4,
        warningCount: 0,
        warnings: [],
        semanticConflictCount: 0,
        semanticConflicts: []
      },
      applicationPackages: {
        appCount: 1,
        atomDefinitionCount: 2,
        objectDefinitionCount: 3,
        consumeBindingCount: 4,
        queryPlanCount: 5,
        warningCount: 0,
        warnings: []
      },
      storeBackend: "memory",
      indexSnapshot: {
        path: ".obsidian/plugins/atom/.atom/index-snapshots/current.json",
        exists: true,
        compatible: true,
        fileCount: 1
      },
      indexSnapshotComparison: {
        compatible: true,
        changed: 0,
        deleted: 0,
        added: 0,
        totalMarkdown: 1,
        changedRatio: 0
      },
      telemetry,
      debugTrace: [{ scope: "runtime", event: "start", time: 1 }]
    });

    telemetry["runtime.startMs"] = 99;
    assert.equal(snapshot.sourceFiles, 1);
    assert.equal(snapshot.queuePending, 2);
    assert.equal(snapshot.queueCompleted, 3);
    assert.equal(snapshot.queueFailed, 1);
    assert.equal(snapshot.lastIndexDuration, 44);
    assert.equal(snapshot.contractFingerprint, "contract@test");
    assert.equal(snapshot.applicationContracts?.contractCount, 1);
    assert.equal(snapshot.applicationPackages?.queryPlanCount, 5);
    assert.equal(snapshot.indexSnapshot?.exists, true);
    assert.equal(snapshot.indexSnapshotComparison?.totalMarkdown, 1);
    assert.equal(snapshot.telemetry?.["runtime.startMs"], 12);
    assert.equal(snapshot.debugTrace?.[0]?.event, "start");
  });
});
