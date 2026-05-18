import type { IndexStore } from "../index/index-store";
import type { AtomRecord, ExtensionRecord, LifeOSDataset, ObjectRecord, ProjectionRecord } from "../types";
import { AtomQueryService, linkedAtomsForObject, linkedAtomsForTargets, ObjectQueryService, profileAtomsForObject } from "./query-services";

export interface ObjectSelector {
  id?: string;
  path?: string;
  name?: string;
}

export type ObjectSelectorInput = string | ObjectSelector;

interface WalletCollectionBill {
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

interface WalletCollectionTransaction {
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

interface WalletCollectionDataset extends LifeOSDataset<ProjectionRecord["payload"]> {
  cashBalance: number;
  futureBills: WalletCollectionBill[];
  recentTransactions: WalletCollectionTransaction[];
}

interface FinanceRow {
  atomId: string;
  amount: number;
  absAmount: number;
  day: string;
  category: string;
  method: string;
  walletPath: string;
  sourcePath: string;
  line?: number;
  occurredAt?: number;
  displayText: string;
  cleanText: string;
  tags: string[];
  displayParts: AtomRecord["displayParts"];
}

interface FinanceAnalysisWindow {
  overview: LifeOSDataset;
  daily: LifeOSDataset;
  category: LifeOSDataset;
  account: LifeOSDataset;
  trend: LifeOSDataset;
  transactions: LifeOSDataset<FinanceRow>;
}

export class WalletConsumer {
  private readonly atoms: AtomQueryService;
  private readonly objects: ObjectQueryService;

  constructor(private readonly store: IndexStore) {
    this.atoms = new AtomQueryService(store);
    this.objects = new ObjectQueryService(store);
  }

