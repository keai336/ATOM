import type { IndexStore } from "../index/index-store";
import type { AtomRecord, ExtensionRecord, ObjectRecord, ProjectionRecord } from "../types";
import {
  startOfDay,
  walletRepaymentBills,
  walletSummaryFromExtensions
} from "../apps/collections/finance/wallet/domain";
import { profileAtomsForObject } from "../consumer/query-services";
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
      const dependenciesByDay = new Map<string, string[]>();
      for (const row of rows.filter((item) => !item.isTransfer)) {
        byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.amount);
        dependenciesByDay.set(row.day, uniqueSourcePaths([...(dependenciesByDay.get(row.day) ?? []), row.sourcePath]));
      }
      return Array.from(byDay.entries()).map(([day, amount]) => ({
        projectionId: projectionId("financeDailySummary", day),
        namespace: "financeDailySummary",
        key: day,
        ownerType: "global",
        payload: { day, amount },
        dependencies: dependenciesByDay.get(day) ?? [],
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
      const dependenciesByCategory = new Map<string, string[]>();
      for (const row of rows.filter((item) => !item.isTransfer)) {
        byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
        dependenciesByCategory.set(row.category, uniqueSourcePaths([...(dependenciesByCategory.get(row.category) ?? []), row.sourcePath]));
      }
      return Array.from(byCategory.entries()).map(([category, amount]) => ({
        projectionId: projectionId("financeCategorySummary", category),
        namespace: "financeCategorySummary",
        key: category,
        ownerType: "global",
        payload: { category, amount },
        dependencies: dependenciesByCategory.get(category) ?? [],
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
      const atoms = livingCost.length ? await store.queryAtoms({ atomIds: livingCost.map((extension) => extension.ownerId) }) : [];
      const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
      const dedupedLivingCost = dedupeLivingCostExtensions(livingCost, atomById);
      const totalAmount = dedupedLivingCost.reduce((sum, extension) => {
        const atom = atomById.get(extension.ownerId);
        return sum + Number(atom?.value.amount ?? 0);
      }, 0);
      const totalDays = dedupedLivingCost.reduce((sum, extension) => sum + Number(extension.payload.days ?? 0), 0);
      return [{
        projectionId: projectionId("livingCostSummary", "global"),
        namespace: "livingCostSummary",
        key: "global",
        ownerType: "global",
        payload: {
          count: dedupedLivingCost.length,
          totalDays,
          totalAmount,
          dailyAverage: totalDays > 0 ? totalAmount / totalDays : 0
        },
        dependencies: dedupedLivingCost.map((extension) => String(extension.payload.sourcePath)).filter(Boolean),
        dirty: false,
        computedAt: Date.now(),
        version: projectionVersion("livingCostSummary")
      }];
    }
  });
  return registry;
}

function dedupeLivingCostExtensions(extensions: ExtensionRecord[], atomById: Map<string, AtomRecord>): ExtensionRecord[] {
  const seen = new Set<string>();
  return extensions.filter((extension) => {
    const atom = atomById.get(extension.ownerId);
    const key = [
      atom?.sourcePath ?? "",
      atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "",
      Number(atom?.value.amount ?? 0),
      Number(extension.payload.days ?? 0)
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueSourcePaths(paths: string[]): string[] {
  return [...new Set(paths.filter(Boolean))];
}

async function financeRows(store: IndexStore): Promise<Array<{ atomId: string; amount: number; day: string; category: string; sourcePath: string; isTransfer: boolean }>> {
  const walletExtensions = await store.queryExtensions({ namespace: "wallet" });
  const atoms = walletExtensions.length ? await store.queryAtoms({ atomIds: walletExtensions.map((extension) => extension.ownerId) }) : [];
  const tags = atoms.length ? await store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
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
      day: String(dateFromTimestamp(atom?.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "undated"),
      category: atomTags.find((tag) => !["记账", "转账"].includes(tag)) ?? "uncategorized",
      sourcePath: String(extension.payload.sourcePath ?? atom?.sourcePath ?? ""),
      isTransfer: atomTags.includes("转账")
    };
  });
}

async function objectSummaryProjection(store: IndexStore, object: ObjectRecord, namespace: string): Promise<ProjectionRecord> {
  const atoms = await profileAtomsForObject(store, object);
  const extensions = atoms.length ? await store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
  const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const tags = atoms.length ? await store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
  const tagsByAtom = new Map<string, Array<{ tag: string }>>();
  for (const tag of tags) {
    tagsByAtom.set(tag.atomId, [...(tagsByAtom.get(tag.atomId) ?? []), { tag: tag.tag }]);
  }
  const repaymentBills = walletRepaymentBills(walletExtensions, atomById, tagsByAtom, config);
  const walletSummary = walletSummaryFromExtensions(walletExtensions, config, Date.now(), repaymentBills, atomById, tagsByAtom);
  const currentBalance = walletSummary.currentBalance;
  const eventAtoms = atoms.filter((atom) => atom.atomType === "event");
  const billAtoms = atoms.filter((atom) => atom.atomType === "bill");
  const totalTime = eventAtoms.reduce((sum, atom) => sum + Number(atom.value.time ?? 0), 0);
  const emotionValues = eventAtoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum, value) => sum + value, 0) / emotionValues.length : 0;
  const todayStart = startOfDay(new Date()).getTime();
  const futureBillCount = repaymentBills.filter((bill) => Date.parse(String(bill.date)) >= todayStart).length;

  const mergedConfig: Record<string, unknown> = { ...(object.props ?? {}), ...config };
  const projectTag = projectTagFromConfig(mergedConfig);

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
      eventCount: eventAtoms.length,
      transactionCount: billAtoms.length,
      totalTime,
      averageEmotion,
      totalAmount: currentBalance,
      balance: currentBalance,
      initialBalance: walletSummary.initialBalance,
      positiveBalance: walletSummary.positiveBalance,
      debt: walletSummary.debt,
      currentBalance,
      netWorth: walletSummary.netWorth,
      liabilities: walletSummary.liabilities,
      creditLimit: walletSummary.creditLimit,
      availableCredit: walletSummary.availableCredit,
      futureBillCount,
      futureInflow: walletSummary.futureInflow,
      futureOutflow: walletSummary.futureOutflow,
      fieldFacets: objectFieldFacets(object, config),
      pageFieldFacets: objectFieldFacets(object, config),
      expectedEffort: numericConfig(mergedConfig, ["期望努力值", "expectedEffort", "努力值"]) ?? 0,
      expectedCost: numericConfig(mergedConfig, ["期望投入值", "expectedCost", "期望投入", "预算", "budget"]) ?? 0,
      projectTag,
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

function projectTagFromConfig(config: Record<string, unknown>): string {
  const explicit = firstConfigText(config, [
    "projectTag",
    "项目标签",
    "projectCategory",
    "项目分类",
    "category",
    "classification",
    "group",
    "分组",
    "板块",
    "领域",
    "分类"
  ]);
  if (explicit) return explicit;

  return firstTagValue([
    config["标签"],
    config.tags,
    config.tag
  ]);
}

function firstConfigText(config: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const text = firstTagValue([config[key]]);
    if (text) return text;
  }
  return "";
}

function firstTagValue(values: unknown[]): string {
  for (const value of values) {
    const candidates = Array.isArray(value) ? value : [value];
    for (const candidate of candidates) {
      const text = normalizeProjectTag(candidate);
      if (text && !PROJECT_IDENTITY_TAGS.has(text.toLowerCase())) return text;
    }
  }
  return "";
}

function normalizeProjectTag(value: unknown): string {
  let text = String(value ?? "").trim();
  const wiki = text.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
  if (wiki) text = wiki[2] ?? wiki[1] ?? "";
  text = text
    .replace(/^#/, "")
    .replace(/\.md$/i, "")
    .trim();
  const lastSlash = text.lastIndexOf("/");
  if (lastSlash >= 0) text = text.slice(lastSlash + 1).trim();
  return text;
}

function numericConfig(config: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = config[key];
    if (value === undefined || value === null || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

const PROJECT_IDENTITY_TAGS = new Set(["项目", "project", "人物", "person", "任务", "task", "钱包", "wallet"]);

function objectFieldFacets(object: ObjectRecord, config: Record<string, unknown>): string[] {
  const props = object.props ?? {};
  const candidates = [
    ...OBJECT_FIELD_FACET_KEYS.map((key) => props[key]),
    ...OBJECT_FIELD_FACET_KEYS.map((key) => config[key]),
    object.objectType === "person" ? config.relation : null,
    object.objectType === "person" ? config.birthdayType : null
  ];
  return normalizeFacetValues(candidates, new Set([object.supertag, object.objectType]));
}

const OBJECT_FIELD_FACET_KEYS = [
  "\u7c7b\u578b",
  "type",
  "Type",
  "status",
  "\u72b6\u6001",
  "relation",
  "\u5173\u7cfb",
  "birthdayType",
  "\u751f\u65e5\u7c7b\u578b"
];

function normalizeFacetValues(values: unknown[], excluded: Set<string>): string[] {
  const result: string[] = [];
  for (const value of values) {
    const items = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
    for (const item of items) {
      const text = String(item).replace(/^#/, "").replace(/\.md$/i, "").trim();
      if (!text || excluded.has(text) || result.includes(text)) continue;
      result.push(text);
    }
  }
  return result;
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

function dateFromTimestamp(value: number | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
