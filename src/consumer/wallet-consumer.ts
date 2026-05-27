import type { IndexStore } from "../index/index-store";
import type { LifeOSDataset, ProjectionRecord } from "../types";
import {
  type WalletCollectionBill,
  type WalletCollectionTransaction,
  applyWalletCollectionBillMetrics,
  walletCollectionLedger,
  walletKpis,
  walletRepaymentBills,
  walletSummaryFromExtensions
} from "../apps/collections/finance/wallet/domain";
import { AtomQueryService, ObjectQueryService, linkedAtomsForObject } from "./query-services";
import { elapsedMs, perfNow } from "../utils/time";
import {
  type ObjectSelectorInput,
  cleanObjectProjectionDataset,
  liveObjectSummaryDataset,
  resolveObject,
  atomsForSelector,
  groupBy,
  sortByRecent,
  startOfDay,
  atomFacetSummary,
  buildObjectProfileDebugTrace
} from "./consumer-utils";
import { projectionRecordWithReadablePayload } from "../projection/projection-payload";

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
    const ledger = await walletCollectionLedger(this.store);
    const ledgerMs = elapsedMs(ledgerStartedAt);
    const items = applyWalletCollectionBillMetrics(dataset.items, ledger.futureBills);
    const totalBalance = items.reduce((sum, item) => sum + walletMetricNumber(item, ["currentBalance", "balance", "totalAmount"]), 0);
    const cashBalance = items.reduce((sum, item) => sum + walletMetricNumber(item, ["positiveBalance"], Math.max(0, walletMetricNumber(item, ["currentBalance", "balance", "totalAmount"]))), 0);
    const liabilities = items.reduce((sum, item) => sum + Math.abs(walletMetricNumber(item, ["debt", "liabilities"])), 0);
    const availableCredit = items.reduce((sum, item) => sum + walletMetricNumber(item, ["availableCredit"]), 0);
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
    const rawProjection = object ? (await this.store.queryProjections({ namespace: "walletSummary", ownerId: object.objectId }))[0] ?? null : null;
    const projection = rawProjection ? projectionRecordWithReadablePayload(rawProjection) : null;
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
      .sort(sortByRecent);
    const upcomingBills = repaymentBills
      .filter((bill) => Date.parse(String(bill.date)) >= startOfDay(new Date()).getTime())
      .sort((left, right) => Date.parse(String(left.date)) - Date.parse(String(right.date)));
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
        upcomingBills,
        recentBills,
        transactions: enrichedAtoms.filter((atom) => atom.atomType === "bill"),
        relatedEvents: enrichedAtoms.filter((atom) => atom.atomType === "event"),
        extensions: [...objectExtensions, ...atomExtensions]
      }],
      source: projection ? "projection" : "query",
      debugTrace: buildObjectProfileDebugTrace({
        kind: "wallet.profile",
        selector,
        object,
        projection,
        atoms,
        atomExtensions,
        objectExtensions,
        tags,
        links,
        configNamespace: "walletConfig",
        source: projection ? "projection" : "query"
      })
    };
  }
}

function walletMetricNumber(item: ProjectionRecord["payload"], keys: string[], fallback = 0): number {
  for (const key of keys) {
    const value = Number(item[key] ?? Number.NaN);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}
