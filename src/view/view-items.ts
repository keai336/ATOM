import type { AtomRecord, DisplayPart } from "../types";

export interface ActivityViewItem extends AtomRecord {
  tags?: string[];
  links?: string[];
  date?: number;
  amount: number;
  time: number;
  emotion: number;
  [key: string]: unknown;
}

export interface GenericViewItem extends Record<string, unknown> {
  displayText: string;
  cleanText: string;
  tags: string[];
  links: string[];
  date?: string | number | Date;
}

interface ViewItemContext {
  hideSelfLinks?: Array<string | undefined>;
  objectType?: string;
  supertag?: string;
}

export function atomToViewItem<T extends AtomRecord & { tags?: string[]; links?: string[]; date?: number; [key: string]: unknown }>(
  atom: T,
  context: ViewItemContext = {}
): ActivityViewItem & Omit<T, keyof AtomRecord> {
  const displayParts = filterPartsForView(atom.displayParts ?? [], context);
  const displayText = displayPartsToText(displayParts) || atom.displayText;
  return {
    ...atom,
    displayParts,
    displayText,
    date: atom.date ?? atom.occurredAt,
    amount: Number(atom.amount ?? atom.value?.amount ?? 0),
    time: Number(atom.time ?? atom.value?.time ?? 0),
    emotion: Number(atom.emotion ?? atom.value?.emotion ?? 0),
    tags: normalizeStringList(atom.tags),
    links: normalizeStringList(atom.links)
  };
}

export function atomsToViewItems<T extends AtomRecord & { tags?: string[]; links?: string[]; date?: number; [key: string]: unknown }>(
  atoms: T[],
  context: ViewItemContext = {}
): ActivityViewItem[] {
  return atoms.map((atom) => atomToViewItem(atom, context));
}

export function filterPartsForView(
  parts: DisplayPart[],
  context: ViewItemContext = {}
): DisplayPart[] {
  const hidden = new Set(normalizeLinkTokens(context.hideSelfLinks));
  if (!hidden.size) return parts;
  const alwaysHideSelfLinks = isWalletContext(context, hidden);
  return parts.filter((part, index) => {
    if (part.type !== "link") return true;
    const candidates = normalizeLinkTokens([part.target, part.alias, part.text]);
    const isSelfLink = candidates.some((candidate) => hidden.has(candidate));
    if (!isSelfLink) return true;
    if (alwaysHideSelfLinks) return false;
    return hasFollowingBodyPart(parts, index, hidden);
  });
}

export function objectToViewItem(item: Record<string, unknown>): GenericViewItem {
  const status = String(item.status ?? "").trim();
  const objectType = objectTypeLabel(item.objectType);
  const sourcePath = String(item.sourcePath ?? "").trim();
  const identityTags = new Set(normalizeStringList([objectType, item.supertag, item.objectType]));
  const baseTags = [
    status,
    ...normalizeStringList(item.fieldFacets),
    ...normalizeStringList(item.pageFieldFacets)
  ];
  if (Array.isArray(item.tags)) {
    for (const tag of item.tags) {
      const normalized = normalizeStringList([tag])[0];
      if (!identityTags.has(normalized)) baseTags.push(String(tag));
    }
  }
  return {
    ...item,
    displayText: compactText([
      item.name,
      status,
      sourcePath,
      item.atomCount,
      item.totalAmount
    ]),
    cleanText: compactText([
      item.name,
      status,
      sourcePath,
      objectType,
      item.atomCount,
      item.eventCount,
      item.transactionCount,
      item.totalAmount
    ]),
    tags: normalizeStringList(baseTags),
    links: normalizeStringList([item.name, sourcePath])
  };
}

export function financeDailyToViewItem(item: Record<string, unknown>, formatAmount: (value: unknown) => string): GenericViewItem {
  const amount = Number(item.amount ?? 0);
  const day = String(item.day ?? "");
  return {
    ...item,
    date: day,
    displayText: compactText([day, formatAmount(amount)]),
    cleanText: compactText([day, formatAmount(amount)]),
    tags: amountTags(amount),
    links: normalizeStringList([day])
  };
}

export function financeCategoryToViewItem(item: Record<string, unknown>, formatAmount: (value: unknown) => string): GenericViewItem {
  const amount = Number(item.amount ?? 0);
  const category = String(item.category ?? "未分类");
  return {
    ...item,
    displayText: compactText([category, formatAmount(amount)]),
    cleanText: compactText([category, formatAmount(amount)]),
    tags: normalizeStringList([category, ...amountTags(amount)]),
    links: normalizeStringList([category])
  };
}

export function livingCostToViewItem(item: Record<string, unknown>): GenericViewItem {
  return {
    ...item,
    date: typeof item.occurredAt === "number" ? item.occurredAt : undefined,
    displayText: compactText([item.name, item.displayText, ...(Array.isArray(item.tags) ? item.tags : [])]),
    cleanText: compactText([item.name, item.displayText, item.sourcePath]),
    tags: normalizeStringList(item.tags),
    links: normalizeStringList([item.sourcePath])
  };
}

export function amountTags(amount: number): string[] {
  if (amount > 0) return ["收入"];
  if (amount < 0) return ["支出"];
  return ["零额"];
}

function normalizeStringList(values: unknown): string[] {
  const list = Array.isArray(values) ? values : values === undefined || values === null ? [] : [values];
  return [...new Set(list.map((value) => String(value).replace(/^#/, "").replace(/\.md$/i, "").trim()).filter(Boolean))];
}

function normalizeLinkTokens(values: unknown): string[] {
  const list = Array.isArray(values) ? values : values === undefined || values === null ? [] : [values];
  const tokens: string[] = [];
  for (const value of list) {
    const raw = String(value ?? "").replace(/^#/, "").replace(/\\/g, "/").replace(/\.md$/i, "").trim();
    if (!raw) continue;
    const base = raw.split("/").filter(Boolean).pop() ?? raw;
    tokens.push(raw.toLowerCase(), base.toLowerCase());
  }
  return [...new Set(tokens.filter(Boolean))];
}

function hasFollowingBodyPart(parts: DisplayPart[], linkIndex: number, hidden: Set<string>): boolean {
  for (let index = linkIndex + 1; index < parts.length; index += 1) {
    const part = parts[index];
    if (part.type === "text") {
      if (/[a-zA-Z0-9\u4e00-\u9fa5]/.test(part.text)) return true;
    } else {
      const candidates = normalizeLinkTokens([part.target, part.alias, part.text]);
      if (!candidates.some((candidate) => hidden.has(candidate))) return true;
    }
  }
  return false;
}

function isWalletContext(context: ViewItemContext, hidden: Set<string>): boolean {
  const contextHit = normalizeStringList([context.objectType, context.supertag]).some((token) => {
    const normalized = token.toLowerCase();
    return normalized === "wallet" || normalized.includes("钱包");
  });
  return contextHit || [...hidden].some((token) => token.includes("wallet") || token.includes("钱包"));
}

function displayPartsToText(parts: DisplayPart[]): string {
  return parts.map((part) => part.type === "link" ? part.text : part.text).join("").trim();
}

function compactText(values: unknown[]): string {
  return values
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

function objectTypeLabel(type: unknown): string {
  switch (type) {
    case "wallet":
      return "钱包";
    case "person":
      return "人物";
    case "project":
      return "项目";
    case "task":
      return "任务";
    default:
      return "对象";
  }
}
