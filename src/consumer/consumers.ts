import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, ProjectionRecord } from "../types";

export class WalletConsumer {
  constructor(private readonly store: IndexStore) {}

  async collection(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    const dataset = await projectionDataset(this.store, "walletSummary");
    const totalBalance = dataset.items.reduce((sum, item) => sum + Number(item.balance ?? item.totalAmount ?? 0), 0);
    return {
      ...dataset,
      metrics: { wallets: dataset.items.length, totalBalance }
    };
  }

  async profile(walletId: string): Promise<LifeOSDataset> {
    const object = (await this.store.queryObjects({ objectIds: [walletId] }))[0] ?? null;
    const projection = (await this.store.queryProjections({ namespace: "walletSummary", ownerId: walletId }))[0] ?? null;
    const links = object ? await this.store.queryLinks({ targetPath: object.sourcePath }) : [];
    const atoms = links.length ? await this.store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
    const extensions = atoms.length ? await this.store.queryExtensions({ ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    return {
      kind: "wallet.profile",
      generatedAt: Date.now(),
      items: [{ object, projection, atoms, extensions }],
      source: projection ? "projection" : "query"
    };
  }
}

export class PersonConsumer {
  constructor(private readonly store: IndexStore) {}
  collection() {
    return projectionDataset(this.store, "personSummary");
  }
  timeline(personId: string) {
    return profileTimeline(this.store, personId, "person.timeline");
  }
}

export class ProjectConsumer {
  constructor(private readonly store: IndexStore) {}
  collection() {
    return projectionDataset(this.store, "projectSummary");
  }
  profile(projectId: string) {
    return profileTimeline(this.store, projectId, "project.profile");
  }
}

export class TaskConsumer {
  constructor(private readonly store: IndexStore) {}
  compass() {
    return projectionDataset(this.store, "taskSummary");
  }
}

export class FinanceConsumer {
  constructor(private readonly store: IndexStore) {}
  dailySummary() {
    return projectionDataset(this.store, "financeDailySummary");
  }
}

export class LivingCostConsumer {
  constructor(private readonly store: IndexStore) {}
  summary() {
    return projectionDataset(this.store, "livingCostSummary");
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

async function profileTimeline(store: IndexStore, objectId: string, kind: string): Promise<LifeOSDataset> {
  const object = (await store.queryObjects({ objectIds: [objectId] }))[0] ?? null;
  const links = object ? await store.queryLinks({ targetPath: object.sourcePath }) : [];
  const atoms = links.length ? await store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
  return {
    kind,
    generatedAt: Date.now(),
    items: atoms.sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)),
    source: "query"
  };
}
