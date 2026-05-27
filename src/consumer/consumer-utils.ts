import type { IndexStore } from "../index/index-store";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord, DatasetDebugTrace, DatasetDebugTraceStep, ExtensionRecord, LifeOSDataset, ObjectRecord, ProjectionRecord } from "../types";
import { walletKpis, walletRepaymentBills, walletSummaryFromExtensions } from "../apps/collections/finance/wallet/domain";
import { projectNumericConfig, projectTagFromConfig } from "../apps/project/domain/project-summary";
import { createDefaultApplicationContractRegistry, type ContractSemanticDefinitionInventory } from "../contracts/application-contracts";
import { projectionPayloadLegacyView, projectionRecordWithReadablePayload } from "../projection/projection-payload";
import { AtomQueryService, linkedAtomsForTargets, ObjectQueryService, profileAtomsForObject, objectTargetValues, targetCandidates, linkMatchesTargetSet } from "./query-services";
import { extractProtocolTokenOccurrences, type SemanticProtocolTokenOccurrence } from "../parser/protocol-token-provenance";
import { elapsedMs, perfNow } from "../utils/time";
import {
  parseDateString,
  addDays,
  daysBetween,
  isDateInRange,
  startOfDay,
  formatDateKey,
  leapMonth,
  monthDays,
  leapDays,
  lunarYearDays,
  lunar2Solar,
  solar2Lunar,
  parseDate,
  dateFromTimestamp,
  normalizeDateString,
  inDateWindow
} from "../utils/date-calendar";

export {
  parseDateString,
  addDays,
  daysBetween,
  isDateInRange,
  startOfDay,
  formatDateKey,
  leapMonth,
  monthDays,
  leapDays,
  lunarYearDays,
  lunar2Solar,
  solar2Lunar,
  parseDate,
  dateFromTimestamp,
  normalizeDateString,
  inDateWindow
};

export interface ObjectSelector {
  id?: string;
  path?: string;
  name?: string;
}

export type ObjectSelectorInput = string | ObjectSelector;

export async function projectionDataset(store: IndexStore, namespace: string): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
  const projections = await store.queryProjections({ namespace });
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items: projections.map((projection) => projectionPayloadLegacyView(projection.payload)),
    source: "projection"
  };
}

export async function cleanObjectProjectionDataset(
  store: IndexStore,
  namespace: string,
  objectType: string
): Promise<LifeOSDataset<ProjectionRecord["payload"]> | null> {
  const projections = await store.queryProjections({ namespace });
  const clean = projections.filter((projection) => !projection.dirty);
  if (!clean.length || clean.length !== projections.length) return null;
  const objects = await store.queryObjects({ objectType });
  if (objects.length && clean.length < objects.length) return null;
  const objectIds = new Set(objects.map((object) => object.objectId));
  const items = clean
    .filter((projection) => !objectIds.size || (projection.ownerId && objectIds.has(projection.ownerId)))
    .map((projection) => projectionPayloadLegacyView(projection.payload));
  if (objects.length && items.length < objects.length) return null;
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items,
    source: "projection"
  };
}

export async function profileTimeline(store: IndexStore, selector: ObjectSelectorInput, kind: string, objectType?: string): Promise<LifeOSDataset> {
  const object = await resolveObject(store, selector, objectType);
  const atoms = object ? await profileAtomsForObject(store, object) : await atomsForSelector(store, selector);
  return {
    kind,
    generatedAt: Date.now(),
    items: atoms.sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)),
    source: "query"
  };
}