  async collection(): Promise<WalletCollectionDataset> {
    const startedAt = perfNow();
    const projectionStartedAt = perfNow();
    const projectionDataset = await cleanObjectProjectionDataset(this.store, "walletSummary", "wallet");
    const projectionMs = elapsedMs(projectionStartedAt);
    const liveStartedAt = perfNow();
    const dataset = projectionDataset ?? await liveObjectSummaryDataset(this.store, "walletSummary", "wallet");
    const liveMs = projectionDataset ? 0 : elapsedMs(liveStartedAt);
    const ledgerStartedAt = perfNow();
    const ledger = await walletCollectionLedger(this.store);
    const ledgerMs = elapsedMs(ledgerStartedAt);
    const items = applyWalletCollectionBillMetrics(dataset.items, ledger.futureBills);
    const totalBalance = items.reduce((sum, item) => sum + Number(item.currentBalance ?? item.balance ?? item.totalAmount ?? 0), 0);
    const cashBalance = items.reduce((sum, item) => sum + Number(item.positiveBalance ?? Math.max(0, Number(item.currentBalance ?? item.balance ?? item.totalAmount ?? 0))), 0);
    const liabilities = items.reduce((sum, item) => sum + Math.abs(Number(item.debt ?? item.liabilities ?? 0)), 0);
    const availableCredit = items.reduce((sum, item) => sum + Number(item.availableCredit ?? 0), 0);
    const futureBills = ledger.futureBills;
    const futureInflow = futureBills.filter((bill) => bill.value > 0).reduce((sum, bill) => sum + bill.value, 0);
    const futureOutflow = futureBills.filter((bill) => bill.value < 0).reduce((sum, bill) => sum + bill.value, 0);
    return {
      ...dataset,
      items,
      cashBalance,
      futureBills,
      recentTransactions: ledger.recentTransactions,
      metrics: {
        wallets: items.length,
        totalBalance,
        cashBalance,
        liabilities,
        availableCredit,
        futureBillCount: futureBills.length,
        futureInflow,
        futureOutflow,
        "telemetry.consumerQueryMs": elapsedMs(startedAt),
        "telemetry.walletProjectionQueryMs": projectionMs,
        "telemetry.walletLiveFallbackMs": liveMs,
        "telemetry.walletLedgerQueryMs": ledgerMs,
        "telemetry.walletCollectionSource": dataset.source
      }
    };
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    const object = await resolveObject(this.store, selector, "wallet");
    const projection = object ? (await this.store.queryProjections({ namespace: "walletSummary", ownerId: object.objectId }))[0] ?? null : null;
    const atoms = object ? await linkedAtomsForObject(this.store, object) : await atomsForSelector(this.store, selector);
    const atomExtensions = atoms.length ? await this.store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    const objectExtensions = object ? await this.store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
    const walletExtensions = atomExtensions.filter((extension) => extension.namespace === "wallet");
    const config = objectExtensions.find((extension) => extension.namespace === "walletConfig")?.payload ?? {};
    const atomIds = atoms.map((atom) => atom.atomId);
    const [tags, links] = atomIds.length ? await Promise.all([
      this.store.queryTags({ atomIds }),
      this.store.queryLinks({ atomIds })
    ]) : [[], []];
    const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
    const linksByAtom = groupBy(links, (link) => link.atomId);
    const atomsById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const repaymentBills = walletRepaymentBills(walletExtensions, atomsById, tagsByAtom, config);
    const summary = walletSummaryFromExtensions(walletExtensions, config, Date.now(), repaymentBills, atomsById, tagsByAtom);
    const enrichedAtoms = atoms.map((atom) => {
      const facet = atomFacetSummary(atom.atomId, tagsByAtom, linksByAtom);
      return {
        ...atom,
        ...facet,
        date: atom.occurredAt,
        amount: Number(atom.value.amount ?? 0),
        time: Number(atom.value.time ?? 0),
        emotion: Number(atom.value.emotion ?? 0)
      };
    });
    const recentBills = enrichedAtoms
      .filter((atom) => atom.atomType === "bill")
      .sort(sortByRecent)
      .slice(0, 20);
    return {
      kind: "wallet.profile",
      generatedAt: Date.now(),
      items: [{
        object,
        projection,
        config,
        kpis: walletKpis(walletExtensions),
        summary,
        repaymentBills,
        upcomingBills: repaymentBills.filter((bill) => Date.parse(String(bill.date)) >= startOfDay(new Date()).getTime()).sort((left, right) => Date.parse(String(left.date)) - Date.parse(String(right.date))).slice(0, 20),
        recentBills,
        transactions: enrichedAtoms.filter((atom) => atom.atomType === "bill"),
        relatedEvents: enrichedAtoms.filter((atom) => atom.atomType === "event"),
        extensions: [...objectExtensions, ...atomExtensions]
      }],
      source: projection ? "projection" : "query"
    };
  }
}

export class PersonConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  collection() {
    return liveObjectSummaryDataset(this.store, "personSummary", "person");
  }
  async timeline(selector: ObjectSelectorInput) {
    return profileTimeline(this.store, selector, "person.timeline", "person");
  }
  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "person.profile", "personConfig", "person");
  }
}

export class ProjectConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  collection() {
    return liveObjectSummaryDataset(this.store, "projectSummary", "project");
  }
  async profile(selector: ObjectSelectorInput) {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "project.profile", "projectConfig", "project");
  }
}

export class TaskConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }
  compass() {
    return liveObjectSummaryDataset(this.store, "taskSummary", "task");
  }
  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "task.profile", "taskConfig", "task");
  }
}

export class ObjectConsumer {
  private readonly objects: ObjectQueryService;
  private readonly atoms: AtomQueryService;

  constructor(private readonly store: IndexStore) {
    this.objects = new ObjectQueryService(store);
    this.atoms = new AtomQueryService(store);
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "object.profile");
  }
}

export class FinanceConsumer {
  constructor(private readonly store: IndexStore) {}
  dailySummary() {
    return projectionDataset(this.store, "financeDailySummary");
  }
  categoryBreakdown() {
    return projectionDataset(this.store, "financeCategorySummary");
  }
  async overview(): Promise<LifeOSDataset> {
    const walletExtensions = await this.nonTransferWalletExtensions();
    const amounts = walletExtensions.map((extension) => Number(extension.payload.amount ?? 0));
    const income = amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
    const expense = amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
    return {
      kind: "finance.overview",
      generatedAt: Date.now(),
      items: [{ income, expense, net: income + expense, count: amounts.length }],
      metrics: { income, expense, net: income + expense, count: amounts.length },
      source: "query"
    };
  }

