import type { IndexStore } from "../index/index-store";
import type { AtomLinkRecord, AtomRecord, ExtensionRecord, LifeOSDataset, ObjectRecord, ProjectionRecord } from "../types";
import {
  projectionDataset,
  groupBy,
  basenameWithoutMd,
  inDateWindow,
  financeCategory,
  financeTrendItems,
  normalizeDateString,
  dateFromTimestamp
} from "./consumer-utils";
import { linkedAtomsForObject, linkMatchesTargetSet, objectTargetValues, targetCandidates } from "./query-services";

export interface FinanceRow {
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

export interface FinanceAnalysisWindow {
  overview: LifeOSDataset;
  daily: LifeOSDataset;
  category: LifeOSDataset;
  account: LifeOSDataset;
  trend: LifeOSDataset;
  transactions: LifeOSDataset<FinanceRow>;
}

export class FinanceConsumer {
  constructor(private readonly store: IndexStore) {}

  dailySummary(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
    return projectionDataset(this.store, "financeDailySummary");
  }

  categoryBreakdown(): Promise<LifeOSDataset<ProjectionRecord["payload"]>> {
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
    const wallets = await this.store.queryObjects({ objectType: "wallet" });
    if (!wallets.length) return [];

    const validAtomIds = new Set<string>();
    for (const wallet of wallets) {
      const atoms = await linkedAtomsForObject(this.store, wallet);
      for (const atom of atoms) validAtomIds.add(atom.atomId);
    }
    if (!validAtomIds.size) return [];

    const walletExtensions = await this.store.queryExtensions({
      namespace: "wallet",
      ownerIds: [...validAtomIds]
    });
    if (!walletExtensions.length) return [];

    const tags = await this.store.queryTags({ atomIds: walletExtensions.map((extension) => extension.ownerId) });
    const transferAtomIds = new Set(tags.filter((tag) => tag.tag === "转账").map((tag) => tag.atomId));
    return walletExtensions.filter((extension) => !transferAtomIds.has(extension.ownerId));
  }

  private async financeRows(): Promise<FinanceRow[]> {
    const wallets = await this.store.queryObjects({ objectType: "wallet" });
    if (!wallets.length) return [];
    const walletTargets = wallets.map((wallet) => ({
      object: wallet,
      targets: targetCandidates(objectTargetValues(wallet))
    }));

    const validAtomIds = new Set<string>();
    for (const wallet of wallets) {
      const atoms = await linkedAtomsForObject(this.store, wallet);
      for (const atom of atoms) validAtomIds.add(atom.atomId);
    }
    if (!validAtomIds.size) return [];

    const ownerIds = [...validAtomIds];
    const walletExtensions = await this.store.queryExtensions({ namespace: "wallet", ownerIds });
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
        const walletMatch = resolveFinanceWalletMatch(linksByAtom.get(extension.ownerId) ?? [], walletTargets);
        const walletPath = walletMatch?.object.sourcePath ?? String(extension.payload.walletTarget ?? "");
        const amount = Number(extension.payload.amount ?? 0);
        return {
          atomId: extension.ownerId,
          amount,
          absAmount: Math.abs(amount),
          day: normalizeDateString(String(dateFromTimestamp(atom?.occurredAt) ?? extension.payload.billingDate ?? extension.payload.billDate ?? "")) || "undated",
          category: financeCategory(atomTags),
          method: walletMatch?.object.name || basenameWithoutMd(walletPath) || "未归属账户",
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

function resolveFinanceWalletMatch(
  links: AtomLinkRecord[],
  wallets: Array<{ object: ObjectRecord; targets: Set<string> }>
): { object: ObjectRecord; link: AtomLinkRecord } | null {
  const candidates = links.filter((link) => link.role !== "source");
  const ordered = [
    ...candidates.filter((link) => link.role === "wallet"),
    ...candidates.filter((link) => link.role !== "wallet")
  ];
  for (const link of ordered) {
    const wallet = wallets.find((item) => linkMatchesTargetSet(link, item.targets));
    if (wallet) return { object: wallet.object, link };
  }
  return null;
}
