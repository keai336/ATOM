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
      const rows = await financeRows(store);
      const byDay = new Map<string, number>();
      for (const row of rows.filter((item) => !item.isTransfer)) {
        byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.amount);
      }
      return Array.from(byDay.entries()).map(([day, amount]) => ({
        projectionId: projectionId("financeDailySummary", day),
        namespace: "financeDailySummary",
        key: day,
        ownerType: "global",
        payload: { day, amount },
        dependencies: rows.map((row) => row.sourcePath).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("financeDailySummary")
      }));
    }
  });
  registry.register({
    namespace: "financeCategorySummary",
    version: projectionVersion("financeCategorySummary"),
    compute: async (store) => {
      const rows = await financeRows(store);
      const byCategory = new Map<string, number>();
      for (const row of rows.filter((item) => !item.isTransfer)) {
        byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
      }
      return Array.from(byCategory.entries()).map(([category, amount]) => ({
        projectionId: projectionId("financeCategorySummary", category),
        namespace: "financeCategorySummary",
        key: category,
        ownerType: "global",
        payload: { category, amount },
        dependencies: rows.map((row) => row.sourcePath).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("financeCategorySummary")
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

async function financeRows(store: IndexStore): Promise<Array<{ atomId: string; amount: number; day: string; category: string; sourcePath: string; isTransfer: boolean }>> {
  const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
  const atoms = walletExtensions.length ? await store.queryAtoms({ atomIds: walletExtensions.map((extension) => extension.ownerId) }) : [];
  const tags = atoms.length ? await store.queryTags({}) : [];
  const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const tagsByAtom = new Map<string, string[]>();
  for (const tag of tags) {
    tagsByAtom.set(tag.atomId, [...(tagsByAtom.get(tag.atomId) ?? []), tag.tag]);
  }
  return walletExtensions.map((extension) => {
    const atom = atomById.get(extension.ownerId);
    const atomTags = tagsByAtom.get(extension.ownerId) ?? [];
    return {
      atomId: extension.ownerId,
      amount: Number(extension.payload.amount ?? 0),
      day: String(extension.payload.billingDate ?? extension.payload.billDate ?? "undated"),
      category: atomTags.find((tag) => !["记账", "转账"].includes(tag)) ?? "uncategorized",
      sourcePath: String(extension.payload.sourcePath ?? atom?.sourcePath ?? ""),
      isTransfer: atomTags.includes("转账")
    };
  });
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
