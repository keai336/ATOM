import { diagnosticsSnapshot } from "../../diagnostics";
import type { IndexSnapshotComparison } from "../../index/index-snapshot";
import type { IndexStore } from "../../index/index-store";
import type { IndexerQueueState } from "../../index/source-indexer";
import type { DiagnosticTraceEvent, DiagnosticsSnapshot } from "../../types";
import type { RuntimeTelemetry } from "./RuntimeTelemetry";

export interface RuntimeDiagnosticsInput {
  store: IndexStore;
  queue: IndexerQueueState;
  contractFingerprint: string;
  applicationContracts: NonNullable<DiagnosticsSnapshot["applicationContracts"]>;
  applicationPackages: NonNullable<DiagnosticsSnapshot["applicationPackages"]>;
  storeBackend: NonNullable<DiagnosticsSnapshot["storeBackend"]>;
  indexSnapshot: DiagnosticsSnapshot["indexSnapshot"];
  indexSnapshotComparison?: IndexSnapshotComparison;
  telemetry: RuntimeTelemetry;
  debugTrace: DiagnosticTraceEvent[];
}

export async function runtimeDiagnosticsSnapshot(input: RuntimeDiagnosticsInput): Promise<DiagnosticsSnapshot> {
  return diagnosticsSnapshot(input.store, {
    queuePending: input.queue.pending,
    queueCompleted: input.queue.completed,
    queueRunning: input.queue.running,
    queuePaused: input.queue.paused,
    queueFailed: input.queue.failed,
    lastIndexDuration: input.queue.lastIndexDuration,
    errors: input.queue.errors,
    warnings: input.queue.warnings,
    contractFingerprint: input.contractFingerprint,
    applicationContracts: input.applicationContracts,
    applicationPackages: input.applicationPackages,
    storeBackend: input.storeBackend,
    indexSnapshot: input.indexSnapshot,
    indexSnapshotComparison: input.indexSnapshotComparison,
    telemetry: { ...input.telemetry },
    debugTrace: input.debugTrace
  });
}