export async function objectProfileDataset(
  store: IndexStore,
  objects: ObjectQueryService,
  atoms: AtomQueryService,
  selector: ObjectSelectorInput,
  kind: string,
  configNamespace?: string,
  objectType?: string
): Promise<LifeOSDataset> {
  const object = await resolveObject(store, selector, objectType);
  const rawProjection = object ? (await store.queryProjections({ ownerId: object.objectId }))[0] ?? null : null;
  const projection = rawProjection ? projectionRecordWithReadablePayload(rawProjection) : null;
  const relatedAtoms = object ? await profileAtomsForObject(store, object) : await atomsForSelector(store, selector);
  const atomExtensions = relatedAtoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: relatedAtoms.map((atom) => atom.atomId) }) : [];
  const objectExtensions = object ? await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
  const configKey = configNamespace ?? configNamespaceForObjectType(object?.objectType);
  const config = configKey ? objectExtensions.find((extension) => extension.namespace === configKey)?.payload ?? {} : {};
  const sortedAtoms = relatedAtoms.sort(sortByRecent);
  const atomIds = sortedAtoms.map((atom) => atom.atomId);
  const [tags, links] = atomIds.length ? await Promise.all([
    store.queryTags({ atomIds }),
    store.queryLinks({ atomIds })
  ]) : [[], []];
  const timeline = enrichAtomsWithFacetRecords(sortedAtoms, tags, links);
  return {
    kind,
    generatedAt: Date.now(),
    items: [{
      object,
      projection,
      config,
      birthday: configKey === "personConfig" ? birthdayInfo(config) : null,
      timeline,
      transactions: timeline.filter((atom) => atom.atomType === "bill"),
      events: timeline.filter((atom) => atom.atomType === "event"),
      extensions: [...objectExtensions, ...atomExtensions]
    }],
    metrics: profileMetrics(object, timeline, atomExtensions),
    source: projection ? "projection" : "query",
    debugTrace: buildObjectProfileDebugTrace({
      kind,
      selector,
      object,
      projection,
      atoms: sortedAtoms,
      atomExtensions,
      objectExtensions,
      tags,
      links,
      configNamespace: configKey,
      source: projection ? "projection" : "query"
    })
  };
}

export function configNamespaceForObjectType(objectType?: string): string | null {
  switch (objectType) {
    case "wallet":
      return "walletConfig";
    case "person":
      return "personConfig";
    case "project":
      return "projectConfig";
    case "task":
      return "taskConfig";
    default:
      return null;
  }
}

export async function enrichAtomsWithFacets(store: IndexStore, atoms: AtomRecord[]): Promise<Array<AtomRecord & { tags: string[]; links: string[]; wallet?: string; walletPath?: string; date?: number }>> {
  if (!atoms.length) return [];
  const atomIds = atoms.map((atom) => atom.atomId);
  const [tags, links] = await Promise.all([
    store.queryTags({ atomIds }),
    store.queryLinks({ atomIds })
  ]);
  return enrichAtomsWithFacetRecords(atoms, tags, links);
}

export function enrichAtomsWithFacetRecords(
  atoms: AtomRecord[],
  tags: AtomTagRecord[],
  links: AtomLinkRecord[]
): Array<AtomRecord & { tags: string[]; links: string[]; wallet?: string; walletPath?: string; date?: number }> {
  const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
  const linksByAtom = groupBy(links, (link) => link.atomId);
  return atoms.map((atom) => ({
    ...atom,
    ...atomFacetSummary(atom.atomId, tagsByAtom, linksByAtom),
    date: atom.occurredAt
  }));
}

export interface ObjectProfileDebugTraceInput {
  kind: string;
  selector: ObjectSelectorInput;
  object: ObjectRecord | null;
  projection: ProjectionRecord | null;
  atoms: AtomRecord[];
  atomExtensions: ExtensionRecord[];
  objectExtensions: ExtensionRecord[];
  tags: AtomTagRecord[];
  links: AtomLinkRecord[];
  configNamespace?: string | null;
  source: LifeOSDataset["source"];
  semanticDefinitions?: ContractSemanticDefinitionInventory;
}

