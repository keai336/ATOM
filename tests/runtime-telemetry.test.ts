import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  RUNTIME_TELEMETRY_KEYS,
  incrementRuntimeTelemetry,
  runtimeErrorTelemetryKey,
  runtimeTraceCountTelemetryKey,
  runtimeTraceLastMsTelemetryKey,
  setRuntimeTelemetry,
  type RuntimeTelemetry
} from "../src/core/runtime/RuntimeTelemetry";

describe("runtime telemetry keys", () => {
  it("keeps the existing telemetry key strings centralized", () => {
    const expected = [
      "index.backgroundScanCompletedAt",
      "index.backgroundScanError",
      "index.backgroundScanMs",
      "index.backgroundScanRunning",
      "index.backgroundTotalMs",
      "index.dirtyFiles",
      "index.lastDirtyPath",
      "index.lastDirtyReason",
      "index.lazyFlushCompletedAt",
      "index.lazyFlushDeletedFiles",
      "index.lazyFlushFiles",
      "index.lazyFlushMs",
      "index.lazyFlushReason",
      "index.rebuildCompletedAt",
      "index.rebuildMs",
      "index.rebuildRunning",
      "index.rebuildScanMs",
      "index.snapshotAddedFiles",
      "index.snapshotChangedFiles",
      "index.snapshotChangedRatio",
      "index.snapshotCompatible",
      "index.snapshotDeletedFiles",
      "index.snapshotExists",
      "index.snapshotFileCount",
      "index.snapshotLastReason",
      "index.snapshotLastWriteAt",
      "index.snapshotReadError",
      "index.snapshotWriteError",
      "index.snapshotWriteMs",
      "index.startupRebuildRequired",
      "index.startupRecoverMs",
      "index.startupRecoverReason",
      "index.startupRecoveredDeletedFiles",
      "index.startupRecoveredDirtyFiles",
      "index.startupStoredParserVersion",
      "index.startupStoredSchemaVersion",
      "index.vaultDeleteError",
      "projection.fullRefreshCount",
      "projection.fullRefreshMs",
      "projection.fullRefreshReason",
      "projection.maintenanceCompletedAt",
      "projection.maintenanceError",
      "projection.maintenanceMs",
      "projection.maintenanceTasks",
      "projection.startupFingerprint",
      "projection.startupVersionRebuildCount",
      "projection.startupVersionRebuildMs",
      "query.cacheGeneration",
      "query.cacheInvalidatedAt",
      "query.cacheInvalidationReason",
      "runtime.startMs",
      "runtime.startedAt"
    ];

    const actual = Object.values(RUNTIME_TELEMETRY_KEYS).sort();
    assert.deepEqual(actual, expected);
    assert.equal(new Set(actual).size, actual.length);
  });

  it("builds dynamic error and trace keys without changing their names", () => {
    assert.equal(runtimeErrorTelemetryKey("runtime", "start"), "error.runtime.start");
    assert.equal(runtimeTraceCountTelemetryKey("dirty", "flush.end"), "trace.dirty.flush.end.count");
    assert.equal(runtimeTraceLastMsTelemetryKey("dirty", "flush.end"), "trace.dirty.flush.end.lastMs");

    const telemetry: RuntimeTelemetry = {};
    setRuntimeTelemetry(telemetry, RUNTIME_TELEMETRY_KEYS.runtimeStartMs, 12);
    setRuntimeTelemetry(telemetry, runtimeErrorTelemetryKey("runtime", "start"), "failed");
    incrementRuntimeTelemetry(telemetry, runtimeTraceCountTelemetryKey("runtime", "start"));
    incrementRuntimeTelemetry(telemetry, runtimeTraceCountTelemetryKey("runtime", "start"));

    assert.equal(telemetry["runtime.startMs"], 12);
    assert.equal(telemetry["error.runtime.start"], "failed");
    assert.equal(telemetry["trace.runtime.start.count"], 2);
  });

  it("routes runtime telemetry writes through the shared helper module", () => {
    for (const file of [
      "src/core/AtomRuntime.ts",
      "src/core/runtime/IndexSnapshotManager.ts",
      "src/core/runtime/ProjectionMaintenance.ts",
      "src/core/runtime/RuntimeSnapshotRecovery.ts",
      "src/core/runtime/VaultEventController.ts"
    ]) {
      const source = readFileSync(file, "utf8");
      assert.doesNotMatch(source, /telemetry\["(?:runtime|index|projection|query)\./, `${file} should not write static telemetry keys directly`);
      assert.doesNotMatch(source, /`error\.\$\{/, `${file} should not build error telemetry keys inline`);
      assert.doesNotMatch(source, /`trace\.\$\{/, `${file} should not build trace telemetry keys inline`);
    }
  });
});
