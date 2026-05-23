import type { IndexStore } from "../index/index-store";
import type { AtomLinkRecord, AtomRecord, ExtensionRecord, LifeOSDataset, ObjectRecord, ProjectionRecord } from "../types";
import { AtomQueryService, linkedAtomsForObject, linkedAtomsForTargets, ObjectQueryService, profileAtomsForObject, objectTargetValues, targetCandidates, linkMatchesTargetSet } from "./query-services";

export interface ObjectSelector {
  id?: string;
  path?: string;
  name?: string;
}

export type ObjectSelectorInput = string | ObjectSelector;

export interface WalletCollectionBill {
  atomId: string;
  date: string;
  value: number;
  wallet: string;
  walletPath: string;
  sourcePath: string;
  line?: number;
  displayParts: AtomRecord["displayParts"];
  description: string;
  displayText: string;
  type: string;
}

export type WalletRepaymentBillType = "manual" | "installment" | "repayment";

export interface WalletRepaymentBill {
  date: string;
  value: number;
  type: WalletRepaymentBillType;
  atomId?: string;
  sourcePath?: string;
  line?: number;
  displayParts?: AtomRecord["displayParts"];
  description?: string;
  displayText?: string;
}

export interface WalletCollectionTransaction {
  atomId: string;
  date: string;
  occurredAt?: number;
  value: number;
  wallet: string;
  walletPath: string;
  sourcePath: string;
  line?: number;
  displayText: string;
  description: string;
  type: "balance" | "loan";
  tags: string[];
  displayParts: AtomRecord["displayParts"];
}

export async function projectionDataset(store: IndexStore, namespace: string): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
  const projections = await store.queryProjections({ namespace });
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items: projections.map((projection) => projection.payload),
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
    .map((projection) => projection.payload);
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
  const projection = object ? (await store.queryProjections({ ownerId: object.objectId }))[0] ?? null : null;
  const relatedAtoms = object ? await profileAtomsForObject(store, object) : await atomsForSelector(store, selector);
  const atomExtensions = relatedAtoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: relatedAtoms.map((atom) => atom.atomId) }) : [];
  const objectExtensions = object ? await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
  const configKey = configNamespace ?? configNamespaceForObjectType(object?.objectType);
  const config = configKey ? objectExtensions.find((extension) => extension.namespace === configKey)?.payload ?? {} : {};
  const timeline = await enrichAtomsWithFacets(store, relatedAtoms.sort(sortByRecent));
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
    source: projection ? "projection" : "query"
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
  const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
  const linksByAtom = groupBy(links, (link) => link.atomId);
  return atoms.map((atom) => ({
    ...atom,
    ...atomFacetSummary(atom.atomId, tagsByAtom, linksByAtom),
    date: atom.occurredAt
  }));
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

