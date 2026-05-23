import type { AtomRecord, ExtensionRecord } from "../../../../../types";
import { dateFromTimestamp, formatDateKey, normalizeDateString, parseDate } from "./wallet-dates";
import { isWalletLiabilityMovement } from "./wallet-summary";
import type { WalletRepaymentBill, WalletTagRecord } from "./wallet-types";

export function walletRepaymentBills(
  extensions: ExtensionRecord[],
  atoms: Map<string, AtomRecord>,
  tags: Map<string, WalletTagRecord[]>,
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

export function defaultRepaymentDate(sourceDateText: string, config: Record<string, unknown>): string | null {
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

export function repaymentTermsFromConfig(config: Record<string, unknown>): [number, number, number] {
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
