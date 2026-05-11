import type { IndexStore } from "../index/index-store";
import type { AtomRecord, ExtensionRecord, LifeOSDataset, ObjectRecord, ProjectionRecord } from "../types";
import { AtomQueryService, ObjectQueryService } from "./query-services";

export interface ObjectSelector {
  id?: string;
  path?: string;
  name?: string;
}

export type ObjectSelectorInput = string | ObjectSelector;

export class WalletConsumer {
  private readonly atoms: AtomQueryService;
  private readonly objects: ObjectQueryService;

  constructor(private readonly store: IndexStore) {
    this.atoms = new AtomQueryService(store);
    this.objects = new ObjectQueryService(store);
  }

  async collection(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    const dataset = await projectionDataset(this.store, "walletSummary");
    const totalBalance = dataset.items.reduce((sum, item) => sum + Number(item.balance ?? item.totalAmount ?? 0), 0);
    return {
      ...dataset,
      metrics: { wallets: dataset.items.length, totalBalance }
    };
  }

  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    const object = await resolveObject(this.store, selector, "wallet");
    const projection = object ? (await this.store.queryProjections({ namespace: "walletSummary", ownerId: object.objectId }))[0] ?? null : null;
    const atoms = object ? await this.atoms.byLinkedObject(object.sourcePath) : [];
    const atomExtensions = atoms.length ? await this.store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    const objectExtensions = object ? await this.store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
    const walletExtensions = atomExtensions.filter((extension) => extension.namespace === "wallet");
    const recentBills = atoms
      .filter((atom) => atom.atomType === "bill")
      .sort(sortByRecent)
      .slice(0, 20);
    return {
      kind: "wallet.profile",
      generatedAt: Date.now(),
      items: [{
        object,
        projection,
        config: objectExtensions.find((extension) => extension.namespace === "walletConfig")?.payload ?? {},
        kpis: walletKpis(walletExtensions),
        recentBills,
        transactions: atoms.filter((atom) => atom.atomType === "bill"),
        relatedEvents: atoms.filter((atom) => atom.atomType === "event"),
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
    return projectionDataset(this.store, "personSummary");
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
    return projectionDataset(this.store, "projectSummary");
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
    return projectionDataset(this.store, "taskSummary");
  }
  async profile(selector: ObjectSelectorInput): Promise<LifeOSDataset> {
    return objectProfileDataset(this.store, this.objects, this.atoms, selector, "task.profile", "taskConfig", "task");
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

  private async nonTransferWalletExtensions(): Promise<ExtensionRecord[]> {
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet" });
    if (!walletExtensions.length) return [];
    const tags = await this.store.queryTags({});
    const transferAtomIds = new Set(tags.filter((tag) => tag.tag === "转账").map((tag) => tag.atomId));
    return walletExtensions.filter((extension) => !transferAtomIds.has(extension.ownerId));
  }
}

export class LivingCostConsumer {
  constructor(private readonly store: IndexStore) {}
  summary() {
    return projectionDataset(this.store, "livingCostSummary");
  }
  async items(): Promise<LifeOSDataset> {
    const extensions = await this.store.queryExtensions({ namespace: "livingCost" });
    return {
      kind: "livingCost.items",
      generatedAt: Date.now(),
      items: extensions.map((extension) => extension.payload),
      metrics: {
        count: extensions.length,
        totalDays: extensions.reduce((sum, extension) => sum + Number(extension.payload.days ?? 0), 0)
      },
      source: "query"
    };
  }
}

export class LifeOSConsumers {
  readonly wallet: WalletConsumer;
  readonly person: PersonConsumer;
  readonly project: ProjectConsumer;
  readonly task: TaskConsumer;
  readonly finance: FinanceConsumer;
  readonly livingCost: LivingCostConsumer;

  constructor(store: IndexStore) {
    this.wallet = new WalletConsumer(store);
    this.person = new PersonConsumer(store);
    this.project = new ProjectConsumer(store);
    this.task = new TaskConsumer(store);
    this.finance = new FinanceConsumer(store);
    this.livingCost = new LivingCostConsumer(store);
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

async function profileTimeline(store: IndexStore, selector: ObjectSelectorInput, kind: string, objectType?: string): Promise<LifeOSDataset> {
  const object = await resolveObject(store, selector, objectType);
  const links = object ? await store.queryLinks({ targetPath: object.sourcePath }) : [];
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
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
  configNamespace: string,
  objectType?: string
): Promise<LifeOSDataset> {
  const object = await resolveObject(store, selector, objectType);
  const projection = object ? (await store.queryProjections({ ownerId: object.objectId }))[0] ?? null : null;
  const relatedAtoms = object ? await atoms.byLinkedObject(object.sourcePath) : [];
  const atomExtensions = relatedAtoms.length ? await store.queryExtensions({ ownerType: "atom", ownerIds: relatedAtoms.map((atom) => atom.atomId) }) : [];
  const objectExtensions = object ? await store.queryExtensions({ ownerType: "object", ownerId: object.objectId }) : [];
  const timeline = relatedAtoms.sort(sortByRecent);
  return {
    kind,
    generatedAt: Date.now(),
    items: [{
      object,
      projection,
      config: objectExtensions.find((extension) => extension.namespace === configNamespace)?.payload ?? {},
      timeline,
      transactions: timeline.filter((atom) => atom.atomType === "bill"),
      events: timeline.filter((atom) => atom.atomType === "event"),
      extensions: [...objectExtensions, ...atomExtensions]
    }],
    metrics: profileMetrics(object, timeline, atomExtensions),
    source: projection ? "projection" : "query"
  };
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

function walletKpis(extensions: ExtensionRecord[]): Record<string, number> {
  const amounts = extensions.map((extension) => Number(extension.payload.amount ?? 0));
  const income = amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0);
  const expense = amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0);
  return { income, expense, net: income + expense, count: amounts.length };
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
