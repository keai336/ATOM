import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { projectionMaintenanceCurrent, runtimeProjectionMaintenance } from "../src/core/runtime/ProjectionMaintenance";
import type { ContractOwnedProjectionMaintenance } from "../src/contracts/application-contracts";
import type { DiagnosticTraceEvent } from "../src/types";

describe("Runtime projection maintenance", () => {
  it("skips tasks whose dependency version is current", async () => {
    const task = maintenanceTask({ metaKey: "projectionDependencyVersion", version: 2 });
    assert.equal(await projectionMaintenanceCurrent({ getMeta: async <T>() => 2 as T }, task), true);
    assert.equal(await projectionMaintenanceCurrent({ getMeta: async <T>() => 1 as T }, task), false);
  });

  it("runs stale app-owned tasks and records runtime evidence", async () => {
    const meta = new Map<string, unknown>([["currentVersion", 1]]);
    const rebuilt: string[] = [];
    const traces: Array<Omit<DiagnosticTraceEvent, "time"> & { time?: number }> = [];
    const telemetry: Record<string, number | string | boolean> = {};
    const invalidations: string[] = [];

    const completed = await runtimeProjectionMaintenance({
      tasks: [
        maintenanceTask({ id: "current", metaKey: "currentVersion", version: 1, rebuildNamespaces: ["skip"] }),
        maintenanceTask({ id: "stale", metaKey: "staleVersion", version: 3, rebuildNamespaces: ["wallet", "finance"] })
      ],
      getMeta: async <T>(key: string) => (meta.get(key) as T | undefined) ?? null,
      setMeta: async (key, value) => {
        meta.set(key, value);
      },
      rebuildNamespace: async (namespace) => {
        rebuilt.push(namespace);
      },
      invalidateQueryCache: (reason) => {
        invalidations.push(reason);
      },
      telemetry,
      trace: (event) => {
        traces.push(event);
      }
    });

    assert.equal(completed, 1);
    assert.deepEqual(rebuilt, ["wallet", "finance"]);
    assert.equal(meta.get("staleVersion"), 3);
    assert.deepEqual(invalidations, ["projection-maintenance"]);
    assert.equal(telemetry["projection.maintenanceTasks"], 1);
    assert.ok(traces.some((event) => event.scope === "projection" && event.event === "maintenance.start" && event.details?.task === "stale"));
    assert.equal(traces.some((event) => event.details?.task === "current"), false);
  });
});

function maintenanceTask(overrides: Partial<ContractOwnedProjectionMaintenance> = {}): ContractOwnedProjectionMaintenance {
  return {
    id: "projection-maintenance",
    description: "Projection maintenance test task.",
    metaKey: "projectionMaintenanceVersion",
    version: 1,
    rebuildNamespaces: ["financeDailySummary"],
    contractId: "finance-analysis",
    namespace: "finance",
    ownerApp: "finance-analysis",
    ...overrides
  };
}
