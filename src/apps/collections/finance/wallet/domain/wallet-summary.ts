import type { AtomRecord, ExtensionRecord, ProjectionRecord } from "../../../../../types";
import { startOfDay } from "./wallet-dates";
import type { WalletCollectionBill, WalletSummary, WalletTagRecord } from "./wallet-types";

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

export function isWalletLiabilityMovement(_payload: Record<string, unknown>, _atom: AtomRecord | undefined, tagNames: Iterable<string>): boolean {
  const tags = new Set([...tagNames].map((tag) => String(tag).trim()));
  return tags.has("贷款") || tags.has("loan");
}

export function walletSummaryFromExtensions(
  extensions: ExtensionRecord[],
  config: Record<string, unknown>,
  timestamp: number,
  futureBills: Array<{ date: string; value: number }>,
  atoms: Map<string, AtomRecord>,
  tags: Map<string, WalletTagRecord[]>
): WalletSummary {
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

function basenameWithoutMd(value: string): string {
  const normalized = value.replace(/\\/g, "/").replace(/\.md$/i, "");
  return normalized.split("/").filter(Boolean).pop() ?? normalized;
}