export function buildObjectProfileDebugTrace(input: ObjectProfileDebugTraceInput): DatasetDebugTrace {
  const semanticDefinitions = input.semanticDefinitions ?? defaultSemanticDefinitions();
  const selector = normalizeSelector(input.selector);
  const selectorTargets = [selector.path, selector.name, selector.id].filter((value): value is string => !!value);
  const targetSet = input.object
    ? targetCandidates(objectTargetValues(input.object))
    : targetCandidates(selectorTargets);
  const linksByAtom = groupBy(input.links, (link) => link.atomId);
  const tagsByAtom = groupBy(input.tags, (tag) => tag.atomId);
  const matchingLinks = input.links.filter((link) => link.role !== "source" && linkMatchesTargetSet(link, targetSet));
  const extensionCounts = countBy([...input.objectExtensions, ...input.atomExtensions], (extension) => extension.namespace);
  const roleCounts = countBy(matchingLinks, (link) => link.role ?? "unknown");
  const protocolOccurrencesByAtom = groupBy(input.atoms.flatMap((atom) => protocolOccurrencesForAtom(atom, semanticDefinitions)), (row) => row.atomId);
  const protocolOccurrences = [...protocolOccurrencesByAtom.values()].flat();
  const protocolOwnerCounts = countBy(protocolOccurrences, (row) => row.ownerApp);
  const selectorRecord = Object.fromEntries(Object.entries(selector).filter(([, value]) => !!value)) as Record<string, string>;

  return {
    kind: `${input.kind}.debugTrace`,
    generatedAt: Date.now(),
    source: input.source,
    selector: Object.keys(selectorRecord).length ? selectorRecord : undefined,
    object: input.object ? {
      objectId: input.object.objectId,
      objectType: input.object.objectType,
      name: input.object.name,
      sourcePath: input.object.sourcePath,
      supertag: input.object.supertag
    } : undefined,
    steps: [
      traceStep("selector", input.object ? "对象已解析" : "对象未解析，使用选择器链接范围", input.object?.sourcePath ?? selectorTargets.join(" | "), input.object ? 1 : 0),
      traceStep("target-candidates", "对象链接候选", sampleStrings([...targetSet], 8).join(" | "), targetSet.size),
      traceStep("projection", input.projection ? "命中 profile projection" : "未命中 profile projection，使用 live query", input.projection?.namespace ?? "query", input.projection ? 1 : 0),
      {
        ...traceStep("link-scope", "非 source 直接链接纳入", formatCounts(roleCounts, "role"), input.atoms.length),
        sampleAtomIds: sampleAtomIds(input.atoms)
      },
      traceStep("facets", "已加载标签和链接", `tags ${input.tags.length}, links ${input.links.length}`, input.tags.length + input.links.length),
      traceStep("protocol", "协议 token owner", formatProtocolOwnerCounts(protocolOwnerCounts), protocolOccurrences.length),
      traceStep("extensions", "已加载 object/atom extensions", formatCounts(extensionCounts, "namespace"), input.objectExtensions.length + input.atomExtensions.length),
      traceStep("config", "对象配置 namespace", input.configNamespace ?? "none", input.configNamespace ? 1 : 0)
    ],
    records: input.atoms.slice(0, 8).map((atom) => {
      const atomLinks = linksByAtom.get(atom.atomId) ?? [];
      const matchedLinks = atomLinks.filter((link) => link.role !== "source" && linkMatchesTargetSet(link, targetSet));
      const atomTags = tagsByAtom.get(atom.atomId) ?? [];
      const protocolOccurrences = protocolOccurrencesByAtom.get(atom.atomId) ?? [];
      const reasons: DatasetDebugTraceStep[] = [
        traceStep(
          "link-scope",
          matchedLinks.length ? "直接链接匹配对象范围" : "通过选择器 fallback 纳入",
          matchedLinks.length ? formatLinkTargets(matchedLinks) : "未找到可解释的非 source link",
          matchedLinks.length
        ),
        traceStep("atom", `atomType = ${atom.atomType}`, atom.displayText || atom.cleanText || atom.text, 1),
        traceStep("protocol", "协议 token owner", formatProtocolOccurrences(protocolOccurrences), protocolOccurrences.length),
        traceStep("facets", "标签/链接计数", `tags ${atomTags.length}, links ${atomLinks.length}`, atomTags.length + atomLinks.length)
      ];
      return {
        atomId: atom.atomId,
        atomType: atom.atomType,
        sourcePath: atom.sourcePath,
        line: atom.line,
        displayText: atom.displayText || atom.cleanText || atom.text,
        included: true,
        reasons
      };
    })
  };
}

export function atomFacetSummary(
  atomId: string,
  tagsByAtom: Map<string, Array<{ tag: string }>>,
  linksByAtom: Map<string, Array<{ targetName: string; targetPath: string; role?: string }>>
): { tags: string[]; links: string[]; wallet?: string; walletPath?: string } {
  const atomLinks = linksByAtom.get(atomId) ?? [];
  const walletLink = atomLinks.find((link) => link.role === "wallet");
  const walletPath = walletLink?.targetPath?.trim();
  const wallet = walletLink?.targetName?.trim() || (walletPath ? basenameWithoutMd(walletPath) : "");
  return {
    tags: (tagsByAtom.get(atomId) ?? []).map((tag) => tag.tag),
    links: atomLinks.map((link) => link.targetName || link.targetPath),
    wallet: wallet || undefined,
    walletPath: walletPath || undefined
  };
}