  async analysisWindow(range: { startDate?: string; endDate?: string } = {}): Promise<FinanceAnalysisWindow> {
    const rows = (await this.financeRows()).filter((row) => inDateWindow(row.day, range.startDate, range.endDate));
    const amounts = rows.map((row) => row.amount);
    const income = amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
    const expense = amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
    const byDay = new Map<string, number>();
    const byCategory = new Map<string, number>();
    const byAccount = new Map<string, { method: string; walletPath: string; income: number; expense: number; net: number; count: number }>();

    for (const row of rows) {
      byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.amount);
      byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
      const accountKey = row.walletPath || row.method || "未归属账户";
      const account = byAccount.get(accountKey) ?? {
        method: row.method || "未归属账户",
        walletPath: row.walletPath,
        income: 0,
        expense: 0,
        net: 0,
        count: 0
      };
      if (row.amount > 0) account.income += row.amount;
      if (row.amount < 0) account.expense += row.amount;
      account.net += row.amount;
      account.count += 1;
      byAccount.set(accountKey, account);
    }

    return {
      overview: {
        kind: "finance.overview.window",
        generatedAt: Date.now(),
        items: [{ income, expense, net: income + expense, count: amounts.length, ...range }],
        metrics: { income, expense, net: income + expense, count: amounts.length },
        source: "query"
      },
      daily: {
        kind: "financeDailySummary.window",
        generatedAt: Date.now(),
        items: Array.from(byDay.entries())
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([day, amount]) => ({ day, amount })),
        source: "query"
      },
      category: {
        kind: "financeCategorySummary.window",
        generatedAt: Date.now(),
        items: Array.from(byCategory.entries()).map(([category, amount]) => ({ category, amount })),
        source: "query"
      },
      account: {
        kind: "financeAccountSummary.window",
        generatedAt: Date.now(),
        items: Array.from(byAccount.values()).sort((left, right) => Math.abs(right.net) - Math.abs(left.net)),
        source: "query"
      },
      trend: {
        kind: "financeTrend.window",
        generatedAt: Date.now(),
        items: financeTrendItems(rows, range),
        source: "query"
      },
      transactions: {
        kind: "financeTransactions.window",
        generatedAt: Date.now(),
        items: rows.sort((left, right) => right.day.localeCompare(left.day) || Math.abs(right.amount) - Math.abs(left.amount)),
        metrics: { count: rows.length },
        source: "query"
      }
    };
  }

  private async nonTransferWalletExtensions(): Promise<ExtensionRecord[]> {
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet" });
    if (!walletExtensions.length) return [];
    const tags = await this.store.queryTags({ atomIds: walletExtensions.map((extension) => extension.ownerId) });
    const transferAtomIds = new Set(tags.filter((tag) => tag.tag === "转账").map((tag) => tag.atomId));
    return walletExtensions.filter((extension) => !transferAtomIds.has(extension.ownerId));
  }

  private async financeRows(): Promise<FinanceRow[]> {
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet" });
    const atoms = walletExtensions.length ? await this.store.queryAtoms({ atomIds: walletExtensions.map((extension) => extension.ownerId) }) : [];
    const tags = atoms.length ? await this.store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const links = atoms.length ? await this.store.queryLinks({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = new Map<string, string[]>();
    for (const tag of tags) tagsByAtom.set(tag.atomId, [...(tagsByAtom.get(tag.atomId) ?? []), tag.tag]);
    const linksByAtom = groupBy(links, (link) => link.atomId);

    return walletExtensions
      .map((extension) => {
        const atom = atomById.get(extension.ownerId);
        const atomTags = tagsByAtom.get(extension.ownerId) ?? [];
        const walletLink = (linksByAtom.get(extension.ownerId) ?? []).find((link) => link.role === "wallet");
        const walletPath = walletLink?.targetPath ?? String(extension.payload.walletTarget ?? "");
        const amount = Number(extension.payload.amount ?? 0);
        return {
          atomId: extension.ownerId,
          amount,
          absAmount: Math.abs(amount),
          day: normalizeDateString(String(dateFromTimestamp(atom?.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "")) || "undated",
          category: financeCategory(atomTags),
          method: walletLink?.targetName || basenameWithoutMd(walletPath) || "未归属账户",
          walletPath,
          sourcePath: atom?.sourcePath ?? "",
          line: atom?.line,
          occurredAt: atom?.occurredAt,
          displayText: atom?.displayText ?? atom?.cleanText ?? atom?.text ?? "",
          cleanText: atom?.cleanText ?? atom?.text ?? "",
          tags: atomTags,
          displayParts: atom?.displayParts ?? [],
          isTransfer: atomTags.includes("转账")
        };
      })
      .filter((row) => !row.isTransfer);
  }
}

export class LivingCostConsumer {
  constructor(private readonly store: IndexStore) {}
  summary() {
    return projectionDataset(this.store, "livingCostSummary");
  }
  async items(): Promise<LifeOSDataset> {
    const extensions = await this.store.queryExtensions({ namespace: "livingCost" });
    const atoms = extensions.length ? await this.store.queryAtoms({ atomIds: extensions.map((extension) => extension.ownerId) }) : [];
    const tags = atoms.length ? await this.store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
    const atomById = new Map(atoms.map((atom) => [atom.atomId, atom]));
    const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
    const items = dedupeLivingCostItems(extensions.map((extension) => {
      const atom = atomById.get(extension.ownerId);
      return livingCostItem(extension.payload, atom, tagsByAtom.get(extension.ownerId)?.map((tag) => tag.tag) ?? []);
    }));
    return {
      kind: "livingCost.items",
      generatedAt: Date.now(),
      items,
      metrics: {
        count: items.length,
        activeCount: items.filter((item) => item.isActive).length,
        totalDays: items.reduce((sum, item) => sum + Number(item.days ?? 0), 0),
        expectedDailyCost: items.reduce((sum, item) => sum + Number(item.expectedTodayCost ?? 0), 0),
        actualDailyCost: items.filter((item) => item.isActive).reduce((sum, item) => sum + Number(item.todayCost ?? 0), 0),
        activeDailyCost: items.reduce((sum, item) => sum + Number(item.todayCost ?? 0), 0)
      },
      source: "query"
    };
  }
}

export class ActivityConsumer {
  constructor(private readonly store: IndexStore) {}

  async all(): Promise<LifeOSDataset> {
    return activityDataset(this.store, "activity.all", await this.store.queryAtoms({}));
  }

  async events(): Promise<LifeOSDataset> {
    return activityDataset(this.store, "activity.events", await this.store.queryAtoms({ atomType: "event" }));
  }

  async diary(sourcePath: string): Promise<LifeOSDataset> {
    if (!sourcePath) return activityDataset(this.store, "activity.diary", []);
    const dayRange = diaryDayRange(sourcePath);
    const atoms = dayRange
      ? await this.store.queryAtoms({ occurredAfter: dayRange.start, occurredBefore: dayRange.end })
      : await this.store.queryAtoms({ sourcePath });
    const dataset = await activityDataset(this.store, "activity.diary", atoms, { excludeTransferBills: true });
    const relatedSources = [...new Set((dataset.items as Array<AtomRecord & { sourcePath?: string }>).map((atom) => atom.sourcePath).filter((path) => path && path !== sourcePath))]
      .sort((left, right) => left.localeCompare(right, "zh-Hans-CN"))
      .map((path) => ({ sourcePath: path, label: basenameWithoutMd(path) }));
    return { ...dataset, relatedSources };
  }
}

export class LifeOSConsumers {
  readonly wallet: WalletConsumer;
  readonly person: PersonConsumer;
  readonly project: ProjectConsumer;
  readonly task: TaskConsumer;
  readonly object: ObjectConsumer;
  readonly finance: FinanceConsumer;
  readonly livingCost: LivingCostConsumer;
  readonly activity: ActivityConsumer;

  constructor(store: IndexStore) {
    this.wallet = new WalletConsumer(store);
    this.person = new PersonConsumer(store);
    this.project = new ProjectConsumer(store);
    this.task = new TaskConsumer(store);
    this.object = new ObjectConsumer(store);
    this.finance = new FinanceConsumer(store);
    this.livingCost = new LivingCostConsumer(store);
    this.activity = new ActivityConsumer(store);
  }
}

async function projectionDataset(store: IndexStore, namespace: string): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
  const projections = await store.queryProjections({ namespace });
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items: projections.map((projection) => projection.payload),
    source: "projection"
  };
}

