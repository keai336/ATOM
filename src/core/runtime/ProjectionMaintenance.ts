import type { ContractOwnedProjectionMaintenance } from "../../contracts/application-contracts";
import type { DiagnosticTraceEvent } from "../../types";
import { elapsedMs, perfNow } from "../../utils/time";
import { RUNTIME_TELEMETRY_KEYS, setRuntimeTelemetry, type RuntimeTelemetry } from "./RuntimeTelemetry";

export interface RuntimeProjectionMaintenanceInput {
  tasks: ContractOwnedProjectionMaintenance[];
  getMeta<T>(key: string): Promise<T | null>;
  setMeta(key: string, value: unknown): Promise<void>;
  rebuildNamespace(namespace: string): Promise<void>;
  invalidateQueryCache(reason: string): void;
  telemetry: RuntimeTelemetry;
  trace(event: Omit<DiagnosticTraceEvent, "time"> & { time?: number }): void;
}

export async function runtimeProjectionMaintenance(input: RuntimeProjectionMaintenanceInput): Promise<number> {
  if (!input.tasks.length) return 0;
  const startedAt = perfNow();
  let completed = 0;
  for (const task of input.tasks) {
    if (await projectionMaintenanceCurrent(input, task)) continue;
    const taskStartedAt = perfNow();
    input.trace({
      scope: "projection",
      event: "maintenance.start",
      details: { task: task.id, ownerApp: task.ownerApp, namespaces: task.rebuildNamespaces.join(",") }
    });
    for (const namespace of task.rebuildNamespaces) {
      await input.rebuildNamespace(namespace);
    }
    await input.setMeta(task.metaKey, task.version);
    completed += 1;
    input.trace({
      scope: "projection",
      event: "maintenance.end",
      durationMs: elapsedMs(taskStartedAt),
      details: { task: task.id, ownerApp: task.ownerApp, namespaces: task.rebuildNamespaces.join(",") }
    });
  }
  if (!completed) return 0;
  input.invalidateQueryCache("projection-maintenance");
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.projectionMaintenanceMs, elapsedMs(startedAt));
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.projectionMaintenanceCompletedAt, Date.now());
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.projectionMaintenanceTasks, completed);
  return completed;
}

export async function projectionMaintenanceCurrent(
  input: Pick<RuntimeProjectionMaintenanceInput, "getMeta">,
  task: ContractOwnedProjectionMaintenance
): Promise<boolean> {
  const current = await input.getMeta<number>(task.metaKey);
  return current === task.version;
}