export async function activityDataset(
  store: IndexStore,
  kind: string,
  atoms: AtomRecord[],
  extra: Record<string, unknown> = {}
): Promise<LifeOSDataset> {
  const excludeTransferBills = extra.excludeTransferBills === true;
  const items = (await enrichAtomsWithFacets(store, atoms.sort(sortByRecent))).map((atom) => ({
    ...atom,
    amount: Number(atom.value.amount ?? 0),
    time: Number(atom.value.time ?? 0),
    emotion: Number(atom.value.emotion ?? 0)
  })).filter((atom) => !excludeTransferBills || atom.atomType !== "bill" || !(atom.tags ?? []).includes("转账"));
  const transactionItems = items.filter((atom) => atom.atomType === "bill" && !(atom.tags ?? []).includes("转账"));
  const emotionValues = items.map((atom) => Number(atom.emotion ?? 0)).filter((value) => value !== 0);
  return {
    kind,
    generatedAt: Date.now(),
    items,
    metrics: {
      count: items.length,
      events: items.filter((atom) => atom.atomType === "event").length,
      transactions: transactionItems.length,
      totalTime: items.reduce((sum, atom) => sum + Number(atom.time ?? 0), 0),
      net: transactionItems.reduce((sum, atom) => sum + Number(atom.amount ?? 0), 0),
      emotionCount: emotionValues.length,
      averageEmotion: emotionValues.length ? emotionValues.reduce((sum, value) => sum + value, 0) / emotionValues.length : 0
    },
    source: "query",
    ...Object.fromEntries(Object.entries(extra).filter(([key]) => key !== "excludeTransferBills"))
  };
}

export async function liveObjectSummaryDataset(store: IndexStore, namespace: string, objectType: string): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
  const objects = await store.queryObjects({ objectType });
  if (!objects.length) return projectionDataset(store, namespace);

  // 1. 启动全批量化数据库拉取 - 一次性并发获取全表数据
  const [allAtoms, allLinks, allExtensions, allTags] = await Promise.all([
    store.queryAtoms({}),
    store.queryLinks({}),
    store.queryExtensions({}),
    store.queryTags({})
  ]);

  // 2. 内存建立极其高速的索引 Map
  const atomsMap = new Map(allAtoms.map((atom) => [atom.atomId, atom]));
  const extensionsByOwner = groupBy(allExtensions, (ext) => ext.ownerId);
  const tagsByAtom = groupBy(allTags, (tag) => tag.atomId);

  const preloadedData = {
    allLinks,
    atomsMap,
    extensionsByOwner,
    tagsByAtom
  };

  // 3. 对每个 object 映射，纯内存计算组装
  const items = await Promise.all(objects.map((object) => liveObjectSummary(store, object, undefined, preloadedData)));

  return {
    kind: namespace,
    generatedAt: Date.now(),
    items,
    source: "query"
  };
}

export function compileWalletSpecificFields(
  extensions: ExtensionRecord[],
  atoms: AtomRecord[],
  tags: AtomTagRecord[],
  config: Record<string, unknown>
): Record<string, unknown> {
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const atomIds = new Set(atoms.map((atom) => atom.atomId));
  const tagsByAtom = groupBy(tags.filter((tag) => atomIds.has(tag.atomId)), (tag) => tag.atomId);
  const atomsById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const repaymentBills = walletRepaymentBills(walletExtensions, atomsById, tagsByAtom, config);
  const walletSummary = walletSummaryFromExtensions(walletExtensions, config, Date.now(), repaymentBills, atomsById, tagsByAtom);
  const totalAmount = walletExtensions.reduce((sum, extension) => sum + Number(extension.payload.amount ?? 0), 0);
  const creditLimit = Number(config.creditLimit ?? config["信用"] ?? 0);

  return {
    totalAmount,
    balance: walletSummary.currentBalance,
    positiveBalance: walletSummary.positiveBalance,
    debt: walletSummary.debt,
    currentBalance: walletSummary.currentBalance,
    netWorth: walletSummary.netWorth,
    liabilities: Math.abs(walletSummary.debt),
    creditLimit,
    availableCredit: walletSummary.availableCredit,
    futureInflow: walletSummary.futureInflow,
    futureOutflow: walletSummary.futureOutflow,
    futureBillCount: repaymentBills.filter((bill) => Date.parse(String(bill.date)) >= startOfDay(new Date()).getTime()).length
  };
}

export function compilePersonSpecificFields(config: Record<string, unknown>): Record<string, unknown> {
  return {
    birthday: birthdayInfo(config)
  };
}