export async function liveObjectSummary(
  store: IndexStore,
  object: ObjectRecord,
  allAtoms?: AtomRecord[],
  preloadedData?: {
    allLinks: AtomLinkRecord[];
    atomsMap: Map<string, AtomRecord>;
    extensionsByOwner: Map<string, ExtensionRecord[]>;
    tagsByAtom: Map<string, any[]>;
  }
): Promise<ProjectionRecord["payload"]> {
  let atoms: AtomRecord[] = [];
  let extensions: ExtensionRecord[] = [];
  let config: Record<string, unknown> = {};
  let tags: any[] = [];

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

  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const atomIds = new Set(atoms.map((atom) => atom.atomId));
  const tagsByAtom = groupBy(tags.filter((tag) => atomIds.has(tag.atomId)), (tag) => tag.atomId);
  const atomsById = new Map(atoms.map((atom) => [atom.atomId, atom]));
  const repaymentBills = walletRepaymentBills(walletExtensions, atomsById, tagsByAtom, config);
  const walletSummary = walletSummaryFromExtensions(walletExtensions, config, Date.now(), repaymentBills, atomsById, tagsByAtom);
  const eventAtoms = atoms.filter((atom) => atom.atomType === "event");
  const billAtoms = atoms.filter((atom) => atom.atomType === "bill");
  const totalAmount = walletExtensions.reduce((sum, extension) => sum + Number(extension.payload.amount ?? 0), 0);
  const totalTime = eventAtoms.reduce((sum, atom) => sum + Number(atom.value.time ?? 0), 0);
  const emotionValues = eventAtoms.map((atom) => Number(atom.value.emotion ?? 0)).filter((value) => value !== 0);
  const averageEmotion = emotionValues.length ? emotionValues.reduce((sum, value) => sum + value, 0) / emotionValues.length : 0;
  const creditLimit = Number(config.creditLimit ?? config["信用"] ?? 0);
  const projectFields = object.objectType === "project" ? {
    status: String(config.status ?? "未设置"),
    progress: finiteNumberOrNull(config.progress),
    budget: finiteNumberOrNull(config.budget)
  } : {};
  return {
    objectId: object.objectId,
    objectType: object.objectType,
    name: object.name,
    sourcePath: object.sourcePath,
    atomCount: atoms.length,
    eventCount: eventAtoms.length,
    transactionCount: billAtoms.length,
    totalTime,
    averageEmotion,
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
    futureBillCount: repaymentBills.filter((bill) => Date.parse(String(bill.date)) >= startOfDay(new Date()).getTime()).length,
    birthday: object.objectType === "person" ? birthdayInfo(config) : null,
    fieldFacets: objectFieldFacets(object, config),
    pageFieldFacets: objectFieldFacets(object, config),
    lastActivityAt: Math.max(0, ...atoms.map((atom) => atom.occurredAt ?? 0)),
    ...projectFields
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

export function parseDateString(value: string): Date | null {
  if (!value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return startOfDay(parsed);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

export function daysBetween(start: Date, end: Date): number {
  return Math.floor((end.getTime() - start.getTime()) / 86400000);
}

export function isDateInRange(value: Date, start: Date, end: Date): boolean {
  const time = startOfDay(value).getTime();
  return time >= start.getTime() && time <= end.getTime();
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
    map.set(value, [...(map.get(value) ?? []), item]);
  }
  return map;
}

export function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

export function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}

export function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function formatDateKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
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

export const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5d0, 0x14573, 0x052d0, 0x0a9a8, 0x0e950, 0x06aa0,
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b5a0, 0x195a6,
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0,
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
  0x05aa0, 0x076a3, 0x096d0, 0x04bd7, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0
];

export function leapMonth(year: number): number {
  return LUNAR_INFO[year - 1900] & 0xf;
}

export function monthDays(year: number, month: number): number {
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) ? 30 : 29;
}

export function leapDays(year: number): number {
  return leapMonth(year) ? ((LUNAR_INFO[year - 1900] & 0x10000) ? 30 : 29) : 0;
}

export function lunarYearDays(year: number): number {
  let sum = 348;
  for (let mask = 0x8000; mask > 0x8; mask >>= 1) sum += (LUNAR_INFO[year - 1900] & mask) ? 1 : 0;
  return sum + leapDays(year);
}

