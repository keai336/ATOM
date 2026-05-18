import { LifeOSConsumers } from "../consumer/consumers";
import type { IndexStore } from "../index/index-store";
import type { AtomRecord, ExtensionRecord, ObjectRecord, ProjectionRecord } from "../types";
import { ChartAdapter } from "../view/chart-adapter";
import { LifeOSUICore } from "../view/uicore";
import { formatSignedNumber, ViewKit } from "../view/view-kit";
import { readQueryField, type QueryRecord } from "../query/query-executor";

export interface ScriptQueryFilter {
  where?: Record<string, ScriptWhereValue>;
  sort?: { field: string; order?: "asc" | "desc"; direction?: "asc" | "desc" };
  limit?: number;
}

export type ScriptWhereValue =
  | string
  | number
  | boolean
  | null
  | {
    eq?: unknown;
    ne?: unknown;
    gt?: unknown;
    gte?: unknown;
    lt?: unknown;
    lte?: unknown;
    contains?: unknown;
    startsWith?: unknown;
  };

export interface ScriptContext {
  query: {
    atoms(spec?: ScriptQueryFilter): Promise<AtomRecord[]>;
    objects(spec?: ScriptQueryFilter): Promise<ObjectRecord[]>;
    extensions(spec?: ScriptQueryFilter): Promise<ExtensionRecord[]>;
    projections(spec?: ScriptQueryFilter): Promise<ProjectionRecord[]>;
  };
  consumers: LifeOSConsumers;
  ui: typeof LifeOSUICore;
  viewKit: typeof ViewKit;
  chart: typeof ChartAdapter;
  container: HTMLElement;
  formatMoney: (n: number) => string;
  formatDate: (d: Date | string | number) => string;
  formatSignedNumber: (n: number) => string;
  openSource: (path: string, line?: number) => void;
}

export interface CreateScriptContextOptions {
  app: { workspace: { openLinkText(path: string, sourcePath: string, newLeaf: boolean, openState?: { eState?: { line?: number } } | undefined): Promise<unknown> } };
  store: IndexStore;
  consumers: LifeOSConsumers;
  container: HTMLElement;
}

export function createScriptContext(options: CreateScriptContextOptions): ScriptContext {
  return {
    query: createScriptQuery(options.store),
    consumers: options.consumers,
    ui: LifeOSUICore,
    viewKit: ViewKit,
    chart: ChartAdapter,
    container: options.container,
    formatMoney: formatScriptMoney,
    formatDate: formatScriptDate,
    formatSignedNumber: (value: number) => formatSignedNumber(value),
    openSource: (path: string, line?: number) => openSource(options.app, path, line)
  };
}

export function createScriptQuery(store: IndexStore): ScriptContext["query"] {
  return {
    atoms: async (spec) => applyScriptFilter(await store.queryAtoms({}), spec) as AtomRecord[],
    objects: async (spec) => applyScriptFilter(await store.queryObjects({}), spec) as ObjectRecord[],
    extensions: async (spec) => applyScriptFilter(await store.queryExtensions({}), spec) as ExtensionRecord[],
    projections: async (spec) => applyScriptFilter(await store.queryProjections({}), spec) as ProjectionRecord[]
  };
}

export function applyScriptFilter<T extends QueryRecord>(items: T[], spec: ScriptQueryFilter = {}): T[] {
  const filtered = items.filter((item) => matchesWhere(item, spec.where ?? {}));
  const sorted = spec.sort?.field
    ? [...filtered].sort((left, right) => compareForSort(readQueryField(left, spec.sort!.field), readQueryField(right, spec.sort!.field), spec.sort!.order ?? spec.sort!.direction ?? "asc"))
    : filtered;
  const limit = spec.limit && spec.limit > 0 ? Math.floor(spec.limit) : undefined;
  return limit ? sorted.slice(0, limit) : sorted;
}

function matchesWhere(item: QueryRecord, where: Record<string, ScriptWhereValue>): boolean {
  return Object.entries(where).every(([field, expected]) => compareWhereValue(readQueryField(item, field), expected));
}

function compareWhereValue(actual: unknown, expected: ScriptWhereValue): boolean {
  if (!isOperatorObject(expected)) return normalizeComparable(actual) === normalizeComparable(expected);
  return Object.entries(expected).every(([operator, value]) => {
    switch (operator) {
      case "eq":
        return normalizeComparable(actual) === normalizeComparable(value);
      case "ne":
        return normalizeComparable(actual) !== normalizeComparable(value);
      case "gt":
        return numeric(actual) > numeric(value);
      case "gte":
        return numeric(actual) >= numeric(value);
      case "lt":
        return numeric(actual) < numeric(value);
      case "lte":
        return numeric(actual) <= numeric(value);
      case "contains":
        return String(actual ?? "").toLowerCase().includes(String(value ?? "").toLowerCase());
      case "startsWith":
        return String(actual ?? "").toLowerCase().startsWith(String(value ?? "").toLowerCase());
      default:
        return false;
    }
  });
}

function compareForSort(left: unknown, right: unknown, direction: "asc" | "desc"): number {
  const leftNumber = numeric(left);
  const rightNumber = numeric(right);
  const result = Number.isFinite(leftNumber) && Number.isFinite(rightNumber)
    ? leftNumber - rightNumber
    : String(left ?? "").localeCompare(String(right ?? ""), "zh-CN");
  return direction === "asc" ? result : -result;
}

function isOperatorObject(value: ScriptWhereValue): value is Exclude<ScriptWhereValue, string | number | boolean | null> {
  return !!value && typeof value === "object" && ["eq", "ne", "gt", "gte", "lt", "lte", "contains", "startsWith"].some((key) => key in value);
}

function numeric(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return Number.NaN;
}

function normalizeComparable(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).toLowerCase();
}

function formatScriptMoney(value: number): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "";
  const formatted = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(amount));
  return `${amount < 0 ? "-" : ""}¥${formatted}`;
}

function formatScriptDate(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function openSource(app: CreateScriptContextOptions["app"], path: string, line?: number): void {
  void app.workspace.openLinkText(path, path, false).then(() => {
    const workspace = app.workspace as unknown as { activeEditor?: { editor?: { setCursor?: (position: { line: number; ch: number }) => void } } };
    const view = workspace.activeEditor;
    if (line && view?.editor?.setCursor) view.editor.setCursor({ line: Math.max(0, line - 1), ch: 0 });
  });
}