export function compileProjectSpecificFields(
  config: Record<string, unknown>,
  billAtoms: AtomRecord[],
  object: ObjectRecord
): Record<string, unknown> {
  const source = { ...(object.props ?? {}), ...config };
  return {
    totalAmount: billAtoms.reduce((sum, atom) => sum + Number(atom.value.amount ?? 0), 0),
    status: String(config.status ?? source["状态"] ?? "未设置"),
    progress: finiteNumberOrNull(config.progress ?? source["进度"]),
    budget: finiteNumberOrNull(config.budget ?? source["预算"]),
    projectTag: projectTagFromConfig(source),
    expectedEffort: projectNumericConfig(source, ["expectedEffort", "期望努力值", "努力值"]) ?? 0,
    expectedCost: projectNumericConfig(source, ["expectedCost", "期望投入值", "期望投入", "budget", "预算"]) ?? 0
  };
}

export async function liveObjectSummary(
  store: IndexStore,
  object: ObjectRecord,
  allAtoms?: AtomRecord[],
  preloadedData?: {
    allLinks: AtomLinkRecord[];
    atomsMap: Map<string, AtomRecord>;
    extensionsByOwner: Map<string, ExtensionRecord[]>;
    tagsByAtom: Map<string, AtomTagRecord[]>;
  }
): Promise<ProjectionRecord["payload"]> {
  let atoms: AtomRecord[] = [];
  let extensions: ExtensionRecord[] = [];
  let config: Record<string, unknown> = {};
  let tags: AtomTagRecord[] = [];

  if (preloadedData) {
    // 纯内存高能计算，彻底消除 N+1 数据库事务
    const targets = targetCandidates(objectTargetValues(object));
    const matchedLinks = preloadedData.allLinks.filter((link) => link.role !== "source" && linkMatchesTargetSet(link, targets));
    const atomIds = Array.from(new Set(matchedLinks.map((l) => l.atomId)));
    atoms = atomIds.map((id) => preloadedData.atomsMap.get(id)).filter(Boolean) as AtomRecord[];

    for (const atom of atoms) {
      const atomExts = preloadedData.extensionsByOwner.get(atom.atomId) ?? [];
      extensions.push(...atomExts);
      const atomTags = preloadedData.tagsByAtom.get(atom.atomId) ?? [];
      tags.push(...atomTags);
    }

    const objectExts = preloadedData.extensionsByOwner.get(object.objectId) ?? [];
    config = objectExts[0]?.payload ?? {};
  } else {
    // 兼容原本的渐进式异步 I/O 查询
    atoms = await profileAtomsForObject(store, object, allAtoms);
    extensions = atoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
    tags = atoms.length ? await store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
  }

  const eventAtoms = atoms.filter((atom) => atom.atomType === "event");
  const billAtoms = atoms.filter((atom) => atom.atomType === "bill");
  const totalTime = eventAtoms.reduce((sum, atom) => sum + Number(atom.value.time ?? 0), 0);
  const emotionValues = eventAtoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum, value) => sum + value, 0) / emotionValues.length : 0;

  const commonFields = {
    objectId: object.objectId,
    objectType: object.objectType,
    name: object.name,
    sourcePath: object.sourcePath,
    atomCount: atoms.length,
    eventCount: eventAtoms.length,
    transactionCount: billAtoms.length,
    totalTime,
    averageEmotion,
    fieldFacets: objectFieldFacets(object, config),
    pageFieldFacets: objectFieldFacets(object, config),
    lastActivityAt: Math.max(0, ...atoms.map((atom) => atom.occurredAt ?? 0))
  };

  let typeSpecificFields: Record<string, unknown> = {};
  if (object.objectType === "wallet") {
    typeSpecificFields = compileWalletSpecificFields(extensions, atoms, tags, config);
  } else if (object.objectType === "person") {
    typeSpecificFields = compilePersonSpecificFields(config);
  } else if (object.objectType === "project") {
    typeSpecificFields = compileProjectSpecificFields(config, billAtoms, object);
  }

  return {
    ...commonFields,
    ...typeSpecificFields
  };
}

export function objectFieldFacets(object: ObjectRecord, config: Record<string, unknown>): string[] {
  const props = object.props ?? {};
  const candidates = [
    ...OBJECT_FIELD_FACET_KEYS.map((key) => props[key]),
    ...OBJECT_FIELD_FACET_KEYS.map((key) => config[key]),
    object.objectType === "person" ? config.relation : null,
    object.objectType === "person" ? config.birthdayType : null
  ];
  return normalizeFacetValues(candidates, new Set([object.supertag, object.objectType]));
}

