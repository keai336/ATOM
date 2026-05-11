import type { IndexStore } from "../index/index-store";
import type { ExtensionRecord, ObjectRecord, ProjectionRecord } from "../types";
import { ProjectionRegistry, projectionId, projectionVersion } from "./projection-engine";

export function createDefaultProjectionRegistry(): ProjectionRegistry {
  const registry = new ProjectionRegistry();
  registry.register({
    namespace: "walletSummary",
    version: projectionVersion("walletSummary"),
    objectType: "wallet",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "walletSummary")] : []
  });
  registry.register({
    namespace: "personSummary",
    version: projectionVersion("personSummary"),
    objectType: "person",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "personSummary")] : []
  });
  registry.register({
    namespace: "projectSummary",
    version: projectionVersion("projectSummary"),
    objectType: "project",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "projectSummary")] : []
  });
  registry.register({
    namespace: "taskSummary",
    version: projectionVersion("taskSummary"),
    objectType: "task",
    compute: async (store, object) => object ? [await objectSummaryProjection(store, object, "taskSummary")] : []
  });
  registry.register({
    namespace: "financeDailySummary",
    version: projectionVersion("financeDailySummary"),
    compute: async (store) => {
      const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
      const byDay = new Map<string, number>();
      for (const extension of walletExtensions) {
        const day = String(extension.payload.billDate ?? "undated");
        const amount = Number(extension.payload.amount ?? 0);
        byDay.set(day, (byDay.get(day) ?? 0) + amount);
      }
      return Array.from(byDay.entries()).map(([day, amount]) => ({
        projectionId: projectionId("financeDailySummary", day),
        namespace: "financeDailySummary",
        key: day,
        ownerType: "global",
        payload: { day, amount },
        dependencies: walletExtensions.map((extension) => String(extension.payload.sourcePath)).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("financeDailySummary")
      }));
    }
  });
  registry.register({
    namespace: "livingCostSummary",
    version: projectionVersion("livingCostSummary"),
    compute: async (store) => {
      const livingCost = await store.queryExtensions({ namespace: "livingCost" });
      return [{
        projectionId: projectionId("livingCostSummary", "global"),
        namespace: "livingCostSummary",
        key: "global",
        ownerType: "global",
        payload: {
          count: livingCost.length,
          totalDays: livingCost.reduce((sum, extension) => sum + Number(extension.payload.days ?? 0), 0)
        },
        dependencies: livingCost.map((extension) => String(extension.payload.sourcePath)).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("livingCostSummary")
      }];
    }
  });
  return registry;
}

async function objectSummaryProjection(store: IndexStore, object: ObjectRecord, namespace: string): Promise<ProjectionRecord> {
  const links = await store.queryLinks({ targetPath: object.sourcePath });
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  const extensions = atoms.length ? await store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
  const total = sumAmounts(walletExtensions);
  const creditLimit = Number(config.creditLimit ?? 0);
  const liabilities = Math.abs(Math.min(0, total));
  const availableCredit = creditLimit > 0 ? Math.max(0, creditLimit - liabilities) : null;
  return {
    projectionId: projectionId(namespace, object.objectId),
    namespace,
    key: object.objectId,
    ownerType: "object",
    ownerId: object.objectId,
    payload: {
      objectId: object.objectId,
      objectType: object.objectType,
      name: object.name,
      sourcePath: object.sourcePath,
      atomCount: atoms.length,
      totalAmount: total,
      balance: total + Number(config.initialBalance ?? 0),
      liabilities,
      creditLimit,
      availableCredit,
      futureBillCount: walletExtensions.filter((extension) => {
        const date = Date.parse(String(extension.payload.billingDate ?? extension.payload.billDate ?? ""));
        return Number.isFinite(date) && date > Date.now();
      }).length,
      lastActivityAt: Math.max(0, ...atoms.map((atom) => atom.occurredAt ?? 0))
    },
    dependencies: [object.sourcePath, ...atoms.map((atom) => atom.sourcePath)],
    dirty: false,
    computedAt: Date.now(),
    version: namespaceVersion(namespace)
  };
}

function sumAmounts(extensions: ExtensionRecord[]): number {
  return extensions.reduce((sum, extension) => sum + Number(extension.payload.amount ?? 0), 0);
}

function namespaceVersion(namespace: string): string {
  switch (namespace) {
    case "walletSummary":
      return projectionVersion("walletSummary");
    case "personSummary":
      return projectionVersion("personSummary");
    case "projectSummary":
      return projectionVersion("projectSummary");
    case "taskSummary":
      return projectionVersion("taskSummary");
    default:
      return `${namespace}@1`;
  }
}
