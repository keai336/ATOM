export type FilterMatchMode = "and" | "or";
export type SortDirection = "asc" | "desc";

export interface FilterSort {
  key: string;
  direction: SortDirection;
  numeric?: boolean;
  absolute?: boolean;
}

export interface FilterBarState {
  search?: string;
  tags?: string[];
  links?: string[];
  matchMode?: FilterMatchMode;
  startDate?: string;
  endDate?: string;
  sort?: FilterSort;
}

export interface FilterableItem {
  searchText?: string;
  text?: string;
  cleanText?: string;
  displayText?: string;
  tags?: string[];
  links?: string[];
  date?: string | number | Date;
  occurredAt?: number;
  [key: string]: unknown;
}

export interface FilterStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function applyFilterBar<T extends FilterableItem>(items: T[], state: FilterBarState = {}): T[] {
  const matchMode = state.matchMode ?? "and";
  const predicates: Array<(item: T) => boolean> = [];
  const search = searchPredicate<T>(state.search);
  const tagFilter = chipsPredicate<T>("tags", state.tags, matchMode);
  const linkFilter = chipsPredicate<T>("links", state.links, matchMode);
  const dateFilter = datePredicate<T>(state.startDate, state.endDate);
  if (search) predicates.push(search);
  if (tagFilter) predicates.push(tagFilter);
  if (linkFilter) predicates.push(linkFilter);
  if (dateFilter) predicates.push(dateFilter);
  const filtered = predicates.length ? items.filter((item) => predicates.every((predicate) => predicate(item))) : [...items];
  const sort = state.sort;
  if (!sort) return filtered;
  return filtered.sort((left, right) => compareValues(readSortValue(left, sort), readSortValue(right, sort), sort.direction));
}

export function saveFilterState(storage: FilterStorage | undefined, key: string, state: FilterBarState): void {
  storage?.setItem(key, JSON.stringify(state));
}

export function loadFilterState(storage: FilterStorage | undefined, key: string): FilterBarState {
  if (!storage) return {};
  const raw = storage.getItem(key);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as FilterBarState;
  } catch {
    return {};
  }
}

export function clearFilterState(storage: FilterStorage | undefined, key: string): void {
  storage?.removeItem(key);
}

function searchPredicate<T extends FilterableItem>(search?: string): ((item: T) => boolean) | null {
  const needle = search?.trim().toLowerCase();
  if (!needle) return null;
  return (item) => filterSearchText(item).includes(needle);
}

const searchTextCache = new WeakMap<object, string>();

function filterSearchText(item: FilterableItem): string {
  if (typeof item.searchText === "string") return item.searchText.toLowerCase();
  const cached = searchTextCache.get(item);
  if (cached !== undefined) return cached;
  const parts: string[] = [];
  for (const value of [
    item.text,
    item.cleanText,
    item.displayText,
    item.name,
    item.title,
    item.description,
    item.wallet,
    item.sourcePath,
    item.tags,
    item.links
  ]) appendSearchValue(parts, value);
  for (const [key, value] of Object.entries(item)) {
    if (["displayParts", "payload", "object", "projection", "extensions"].includes(key)) continue;
    appendSearchValue(parts, value);
  }
  const text = parts.join(" ").toLowerCase();
  searchTextCache.set(item, text);
  return text;
}

function appendSearchValue(parts: string[], value: unknown): void {
  if (value === null || value === undefined) return;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    parts.push(String(value));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) appendSearchValue(parts, item);
  }
}

function chipsPredicate<T extends FilterableItem>(
  field: "tags" | "links",
  chips: string[] | undefined,
  matchMode: FilterMatchMode
): ((item: T) => boolean) | null {
  const normalized = normalizeList(chips);
  if (!normalized.length) return null;
  return (item) => {
    const values = new Set(normalizeList(item[field]));
    const checks = normalized.map((chip) => values.has(chip));
    return matchMode === "or" ? checks.some(Boolean) : checks.every(Boolean);
  };
}

function datePredicate<T extends FilterableItem>(startDate?: string, endDate?: string): ((item: T) => boolean) | null {
  const start = startDate ? startOfDay(startDate) : null;
  const end = endDate ? endOfDay(endDate) : null;
  if (start === null && end === null) return null;
  return (item) => {
    const value = itemDate(item);
    if (value === null) return false;
    return (start === null || value >= start) && (end === null || value <= end);
  };
}

function readSortValue(item: FilterableItem, sort: FilterSort): string | number {
  const raw = item[sort.key];
  if (sort.numeric) {
    const value = Number(raw ?? 0);
    return sort.absolute ? Math.abs(value) : value;
  }
  return String(raw ?? "");
}

function compareValues(left: string | number, right: string | number, direction: SortDirection): number {
  const multiplier = direction === "asc" ? 1 : -1;
  if (typeof left === "number" && typeof right === "number") return (left - right) * multiplier;
  return String(left).localeCompare(String(right), "zh-CN") * multiplier;
}

function normalizeList(values: string[] | undefined): string[] {
  return [...new Set((values ?? []).map((value) => String(value).replace(/^#/, "").replace(/\.md$/i, "").trim()).filter(Boolean))];
}

function itemDate(item: FilterableItem): number | null {
  if (typeof item.occurredAt === "number") return item.occurredAt;
  if (item.date instanceof Date) return item.date.getTime();
  if (typeof item.date === "number") return item.date;
  if (typeof item.date === "string") {
    const parsed = Date.parse(item.date);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function startOfDay(value: string): number {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function endOfDay(value: string): number {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}