export const OBJECT_FIELD_FACET_KEYS = [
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

export function normalizeFacetValues(values: unknown[], excluded: Set<string>): string[] {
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

export function finiteNumberOrNull(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function livingCostItem(payload: Record<string, unknown>, atom: AtomRecord | undefined, tags: string[]): Record<string, unknown> {
  const today = startOfDay(new Date());
  const start = atom?.occurredAt ? startOfDay(new Date(atom.occurredAt)) : null;
  const amount = Number(atom?.value.amount ?? 0);
  const cost = Math.abs(amount);
  const days = Number(payload.days ?? 0);
  const rawActualDays = payload.actualDays === null || payload.actualDays === undefined ? null : Number(payload.actualDays);
  const declaredActualDays = Number.isFinite(rawActualDays) ? rawActualDays : null;
  const declaredRetiredDate = parseDateString(String(payload.retiredDate ?? ""));
  let actualDays = declaredActualDays;
  let retiredDate = declaredRetiredDate;
  if (retiredDate && start && actualDays === null) actualDays = Math.max(0, daysBetween(start, retiredDate));
  if (!retiredDate && start && actualDays !== null) retiredDate = addDays(start, actualDays);
  const hasRetirementPlan = actualDays !== null || !!retiredDate || payload.retired === true || payload.lifetime === true;
  const elapsed = start ? Math.max(0, daysBetween(start, today)) : 0;
  const isRetired = hasRetirementPlan && (
    retiredDate ? retiredDate.getTime() <= today.getTime()
      : actualDays !== null ? elapsed >= actualDays
        : payload.retired === true || payload.lifetime === true
  );
  const dailyCost = days > 0 ? cost / days : 0;
  const actualCostDays = hasRetirementPlan
    ? actualDays && actualDays > 0 ? actualDays : 0
    : elapsed > days ? elapsed : days;
  const actualDailyCost = actualCostDays > 0 ? cost / actualCostDays : 0;
  const expectedStart = start ? addDays(start, 1) : null;
  const expectedEnd = start && days > 0 ? addDays(start, days) : null;
  const actualStart = expectedStart;
  const actualEnd = hasRetirementPlan
    ? retiredDate
    : start && elapsed >= 1 ? today : null;
  const expectedTodayCost = expectedStart && expectedEnd && isDateInRange(today, expectedStart, expectedEnd) ? dailyCost : 0;
  const actualTodayCost = actualStart && actualEnd && isDateInRange(today, actualStart, actualEnd) ? actualDailyCost : 0;
  const isActive = actualTodayCost > 0 && cost > 0 && days > 0;
  const progressBaseDays = hasRetirementPlan && actualDays && actualDays > 0
    ? actualDays
    : Math.max(days, elapsed);
  const progressDays = isRetired ? actualDays ?? elapsed : elapsed;
  return {
    ...payload,
    atomId: atom?.atomId ?? "",
    name: atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "未命名生活成本",
    displayText: atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "",
    sourcePath: atom?.sourcePath ?? "",
    line: atom?.line,
    occurredAt: atom?.occurredAt,
    amount,
    cost,
    tags,
    days,
    actualDays,
    retiredDate: retiredDate ? formatDateKey(retiredDate) : null,
    isLifetime: payload.lifetime === true,
    isRetired,
    isActive,
    elapsed,
    dailyCost,
    actualDailyCost,
    expectedTodayCost,
    todayCost: actualTodayCost,
    expectedPlan: expectedStart && expectedEnd ? {
      startDate: formatDateKey(expectedStart),
      endDate: formatDateKey(expectedEnd),
      days,
      dailyCost
    } : null,
    actualPlan: actualStart && actualEnd ? {
      startDate: formatDateKey(actualStart),
      endDate: formatDateKey(actualEnd),
      days: actualCostDays,
      dailyCost: actualDailyCost,
      declared: hasRetirementPlan
    } : null,
    progressBaseDays,
    progressDays,
    progress: progressBaseDays > 0 ? progressDays / progressBaseDays : 0,
    remaining: isRetired ? 0 : progressBaseDays - elapsed
  };
}

export function dedupeLivingCostItems(items: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = [
      item.sourcePath,
      item.displayText || item.name,
      Number(item.amount ?? 0),
      Number(item.days ?? 0)
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}



export async function atomsForSelector(store: IndexStore, selector: ObjectSelectorInput): Promise<AtomRecord[]> {
  const normalized = normalizeSelector(selector);
  return linkedAtomsForTargets(store, [normalized.path, normalized.name, normalized.id].filter((value): value is string => !!value));
}

export async function resolveObject(store: IndexStore, selector: ObjectSelectorInput, objectType?: string): Promise<ObjectRecord | null> {
  const normalized = normalizeSelector(selector);
  if (normalized.id) {
    const byId = (await store.queryObjects({ objectIds: [normalized.id] }))[0];
    if (byId && (!objectType || byId.objectType === objectType)) return byId;
  }

  for (const path of pathCandidates(normalized.path ?? normalized.id)) {
    const byPath = (await store.queryObjects({ sourcePath: path }))[0];
    if (byPath && (!objectType || byPath.objectType === objectType)) return byPath;
  }

  const name = normalized.name ?? normalized.id ?? normalized.path;
  if (!name) return null;
  const targetName = normalizeComparableName(name);
  const candidates = await store.queryObjects(objectType ? { objectType } : {});
  return candidates.find((object) => {
    const aliases = object.aliases.map(normalizeComparableName);
    return normalizeComparableName(object.name) === targetName
      || aliases.includes(targetName)
      || normalizeComparableName(basenameWithoutMd(object.sourcePath)) === targetName;
  }) ?? null;
}

export function normalizeSelector(selector: ObjectSelectorInput): ObjectSelector {
  if (typeof selector === "string") {
    const value = selector.trim();
    return value ? { id: value, path: value, name: value } : {};
  }
  return {
    id: selector.id?.trim(),
    path: selector.path?.trim(),
    name: selector.name?.trim()
  };
}

export function pathCandidates(value?: string): string[] {
  if (!value) return [];
  const normalized = value.replace(/\\/g, "/").replace(/^\/+/, "");
  return normalized.toLowerCase().endsWith(".md") ? [normalized] : [normalized, `${normalized}.md`];
}

export function normalizeComparableName(value: string): string {
  return basenameWithoutMd(value).trim().toLowerCase();
}

export function basenameWithoutMd(value: string): string {
  const normalized = value.replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
}

export function diaryDayRange(sourcePath: string): { start: number; end: number } | null {
  const day = String(sourcePath ?? "").match(/(\d{4}-\d{2}-\d{2})/)?.[1];
  if (!day) return null;
  const start = Date.parse(day);
  if (!Number.isFinite(start)) return null;
  return { start, end: start + 86400000 - 1 };
}

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    const bucket = map.get(value);
    if (bucket) bucket.push(item);
    else map.set(value, [item]);
  }
  return map;
}

function traceStep(stage: string, label: string, detail: string | undefined, count: number): DatasetDebugTraceStep {
  return {
    stage,
    label,
    detail: detail || undefined,
    count
  };
}

type AtomProtocolOccurrence = SemanticProtocolTokenOccurrence & { atomId: string };

let cachedSemanticDefinitions: ContractSemanticDefinitionInventory | null = null;

function defaultSemanticDefinitions(): ContractSemanticDefinitionInventory {
  cachedSemanticDefinitions ??= createDefaultApplicationContractRegistry().semanticDefinitions();
  return cachedSemanticDefinitions;
}

function protocolOccurrencesForAtom(
  atom: AtomRecord,
  semanticDefinitions: ContractSemanticDefinitionInventory
): AtomProtocolOccurrence[] {
  const text = atom.rawText || atom.text || atom.displayText || atom.cleanText || "";
  return extractProtocolTokenOccurrences(text, semanticDefinitions)
    .map((occurrence) => ({ ...occurrence, atomId: atom.atomId }));
}

function formatProtocolOwnerCounts(counts: Map<string, number>): string {
  return formatCounts(counts, "protocol owner");
}

function formatProtocolOccurrences(occurrences: AtomProtocolOccurrence[]): string {
  if (!occurrences.length) return "no protocol token";
  return occurrences
    .slice(0, 6)
    .map((occurrence) => {
      const value = occurrence.value ? `=${occurrence.value}` : "";
      return `${occurrence.alias}${value} -> ${occurrence.ownerApp}/${occurrence.token}`;
    })
    .join(" | ");
}

function sampleAtomIds(atoms: AtomRecord[], limit = 8): string[] {
  return atoms.slice(0, limit).map((atom) => atom.atomId);
}

function sampleStrings(values: string[], limit: number): string[] {
  return values.filter(Boolean).slice(0, limit);
}

function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = key(item) || "unknown";
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

function formatCounts(counts: Map<string, number>, label: string): string {
  if (!counts.size) return `no ${label}`;
  return [...counts.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "zh-CN"))
    .map(([key, value]) => `${key}:${value}`)
    .join(", ");
}

function formatLinkTargets(links: AtomLinkRecord[]): string {
  return links
    .slice(0, 6)
    .map((link) => `${link.role ?? "unknown"}:${link.targetName || link.targetPath || link.alias || "unknown"}`)
    .join(" | ");
}



export function profileMetrics(object: ObjectRecord | null, atoms: AtomRecord[], extensions: ExtensionRecord[]): Record<string, number | string> {
  const wallet = walletKpis(extensions.filter((extension) => extension.namespace === "wallet"));
  const totalTime = atoms.reduce((sum, atom) => sum + Number(atom.value.time ?? 0), 0);
  const emotionValues = atoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum, value) => sum + value, 0) / emotionValues.length : 0;
  return {
    object: object?.name ?? "",
    atoms: atoms.length,
    events: atoms.filter((atom) => atom.atomType === "event").length,
    transactions: atoms.filter((atom) => atom.atomType === "bill").length,
    totalTime,
    averageEmotion,
    net: wallet.net
  };
}

