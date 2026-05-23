import type { IndexStore } from "../index/index-store";
import type { AtomRecord, LifeOSDataset, ProjectionRecord } from "../types";
import { AtomQueryService, ObjectQueryService, linkedAtomsForObject } from "./query-services";
import {
  type ObjectSelectorInput,
  perfNow,
  elapsedMs,
  cleanObjectProjectionDataset,
  liveObjectSummaryDataset,
  resolveObject,
  atomsForSelector,
  groupBy,
  sortByRecent,
  startOfDay,
  atomFacetSummary,
  walletCollectionLedger,
  walletSummaryFromExtensions,
  walletRepaymentBills,
  walletKpis,
  applyWalletCollectionBillMetrics
} from "./consumer-utils";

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

export interface WalletCollectionDataset extends LifeOSDataset<ProjectionRecord["payload"]> {
  cashBalance: number;
  futureBills: WalletCollectionBill[];
  recentTransactions: WalletCollectionTransaction[];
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
    const ledger = await walletCollectionLedger(this.store) as any;
    const ledgerMs = elapsedMs(ledgerStartedAt);
    const items = applyWalletCollectionBillMetrics(dataset.items, ledger.futureBills);
    const totalBalance = items.reduce((sum: number, item: any) => sum + Number(item.currentBalance ?? item.balance ?? item.totalAmount ?? 0), 0);
    const cashBalance = items.reduce((sum: number, item: any) => sum + Number(item.positiveBalance ?? Math.max(0, Number(item.currentBalance ?? item.balance ?? item.totalAmount ?? 0))), 0);
    const liabilities = items.reduce((sum: number, item: any) => sum + Math.abs(Number(item.debt ?? item.liabilities ?? 0)), 0);
    const availableCredit = items.reduce((sum: number, item: any) => sum + Number(item.availableCredit ?? 0), 0);
    const futureBills = ledger.futureBills;
    const futureInflow = futureBills.filter((bill: any) => bill.value > 0).reduce((sum: number, bill: any) => sum + bill.value, 0);
    const futureOutflow = futureBills.filter((bill: any) => bill.value < 0).reduce((sum: number, bill: any) => sum + bill.value, 0);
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
