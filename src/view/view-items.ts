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

export function atomToViewItem<T extends AtomRecord & { tags?: string[]; links?: string[]; date?: number; [key: string]: unknown }>(
  atom: T,
  context: { hideSelfLinks?: Array<string | undefined> } = {}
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
  context: { hideSelfLinks?: Array<string | undefined> } = {}
): ActivityViewItem[] {
  return atoms.map((atom) => atomToViewItem(atom, context));
}

export function filterPartsForView(
  parts: DisplayPart[],
  context: { hideSelfLinks?: Array<string | undefined> } = {}
): DisplayPart[] {
  const hidden = new Set(normalizeStringList(context.hideSelfLinks));
  if (!hidden.size) return parts;
  return parts.filter((part) => {
    if (part.type !== "link") return true;
    const candidates = normalizeStringList([part.target, part.alias, part.text]);
    return !candidates.some((candidate) => hidden.has(candidate));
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