export function sortByRecent(left: AtomRecord, right: AtomRecord): number {
  return (right.occurredAt ?? 0) - (left.occurredAt ?? 0);
}

export function birthdayInfo(config: Record<string, unknown>, todayInput = new Date()): Record<string, number | string | boolean> | null {
  const manualTarget = stringProp(config, ["今年生日", "TargetBirthday"]);
  const today = startOfDay(todayInput);
  if (manualTarget) {
    const target = parseDateLike(manualTarget, today.getFullYear());
    if (target && target >= today) return birthdayPayload(manualTarget, target, today, false, true);
  }

  const birthday = stringProp(config, ["birthday", "生日"]);
  if (!birthday) return null;
  const type = stringProp(config, ["生日类型", "Type", "birthdayType"]);
  const isLunar = !!type && !["阳历", "公历", "Solar", "solar"].includes(type);
  if (isLunar) {
    const next = nextLunarBirthday(birthday, today);
    return next ? birthdayPayload(birthday, next, today, true, false) : { original: birthday, error: "农历格式错误" };
  }

  const target = parseBirthdayDate(birthday, today.getFullYear());
  if (!target) return { original: birthday, error: "生日格式错误" };
  if (target < today) target.setFullYear(today.getFullYear() + 1);
  return birthdayPayload(birthday, target, today, false, false);
}

