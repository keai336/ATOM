export type RuntimeTelemetryValue = number | string | boolean;
export type RuntimeTelemetry = Record<string, RuntimeTelemetryValue>;

export const RUNTIME_TELEMETRY_KEYS = {
  runtimeStartMs: "runtime.startMs",
  runtimeStartedAt: "runtime.startedAt",

  indexRebuildRunning: "index.rebuildRunning",
  indexRebuildScanMs: "index.rebuildScanMs",
  indexRebuildMs: "index.rebuildMs",
  indexRebuildCompletedAt: "index.rebuildCompletedAt",
  indexBackgroundScanRunning: "index.backgroundScanRunning",
  indexBackgroundScanMs: "index.backgroundScanMs",
  indexBackgroundTotalMs: "index.backgroundTotalMs",
  indexBackgroundScanCompletedAt: "index.backgroundScanCompletedAt",
  indexBackgroundScanError: "index.backgroundScanError",
  indexStartupRebuildRequired: "index.startupRebuildRequired",
  indexStartupStoredSchemaVersion: "index.startupStoredSchemaVersion",
  indexStartupStoredParserVersion: "index.startupStoredParserVersion",
  indexStartupRecoveredDirtyFiles: "index.startupRecoveredDirtyFiles",
  indexStartupRecoveredDeletedFiles: "index.startupRecoveredDeletedFiles",
  indexStartupRecoverMs: "index.startupRecoverMs",
  indexStartupRecoverReason: "index.startupRecoverReason",
  indexDirtyFiles: "index.dirtyFiles",
  indexLastDirtyPath: "index.lastDirtyPath",
  indexLastDirtyReason: "index.lastDirtyReason",
  indexLazyFlushFiles: "index.lazyFlushFiles",
  indexLazyFlushDeletedFiles: "index.lazyFlushDeletedFiles",
  indexLazyFlushMs: "index.lazyFlushMs",
  indexLazyFlushReason: "index.lazyFlushReason",
  indexLazyFlushCompletedAt: "index.lazyFlushCompletedAt",
  indexVaultDeleteError: "index.vaultDeleteError",
  indexSnapshotExists: "index.snapshotExists",
  indexSnapshotLastWriteAt: "index.snapshotLastWriteAt",
  indexSnapshotFileCount: "index.snapshotFileCount",
  indexSnapshotReadError: "index.snapshotReadError",
  indexSnapshotCompatible: "index.snapshotCompatible",
  indexSnapshotChangedFiles: "index.snapshotChangedFiles",
  indexSnapshotDeletedFiles: "index.snapshotDeletedFiles",
  indexSnapshotAddedFiles: "index.snapshotAddedFiles",
  indexSnapshotChangedRatio: "index.snapshotChangedRatio",
  indexSnapshotWriteMs: "index.snapshotWriteMs",
  indexSnapshotLastReason: "index.snapshotLastReason",
  indexSnapshotWriteError: "index.snapshotWriteError",

  projectionStartupVersionRebuildMs: "projection.startupVersionRebuildMs",
  projectionStartupVersionRebuildCount: "projection.startupVersionRebuildCount",
  projectionStartupFingerprint: "projection.startupFingerprint",
  projectionFullRefreshMs: "projection.fullRefreshMs",
  projectionFullRefreshReason: "projection.fullRefreshReason",
  projectionFullRefreshCount: "projection.fullRefreshCount",
  projectionMaintenanceError: "projection.maintenanceError",
  projectionMaintenanceMs: "projection.maintenanceMs",
  projectionMaintenanceCompletedAt: "projection.maintenanceCompletedAt",
  projectionMaintenanceTasks: "projection.maintenanceTasks",

  queryCacheGeneration: "query.cacheGeneration",
  queryCacheInvalidatedAt: "query.cacheInvalidatedAt",
  queryCacheInvalidationReason: "query.cacheInvalidationReason"
} as const;

export type RuntimeTelemetryKey = typeof RUNTIME_TELEMETRY_KEYS[keyof typeof RUNTIME_TELEMETRY_KEYS];
export type RuntimeTelemetryDynamicKey =
  | `error.${string}.${string}`
  | `trace.${string}.${string}.count`
  | `trace.${string}.${string}.lastMs`;
export type RuntimeTelemetryWritableKey = RuntimeTelemetryKey | RuntimeTelemetryDynamicKey;

export function setRuntimeTelemetry(
  telemetry: RuntimeTelemetry,
  key: RuntimeTelemetryWritableKey,
  value: RuntimeTelemetryValue
): void {
  telemetry[key] = value;
}

export function incrementRuntimeTelemetry(
  telemetry: RuntimeTelemetry,
  key: RuntimeTelemetryWritableKey,
  amount = 1
): number {
  const next = Number(telemetry[key] ?? 0) + amount;
  telemetry[key] = next;
  return next;
}

export function runtimeErrorTelemetryKey(scope: string, event: string): `error.${string}.${string}` {
  return `error.${scope}.${event}`;
}

export function runtimeTraceCountTelemetryKey(scope: string, event: string): `trace.${string}.${string}.count` {
  return `trace.${scope}.${event}.count`;
}

export function runtimeTraceLastMsTelemetryKey(scope: string, event: string): `trace.${string}.${string}.lastMs` {
  return `trace.${scope}.${event}.lastMs`;
}