export function lunar2Solar(year: number, month: number, day: number): Date {
  let offset = 0;
  for (let current = 1900; current < year; current += 1) offset += lunarYearDays(current);
  const leap = leapMonth(year);
  for (let current = 1; current < month; current += 1) {
    offset += monthDays(year, current);
    if (current === leap) offset += leapDays(year);
  }
  offset += day - 1;
  const date = new Date(new Date(1900, 0, 31).getTime() + offset * 86400000 + 43200000);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function solar2Lunar(value: Date): { year: number; month: number; day: number } {
  let temp = 0;
  const baseDate = new Date(1900, 0, 31);
  let offset = Math.floor((value.getTime() - baseDate.getTime()) / 86400000);
  let index = 1900;
  for (; index < 2050 && offset > 0; index += 1) {
    temp = lunarYearDays(index);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    index -= 1;
  }
  const year = index;
  const leap = leapMonth(index);
  let isLeap = false;
  for (index = 1; index < 13 && offset > 0; index += 1) {
    if (leap > 0 && index === leap + 1 && !isLeap) {
      index -= 1;
      isLeap = true;
      temp = leapDays(year);
    } else {
      temp = monthDays(year, index);
    }
    if (isLeap && index === leap + 1) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && index === leap + 1) {
    if (isLeap) isLeap = false;
    else {
      isLeap = true;
      index -= 1;
    }
  }
  if (offset < 0) {
    offset += temp;
    index -= 1;
  }
  return { year, month: index, day: offset + 1 };
}

export function walletKpis(extensions: ExtensionRecord[]): Record<string, number> {
  const net = extensions
    .filter((extension) => extension.namespace === "wallet")
    .reduce((sum, extension) => sum + Number(extension.payload.amount ?? 0), 0);
  return {
    net,
    cash: net,
    debt: 0
  };
}

export function isWalletLiabilityMovement(payload: Record<string, unknown>, atom: AtomRecord | undefined, tagNames: Iterable<string>): boolean {
  const tags = new Set([...tagNames].map((tag) => String(tag).trim()));
  return tags.has("贷款") || tags.has("loan");
}

export function walletSummaryFromExtensions(
  extensions: ExtensionRecord[],
  config: Record<string, unknown>,
  timestamp: number,
  futureBills: Array<{ date: string; value: number }>,
  atoms: Map<string, AtomRecord>,
  tags: Map<string, Array<{ tag: string }>>
): { currentBalance: number; positiveBalance: number; debt: number; liabilities: number; creditLimit: number; availableCredit: number; futureInflow: number; futureOutflow: number; netWorth: number; initialBalance: number } {
  const rawInitialBalance = Number(config.initialBalance ?? config["初始余额"] ?? 0);
  const initialBalance = Number.isFinite(rawInitialBalance) ? rawInitialBalance : 0;
  let cash = initialBalance;
  let liabilityBalance = 0;
  const creditLimit = Number(config.creditLimit ?? config["信用"] ?? config["信用额度"] ?? 0);

  for (const extension of extensions) {
    const payload = extension.payload ?? {};
    const amount = Number(payload.amount ?? 0);
    const atom = atoms.get(extension.ownerId);
    const tagNames = atom ? (tags.get(atom.atomId) ?? []).map((tag) => tag.tag) : [];

    if (isWalletLiabilityMovement(payload, atom, tagNames)) {
      liabilityBalance += amount;
    } else {
      cash += amount;
    }
  }
  const currentBalance = (cash + liabilityBalance) || 0;
  const positiveBalance = cash || 0;
  const debt = liabilityBalance || 0;
  const liabilities = Math.abs(debt);
  const netWorth = currentBalance;
  const availableCredit = (creditLimit + currentBalance) || 0;
  const todayStart = startOfDay(new Date(timestamp)).getTime();
  const validFutureBills = futureBills.filter((bill) => Date.parse(bill.date) >= todayStart);
  const futureInflow = validFutureBills.filter((bill) => bill.value > 0).reduce((sum, bill) => sum + bill.value, 0) || 0;
  const futureOutflow = validFutureBills.filter((bill) => bill.value < 0).reduce((sum, bill) => sum + bill.value, 0) || 0;
  return { currentBalance, positiveBalance, debt, liabilities, creditLimit, availableCredit, futureInflow, futureOutflow, netWorth, initialBalance };
}

export function walletRepaymentBills(
  extensions: ExtensionRecord[],
  atoms: Map<string, AtomRecord>,
  tags: Map<string, Array<{ tag: string }>>,
  config: Record<string, unknown>
): WalletRepaymentBill[] {
  let bills: WalletRepaymentBill[] = [];
  for (const extension of extensions) {
    const payload = extension.payload ?? {};
    const atom = atoms.get(extension.ownerId);
    const tagNames = atom ? (tags.get(atom.atomId) ?? []).map((tag) => tag.tag) : [];
    if (!atom) continue;
    const amount = Number(atom.value?.amount ?? payload.amount ?? 0);
    if (!isWalletLiabilityMovement(payload, atom, tagNames)) continue;

    const repaymentInfo = repaymentInfoText(payload, atom);
    const { info, billDate } = extractBillOverride(repaymentInfo);
    const sourceDateText = billDate
      ?? String(payload.repaymentDate ?? payload.billDate ?? payload.billingDate ?? config.repaymentDate ?? dateFromTimestamp(atom.occurredAt) ?? "");
    const nextRepaymentDate = defaultRepaymentDate(sourceDateText, config);

    const multiRule = normalizeMultiRule(info);
    const installments = multiRule && nextRepaymentDate
      ? parseInstallmentRecords(multiRule, nextRepaymentDate, amount).map((bill) => withRepaymentBillSource(bill, atom))
      : [];
    if (installments.length) {
      bills = [...bills, ...installments];
      continue;
    }

    const manualBills = parseManualRepaymentRecords(info).map((bill) => withRepaymentBillSource(bill, atom));
    if (manualBills.length) {
      bills = [...bills, ...manualBills];
      continue;
    }

    const fallbackDate = amount < 0 ? nextRepaymentDate : normalizeDateString(sourceDateText);
    if (!fallbackDate) continue;
    bills = [
      ...bills,
      withRepaymentBillSource({
        date: fallbackDate,
        value: amount,
        type: "repayment"
      }, atom)
    ];
  }
  return uniqueRepaymentBills(bills);
}

export function repaymentTerms(payload: Record<string, unknown>, config: Record<string, unknown> = {}): [number, number, number] {
  const rule = String(payload.repaymentRule ?? payload.installment ?? payload.multiRule ?? config.repaymentRule ?? "");
  const firstVal = payload.repaymentDate ?? payload.billDate ?? payload.billingDate ?? config.repaymentDate ?? "";
  const first = Number(firstVal ? Date.parse(String(firstVal)) : 0);
  return [rule ? 1 : 0, first, 0];
}

export function parseManualRepaymentRecords(text: string): Array<{ date: string; value: number; type: "manual" }> {
  if (!text.trim()) return [];
  const legacyMatches = text.match(/\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?/g) ?? [];
  const colonMatches = text.match(/\d{4}-\d{2}-\d{2}:[-+]?\d+(?:\.\d+)?/g) ?? [];
  return [...legacyMatches, ...colonMatches].map((record) => {
    const separator = record.includes("@") ? "@" : ":";
    const [dateText, valueText] = record.split(separator);
    return {
      date: normalizeDateString(dateText.trim()),
      value: Number(valueText ?? 0),
      type: "manual" as const
    };
  }).filter((record) => !!record.date && Number.isFinite(record.value));
}

export function parseInstallmentRecords(rule: string, firstRepaymentDate: string, transactionValue: number): Array<{ date: string; value: number; type: "installment" }> {
  const normalizedRule = normalizeMultiRule(rule);
  if (!normalizedRule) return [];
  const parts = normalizedRule.substring(normalizedRule.indexOf(":") + 1).split(";");
  const [countText, totalAmountText] = String(parts[0] ?? "").split("@");
  const count = Number(countText.match(/\d+/)?.[0] ?? 0);
  const first = parseDate(firstRepaymentDate);
  const totalAmount = totalAmountText === undefined ? transactionValue : Number(totalAmountText);
  if (!first || !Number.isFinite(count) || count <= 0 || !Number.isFinite(totalAmount)) return [];
  for (const part of parts.slice(1)) {
    const [key, value] = part.split("=");
    if (key?.trim().toLowerCase() !== "开始日期" || !value) continue;
    const parsedStart = parseDate(value.trim());
    if (parsedStart) first.setTime(parsedStart.getTime());
  }
  const totalCents = Math.round(totalAmount * 100);
  const baseInstallmentCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - (baseInstallmentCents * count);
  const items: Array<{ date: string; value: number; type: "installment" }> = [];
  for (let i = 0; i < count; i += 1) {
    const date = new Date(first);
    date.setMonth(date.getMonth() + i);
    const cents = i === 0 ? baseInstallmentCents + remainderCents : baseInstallmentCents;
    items.push({ date: formatDateKey(date), value: Number((cents / 100).toFixed(2)), type: "installment" });
  }
  return items;
}

function withRepaymentBillSource<T extends WalletRepaymentBill>(bill: T, atom: AtomRecord | undefined): T {
  if (!atom) return bill;
  return {
    ...bill,
    atomId: atom.atomId,
    sourcePath: atom.sourcePath,
    line: atom.line,
    displayParts: atom.displayParts,
    description: atom.cleanText,
    displayText: atom.displayText
  };
}

function uniqueRepaymentBills(bills: WalletRepaymentBill[]): WalletRepaymentBill[] {
  const seen = new Set<string>();
  return bills.filter((bill) => {
    const key = [bill.atomId ?? "", bill.date, bill.value, bill.type].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function repaymentInfoText(payload: Record<string, unknown>, atom: AtomRecord): string {
  const historyText = Array.isArray(payload.repaymentRecords)
    ? payload.repaymentRecords.join("#")
    : String(payload.repaymentRecords ?? payload.repaymentHistory ?? "");
  return [
    payload.repaymentInfo,
    payload.repaymentRule,
    payload.installment,
    payload.multiRule,
    historyText,
    atom.rawText
  ].map((value) => String(value ?? "").trim()).filter(Boolean).join(" ");
}

function extractBillOverride(info: string): { info: string; billDate: string | null } {
  const match = info.match(/BILL:\s*([\d-]{8,10})\s*(?:;|，|,|\s+|$)/i);
  if (!match) return { info, billDate: null };
  return {
    info: info.replace(match[0], " ").trim(),
    billDate: normalizeDateString(match[1])
  };
}

function normalizeMultiRule(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const match = text.match(/\bMULTI\s*:\s*[^\s,，]+/i);
  if (match) return match[0].replace(/[;,，]+$/, "").replace(/^MULTI\s*:/i, "MULTI:");
  return null;
}

function defaultRepaymentDate(sourceDateText: string, config: Record<string, unknown>): string | null {
  const sourceDate = parseDate(sourceDateText);
  if (!sourceDate) return null;
  const [statementDay, closingDay, repaymentDay] = repaymentTermsFromConfig(config);
  const billingMonth = sourceDate.getDate() >= statementDay ? sourceDate.getMonth() + 1 : sourceDate.getMonth();
  const closeDate = new Date(sourceDate.getFullYear(), billingMonth, Math.min(closingDay, daysInMonth(sourceDate.getFullYear(), billingMonth)));
  const repaymentDate = new Date(closeDate);
  repaymentDate.setDate(Math.min(repaymentDay, daysInMonth(repaymentDate.getFullYear(), repaymentDate.getMonth())));
  if (repaymentDate.getTime() < closeDate.getTime()) {
    repaymentDate.setMonth(repaymentDate.getMonth() + 1);
    repaymentDate.setDate(Math.min(repaymentDay, daysInMonth(repaymentDate.getFullYear(), repaymentDate.getMonth())));
  }
  return formatDateKey(repaymentDate);
}

function repaymentTermsFromConfig(config: Record<string, unknown>): [number, number, number] {
  const terms = numericList(config.repaymentTerms);
  if (terms.length >= 3) return [
    clampMonthDay(terms[0]) ?? 15,
    clampMonthDay(terms[1]) ?? 14,
    clampMonthDay(terms[2]) ?? 15
  ];
  const direct = clampMonthDay(finiteNumber(config.repaymentDay ?? config["还款日"]));
  if (direct) return [15, clampMonthDay(finiteNumber(config.billingDay ?? config["账单日"])) ?? 14, direct];
  return [15, 14, 15];
}

function numericList(value: unknown): number[] {
  if (Array.isArray(value)) return value.map(Number).filter(Number.isFinite);
  if (typeof value === "string") {
    return value.replace(/^\s*\[|\]\s*$/g, "").split(/[,，\s]+/).map(Number).filter(Number.isFinite);
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? [numeric] : [];
}

function finiteNumber(value: unknown): number | null {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function clampMonthDay(value: unknown): number | null {
  const numeric = finiteNumber(value);
  if (!numeric || numeric < 1) return null;
  return Math.min(31, Math.floor(numeric));
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

export function parseDate(value: string): Date | null {
  const normalized = String(value ?? "").trim();
  const compact = normalized.match(/^(\d{4})(\d{2})(\d{2})$/);
  const parsed = new Date(compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function dateFromTimestamp(value: number | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateKey(date);
}

export function normalizeDateString(value: string | undefined): string {
  const date = parseDate(value ?? "");
  return date ? formatDateKey(date) : "";
}

export function inDateWindow(day: string, startDate?: string, endDate?: string): boolean {
  const date = parseDate(day);
  if (!date) return !startDate && !endDate;
  const start = parseDate(startDate ?? "");
  const end = parseDate(endDate ?? "");
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

export function financeCategory(tags: string[]): string {
  return tags.find((tag) => !["记账", "转账"].includes(tag)) ?? "未分类";
}

export function financeTrendItems(rows: any[], range: { startDate?: string; endDate?: string }): Array<{ day: string; income: number; expense: number; net: number; count: number }> {
  const byDay = new Map<string, { day: string; income: number; expense: number; net: number; count: number }>();
  for (const row of rows) {
    const day = row.day || "undated";
    const bucket = byDay.get(day) ?? { day, income: 0, expense: 0, net: 0, count: 0 };
    if (row.amount > 0) bucket.income += row.amount;
    if (row.amount < 0) bucket.expense += row.amount;
    bucket.net += row.amount;
    bucket.count += 1;
    byDay.set(day, bucket);
  }

  const items = Array.from(byDay.values()).sort((left, right) => left.day.localeCompare(right.day));
  if (items.length || !range.startDate || !range.endDate) return items;
  return [];
}

export async function walletCollectionLedger(store: IndexStore): Promise<{
  futureBills: WalletCollectionBill[];
  recentTransactions: WalletCollectionTransaction[];
}> {
  const objects = await store.queryObjects({ objectType: "wallet" });
  if (!objects.length) return { futureBills: [], recentTransactions: [] };
  const objectConfigExtensions = objects.length
    ? await store.queryExtensions({ ownerType: "object", ownerIds: objects.map((object) => object.objectId), namespace: "walletConfig" })
    : [];
  const configByObjectId = new Map(objectConfigExtensions.map((extension) => [extension.ownerId, extension.payload]));

  const bills: WalletCollectionBill[] = [];
  const transactions: WalletCollectionTransaction[] = [];
  for (const object of objects) {
    const atoms = await linkedAtomsForObject(store, object);
    if (!atoms.length) continue;
    const atomIds = atoms.map((atom) => atom.atomId);
    const [extensions, tags] = await Promise.all([
      store.queryExtensions({ ownerType: "atom", ownerIds: atomIds, namespace: "wallet" }),
      store.queryTags({ atomIds })
    ]);
    if (!extensions.length) continue;

    const walletPath = object.sourcePath;
    const walletName = object.name || basenameWithoutMd(walletPath);
    const config = configByObjectId.get(object.objectId) ?? {};
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = groupBy(tags, (tag) => tag.atomId);

    for (const extension of extensions) {
      const atom = atomById.get(extension.ownerId);
      if (!atom) continue;
      const tags = tagsByAtom.get(atom.atomId)?.map((tag) => tag.tag) ?? [];
      const amount = Number(extension.payload.amount ?? atom.value.amount ?? 0);
      transactions.push({
        atomId: atom.atomId,
        date: normalizeDateString(String(dateFromTimestamp(atom.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "")) || "undated",
        occurredAt: atom.occurredAt,
        value: amount,
        wallet: walletName,
        walletPath,
        sourcePath: atom.sourcePath,
        line: atom.line,
        displayText: atom.displayText,
        description: atom.cleanText,
        type: tags.includes("贷款") ? "loan" : "balance",
        tags,
        displayParts: atom.displayParts
      });
    }
    const repaymentBills = walletRepaymentBills(extensions, atomById, tagsByAtom, config);
    for (const bill of repaymentBills) {
      const date = Date.parse(bill.date);
      if (!Number.isFinite(date) || date < startOfDay(new Date()).getTime()) continue;
      const fallbackText = `${walletName} ${bill.type} ${bill.date}`;
      bills.push({
        atomId: bill.atomId ?? `${walletPath}:${bill.type}:${bill.date}:${bill.value}`,
        date: bill.date,
        value: bill.value,
        wallet: walletName,
        walletPath,
        sourcePath: bill.sourcePath ?? walletPath,
        line: bill.line,
        displayParts: bill.displayParts ?? [{ type: "text", text: fallbackText }],
        description: bill.description ?? fallbackText,
        displayText: bill.displayText ?? fallbackText,
        type: bill.type
      });
    }
  }
  return {
    futureBills: bills.sort((left, right) => Date.parse(left.date) - Date.parse(right.date)),
    recentTransactions: transactions.sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0)).slice(0, 80)
  };
}

export function applyWalletCollectionBillMetrics(
  items: ProjectionRecord["payload"][],
  futureBills: WalletCollectionBill[]
): ProjectionRecord["payload"][] {
  const stats = new Map<string, { count: number; futureInflow: number; futureOutflow: number }>();
  const addKey = (key: string, bill: WalletCollectionBill) => {
    const normalized = walletMetricKey(key);
    if (!normalized) return;
    const current = stats.get(normalized) ?? { count: 0, futureInflow: 0, futureOutflow: 0 };
    current.count += 1;
    if (bill.value > 0) current.futureInflow += bill.value;
    else if (bill.value < 0) current.futureOutflow += bill.value;
    stats.set(normalized, current);
  };
  for (const bill of futureBills) {
    addKey(bill.walletPath, bill);
    addKey(bill.wallet, bill);
    addKey(basenameWithoutMd(bill.walletPath), bill);
  }
  return items.map((item) => {
    const stat = [
      item.sourcePath,
      item.name,
      basenameWithoutMd(String(item.sourcePath ?? ""))
    ].map((key) => stats.get(walletMetricKey(String(key ?? "")))).find(Boolean);
    if (!stat) return item;
    return {
      ...item,
      futureBillCount: stat.count,
      futureInflow: stat.futureInflow,
      futureOutflow: stat.futureOutflow
    };
  });
}

export function walletMetricKey(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim().toLowerCase();
}