export function birthdayPayload(original: string, target: Date, today: Date, isLunar: boolean, isManual: boolean): Record<string, number | string | boolean> {
  return {
    original,
    targetDate: formatDateKey(target),
    days: Math.ceil((target.getTime() - today.getTime()) / 86400000),
    isLunar,
    isManual
  };
}

export function stringProp(config: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = config[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}

export function parseDateLike(value: string, currentYear: number): Date | null {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const [year, month, day] = parts.length >= 3 ? parts : [currentYear, parts[0], parts[1]];
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

export function parseBirthdayDate(value: string, currentYear: number): Date | null {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const month = parts[parts.length - 2];
  const day = parts[parts.length - 1];
  const date = new Date(currentYear, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

export function nextLunarBirthday(value: string, today: Date): Date | null {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const month = parts[parts.length - 2];
  const day = parts[parts.length - 1];
  const todayLunar = solar2Lunar(today);
  let targetYear = todayLunar.year;
  if (todayLunar.month > month || (todayLunar.month === month && todayLunar.day > day)) targetYear += 1;
  let target = lunar2Solar(targetYear, month, day);
  if (target < today) target = lunar2Solar(targetYear + 1, month, day);
  return target;
}



export function financeCategory(tags: string[]): string {
  return tags.find((tag) => !["记账", "转账"].includes(tag)) ?? "未分类";
}

export interface FinanceTrendInputRow {
  day?: string;
  amount?: number;
}

export function financeTrendItems(rows: FinanceTrendInputRow[], range: { startDate?: string; endDate?: string }): Array<{ day: string; income: number; expense: number; net: number; count: number }> {
  const byDay = new Map<string, { day: string; income: number; expense: number; net: number; count: number }>();
  for (const row of rows) {
    const day = row.day || "undated";
    const amount = Number(row.amount ?? 0);
    const bucket = byDay.get(day) ?? { day, income: 0, expense: 0, net: 0, count: 0 };
    if (amount > 0) bucket.income += amount;
    if (amount < 0) bucket.expense += amount;
    bucket.net += amount;
    bucket.count += 1;
    byDay.set(day, bucket);
  }

  const items = Array.from(byDay.values()).sort((left, right) => left.day.localeCompare(right.day));
  if (items.length || !range.startDate || !range.endDate) return items;
  return [];
}
