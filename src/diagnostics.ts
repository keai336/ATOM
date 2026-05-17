import { INDEX_SCHEMA_VERSION, PARSER_VERSION, contractFingerprint } from "./constants";
import type { IndexStore } from "./index/index-store";
import type { DiagnosticsSnapshot } from "./types";

export async function diagnosticsSnapshot(
  store: IndexStore,
  queue: Pick<DiagnosticsSnapshot, "queuePending" | "queueCompleted" | "lastIndexDuration" | "errors" | "warnings">
    & Partial<Pick<DiagnosticsSnapshot, "queueRunning" | "queuePaused" | "queueFailed" | "storeBackend" | "contractFingerprint" | "applicationContracts" | "applicationPackages" | "indexSnapshot" | "indexSnapshotComparison" | "telemetry" | "debugTrace">>
): Promise<DiagnosticsSnapshot> {
  const stats = await store.stats();
  return {
    schemaVersion: INDEX_SCHEMA_VERSION,
    parserVersion: PARSER_VERSION,
    contractFingerprint: contractFingerprint(),
    ...stats,
    ...queue
  };
}