async function cleanObjectProjectionDataset(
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

async function profileTimeline(store: IndexStore, selector: ObjectSelectorInput, kind: string, objectType?: string): Promise<LifeOSDataset> {
  const object = await resolveObject(store, selector, objectType);
  const atoms = object ? await profileAtomsForObject(store, object) : await atomsForSelector(store, selector);
  return {
    kind,
    generatedAt: Date.now(),
    items: atoms.sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)),
    source: "query"
  };
}

async function objectProfileDataset(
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

function configNamespaceForObjectType(objectType?: string): string | null {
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

async function enrichAtomsWithFacets(store: IndexStore, atoms: AtomRecord[]): Promise<Array<AtomRecord & { tags: string[]; links: string[]; wallet?: string; walletPath?: string; date?: number }>> {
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

function atomFacetSummary(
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

async function activityDataset(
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

async function liveObjectSummaryDataset(store: IndexStore, namespace: string, objectType: string): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
  const objects = await store.queryObjects({ objectType });
  if (!objects.length) return projectionDataset(store, namespace);
  const items = await Promise.all(objects.map((object) => liveObjectSummary(store, object)));
  return {
    kind: namespace,
    generatedAt: Date.now(),
    items,
    source: "query"
  };
}

async function liveObjectSummary(store: IndexStore, object: ObjectRecord, allAtoms?: AtomRecord[]): Promise<ProjectionRecord["payload"]> {
  const atoms = await profileAtomsForObject(store, object, allAtoms);
  const extensions = atoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
  const walletExtensions = extensions.filter((extension) => extension.namespace === "wallet");
  const config = (await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }))[0]?.payload ?? {};
  const tags = atoms.length ? await store.queryTags({ atomIds: atoms.map((atom) => atom.atomId) }) : [];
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
  const creditLimit = Number(config.creditLimit ?? 0);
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

function objectFieldFacets(object: ObjectRecord, config: Record<string, unknown>): string[] {
  const props = object.props ?? {};
  const candidates = [
    ...OBJECT_FIELD_FACET_KEYS.map((key) => props[key]),
    ...OBJECT_FIELD_FACET_KEYS.map((key) => config[key]),
    object.objectType === "wallet" ? config.walletKind : null,
    object.objectType === "person" ? config.relation : null,
    object.objectType === "person" ? config.birthdayType : null
  ];
  return normalizeFacetValues(candidates, new Set([object.supertag, object.objectType]));
}

const OBJECT_FIELD_FACET_KEYS = [
  "\u7c7b\u578b",
  "type",
  "Type",
  "walletType",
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

function finiteNumberOrNull(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function livingCostItem(payload: Record<string, unknown>, atom: AtomRecord | undefined, tags: string[]): Record<string, unknown> {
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

function dedupeLivingCostItems(items: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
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

function parseDateString(value: string): Date | null {
  if (!value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return startOfDay(parsed);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

function daysBetween(start: Date, end: Date): number {
  return Math.floor((end.getTime() - start.getTime()) / 86400000);
}

function isDateInRange(value: Date, start: Date, end: Date): boolean {
  const time = startOfDay(value).getTime();
  return time >= start.getTime() && time <= end.getTime();
}

async function atomsForSelector(store: IndexStore, selector: ObjectSelectorInput): Promise<AtomRecord[]> {
  const normalized = normalizeSelector(selector);
  return linkedAtomsForTargets(store, [normalized.path, normalized.name, normalized.id].filter((value): value is string => !!value));
}

async function resolveObject(store: IndexStore, selector: ObjectSelectorInput, objectType?: string): Promise<ObjectRecord | null> {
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

function normalizeSelector(selector: ObjectSelectorInput): ObjectSelector {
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

function pathCandidates(value?: string): string[] {
  if (!value) return [];
  const normalized = value.replace(/\\/g, "/").replace(/^\/+/, "");
  return normalized.toLowerCase().endsWith(".md") ? [normalized] : [normalized, `${normalized}.md`];
}

function normalizeComparableName(value: string): string {
  return basenameWithoutMd(value).trim().toLowerCase();
}

function basenameWithoutMd(value: string): string {
  const normalized = value.replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
}

function diaryDayRange(sourcePath: string): { start: number; end: number } | null {
  const day = String(sourcePath ?? "").match(/(\d{4}-\d{2}-\d{2})/)?.[1];
  if (!day) return null;
  const start = Date.parse(day);
  if (!Number.isFinite(start)) return null;
  return { start, end: start + 86400000 - 1 };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    map.set(value, [...(map.get(value) ?? []), item]);
  }
  return map;
}

function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}

function walletKpis(extensions: ExtensionRecord[]): Record<string, number> {
  const amounts = extensions.map((extension) => Number(extension.payload.amount ?? 0));
  const income = amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
  const expense = amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
  return { income, expense, net: income + expense, count: amounts.length };
}

interface WalletRepaymentBill {
  atomId: string;
  date: string;
  value: number;
  walletTarget: string;
  sourcePath: string;
  line?: number;
  displayParts: AtomRecord["displayParts"];
  description: string;
  displayText: string;
  type: "default" | "installment" | "manual";
}

function walletSummaryFromExtensions(
  extensions: ExtensionRecord[],
  config: Record<string, unknown>,
  now = Date.now(),
  repaymentBills: WalletRepaymentBill[] = [],
  atomsById?: Map<string, AtomRecord>,
  tagsByAtom?: Map<string, Array<{ tag: string }>>
): Record<string, number> {
  const rawInitialBalance = Number(config.initialBalance ?? 0);
  const initialBalance = Number.isFinite(rawInitialBalance) ? rawInitialBalance : 0;
  let positiveBalance = initialBalance;
  let debt = 0;

  for (const extension of extensions) {
    const amount = Number(extension.payload.amount ?? 0);
    const atomId = extension.ownerId;
    const atomTags = tagsByAtom?.get(atomId)?.map(t => t.tag) ?? [];
    const hasLoanTag = atomTags.includes("贷款");
    if (hasLoanTag) {
      debt += amount;
    } else {
      positiveBalance += amount;
    }
  }

  const currentBalance = positiveBalance + debt;
  const creditLimit = Number(config.creditLimit ?? 0);
  let futureInflow = 0;
  let futureOutflow = 0;
  for (const bill of repaymentBills) {
    const date = Date.parse(bill.date);
    if (!Number.isFinite(date) || date < now) continue;
    const amount = Number(bill.value ?? 0);
    if (amount > 0) futureInflow += amount;
    else if (amount < 0) futureOutflow += amount;
  }
  return {
    positiveBalance,
    initialBalance,
    debt,
    currentBalance,
    netWorth: currentBalance,
    creditLimit,
    availableCredit: creditLimit + currentBalance,
    futureInflow,
    futureOutflow,
    billCount: repaymentBills.length
  };
}

function walletRepaymentBills(
  extensions: ExtensionRecord[],
  atomsById: Map<string, AtomRecord>,
  tagsByAtom: Map<string, Array<{ tag: string }>>,
  config: Record<string, unknown>
): WalletRepaymentBill[] {
  const bills: WalletRepaymentBill[] = [];
  for (const extension of extensions) {
    const atom = atomsById.get(extension.ownerId);
    if (!atom) continue;
    const tags = tagsByAtom.get(atom.atomId)?.map((tag) => tag.tag) ?? [];
    const hasLoanTag = tags.includes("贷款");
    if (!hasLoanTag) continue;
    const explicit = parseManualRepaymentRecords(atom.rawText);
    const multiRule = typeof extension.payload.multiRule === "string" ? extension.payload.multiRule : null;
    const baseDate = String(extension.payload.billingDate ?? extension.payload.billDate ?? dateFromTimestamp(atom.occurredAt) ?? "");
    const amount = Number(extension.payload.amount ?? atom.value.amount ?? 0);
    const firstRepaymentDate = calculateNextRepaymentDate(baseDate, repaymentTerms(config));
    const records = multiRule
      ? parseInstallmentRecords(multiRule, firstRepaymentDate, amount)
      : explicit.length
        ? explicit
        : hasLoanTag && amount < 0
          ? [{ date: firstRepaymentDate, value: amount, type: "default" as const }]
          : [];
    for (const record of records) {
      if (!record.date || !Number.isFinite(record.value) || record.value === 0) continue;
      bills.push({
        atomId: atom.atomId,
        date: normalizeDateString(record.date),
        value: record.value,
        walletTarget: String(extension.payload.walletTarget ?? ""),
        sourcePath: atom.sourcePath,
        line: atom.line,
        displayParts: atom.displayParts,
        description: atom.cleanText,
        displayText: atom.displayText,
        type: record.type
      });
    }
  }
  return bills.sort((left, right) => Date.parse(left.date) - Date.parse(right.date));
}

async function walletCollectionLedger(store: IndexStore): Promise<{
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
      bills.push({
        atomId: bill.atomId,
        date: bill.date,
        value: bill.value,
        wallet: walletName,
        walletPath,
        sourcePath: bill.sourcePath,
        line: bill.line,
        displayParts: bill.displayParts,
        description: bill.description,
        displayText: bill.displayText,
        type: bill.type
      });
    }
  }
  return {
    futureBills: bills.sort((left, right) => Date.parse(left.date) - Date.parse(right.date)),
    recentTransactions: transactions.sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0)).slice(0, 80)
  };
}

function applyWalletCollectionBillMetrics(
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

function walletMetricKey(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim().toLowerCase();
}

function parseManualRepaymentRecords(text: string): Array<{ date: string; value: number; type: "manual" }> {
  const explicit = text.match(/\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?/g) ?? [];
  const repayDirectives = text.match(/\b(?:REPAY|还款)\s*:\s*[^\s;,，]+/gi)?.map((item) => item.replace(/^\b(?:REPAY|还款)\s*:\s*/i, "")) ?? [];
  return [...explicit, ...repayDirectives.flatMap((item) => item.split("#"))].map((item) => {
    const [dateRaw, valueRaw] = item.split("@");
    return { date: normalizeDateString(dateRaw), value: Number(valueRaw ?? 0), type: "manual" as const };
  }).filter((record) => record.date && Number.isFinite(record.value));
}

function parseInstallmentRecords(rule: string, firstRepaymentDate: string, transactionValue: number): Array<{ date: string; value: number; type: "installment" }> {
  const cleanRule = rule.replace(/^MULTI\s*:\s*/i, "");
  const parts = cleanRule.split(";");
  const [countRaw, totalRaw] = (parts[0] ?? "").split("@");
  const count = Number(countRaw);
  const total = totalRaw === undefined ? transactionValue : Number(totalRaw);
  if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(total)) return [];
  let startDate = parseDate(firstRepaymentDate) ?? new Date();
  for (const part of parts.slice(1)) {
    const [key, value] = part.split("=");
    if (key?.trim() === "开始日期" && value) startDate = parseDate(value.trim()) ?? startDate;
  }
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(startDate);
    date.setMonth(startDate.getMonth() + index);
    const cents = index === 0 ? baseCents + remainder : baseCents;
    return { date: formatDateKey(date), value: Number((cents / 100).toFixed(2)), type: "installment" as const };
  });
}

function calculateNextRepaymentDate(dateValue: string, terms: [number, number, number]): string {
  const input = parseDate(dateValue) ?? new Date();
  const [startDay, closeDay, repaymentDay] = terms;
  let year = input.getFullYear();
  let month = input.getMonth();
  if (input.getDate() >= startDay) month += 1;
  const closeDate = new Date(year, month, closeDay);
  const repaymentDate = new Date(closeDate);
  repaymentDate.setDate(repaymentDay);
  if (repaymentDate.getTime() < closeDate.getTime()) repaymentDate.setMonth(repaymentDate.getMonth() + 1);
  return formatDateKey(repaymentDate);
}

function repaymentTerms(config: Record<string, unknown>): [number, number, number] {
  const terms = Array.isArray(config.repaymentTerms) ? config.repaymentTerms.map(Number).filter(Number.isFinite) : [];
  if (terms.length >= 3) return [terms[0], terms[1], terms[2]];
  const billingDay = Number(config.billingDay ?? 14);
  const repaymentDay = Number(config.repaymentDay ?? terms[0] ?? 15);
  return [15, Number.isFinite(billingDay) ? billingDay : 14, Number.isFinite(repaymentDay) ? repaymentDay : 15];
}

function normalizeDateString(value: string | undefined): string {
  const date = parseDate(value ?? "");
  return date ? formatDateKey(date) : "";
}

function parseDate(value: string): Date | null {
  if (!value) return null;
  const normalized = value.trim().replace(/\//g, "-").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function dateFromTimestamp(value: number | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateKey(date);
}

function inDateWindow(day: string, startDate?: string, endDate?: string): boolean {
  const date = parseDate(day);
  if (!date) return !startDate && !endDate;
  const start = parseDate(startDate ?? "");
  const end = parseDate(endDate ?? "");
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

function financeCategory(tags: string[]): string {
  return tags.find((tag) => !["记账", "转账"].includes(tag)) ?? "未分类";
}

function financeTrendItems(rows: FinanceRow[], range: { startDate?: string; endDate?: string }): Array<{ day: string; income: number; expense: number; net: number; count: number }> {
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

function profileMetrics(object: ObjectRecord | null, atoms: AtomRecord[], extensions: ExtensionRecord[]): Record<string, number | string> {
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

function sortByRecent(left: AtomRecord, right: AtomRecord): number {
  return (right.occurredAt ?? 0) - (left.occurredAt ?? 0);
}

function birthdayInfo(config: Record<string, unknown>, todayInput = new Date()): Record<string, number | string | boolean> | null {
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

function birthdayPayload(original: string, target: Date, today: Date, isLunar: boolean, isManual: boolean): Record<string, number | string | boolean> {
  return {
    original,
    targetDate: formatDateKey(target),
    days: Math.ceil((target.getTime() - today.getTime()) / 86400000),
    isLunar,
    isManual
  };
}

function stringProp(config: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = config[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value).trim();
  }
  return null;
}

function parseDateLike(value: string, currentYear: number): Date | null {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const [year, month, day] = parts.length >= 3 ? parts : [currentYear, parts[0], parts[1]];
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function parseBirthdayDate(value: string, currentYear: number): Date | null {
  const parts = value.match(/\d+/g)?.map(Number) ?? [];
  if (parts.length < 2) return null;
  const month = parts[parts.length - 2];
  const day = parts[parts.length - 1];
  const date = new Date(currentYear, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function nextLunarBirthday(value: string, today: Date): Date | null {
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

function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatDateKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

const LUNAR_INFO = [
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

function leapMonth(year: number): number {
  return LUNAR_INFO[year - 1900] & 0xf;
}

function monthDays(year: number, month: number): number {
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) ? 30 : 29;
}

function leapDays(year: number): number {
  return leapMonth(year) ? ((LUNAR_INFO[year - 1900] & 0x10000) ? 30 : 29) : 0;
}

function lunarYearDays(year: number): number {
  let sum = 348;
  for (let mask = 0x8000; mask > 0x8; mask >>= 1) sum += (LUNAR_INFO[year - 1900] & mask) ? 1 : 0;
  return sum + leapDays(year);
}

function lunar2Solar(year: number, month: number, day: number): Date {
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

function solar2Lunar(value: Date): { year: number; month: number; day: number } {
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
