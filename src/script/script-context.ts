import { LifeOSConsumers } from "../consumer/consumers";
import { semanticCompare, semanticDateDayKey, semanticSortCompare } from "../core/semantic-operators";
import type { IndexStore } from "../index/index-store";
import type { AtomQuery, AtomRecord, ExtensionQuery, ExtensionRecord, ObjectQuery, ObjectRecord, ProjectionQuery, ProjectionRecord } from "../types";
import { ChartAdapter } from "../view/chart-adapter";
import {
  LifeOSUICore,
  type CalendarHeatmapDay,
  type DoughnutChartDatum,
  type LineChartPoint,
  type LineChartSeries,
  type ListItemView,
  type TimelineItemView
} from "../view/uicore";
import { formatSignedNumber } from "../view/view-kit";
import { readQueryField, type QueryRecord } from "../query/query-executor";
import { executePrism } from "../prism/prism-executor";
import type { PrismExecutionResultV1, PrismSpecV1 } from "../prism/prism-spec";
import { renderPrismResult } from "../view/views/prism";
import { executeGraphQuery, type GraphQueryResultV1, type GraphQuerySpecV1 } from "../graph/graph-query";
import type { ContractOwnedRelation } from "../contracts/application-contracts";
import {
  projectionRecordWithOwnedPayloadForNamespace,
  projectionRecordWithReadablePayload,
  type ProjectionPayloadFieldResolver
} from "../projection/projection-payload";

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
    isEmpty?: unknown;
    isNotEmpty?: unknown;
  };

export interface ScriptContext {
  query: {
    atoms(spec?: ScriptQueryFilter): Promise<AtomRecord[]>;
    objects(spec?: ScriptQueryFilter): Promise<ObjectRecord[]>;
    extensions(spec?: ScriptQueryFilter): Promise<ExtensionRecord[]>;
    projections(spec?: ScriptQueryFilter): Promise<ProjectionRecord[]>;
    projectionsOwned(spec?: ScriptQueryFilter): Promise<ProjectionRecord[]>;
    graph(spec: GraphQuerySpecV1): Promise<GraphQueryResultV1>;
  };
  prism: ScriptPrismFacade;
  views: ScriptViewFacade;
  consumers: LifeOSConsumers;
  ui: typeof LifeOSUICore;
  chart: typeof ChartAdapter;
  container: HTMLElement;
  formatMoney: (n: number) => string;
  formatDate: (d: Date | string | number) => string;
  formatSignedNumber: (n: number) => string;
  openSource: (path: string, line?: number) => void;
}

export interface ScriptPrismFacade {
  execute(spec: PrismSpecV1): Promise<PrismExecutionResultV1>;
  render(spec: PrismSpecV1): Promise<PrismExecutionResultV1>;
}

export interface ScriptViewFacade {
  list<T extends Record<string, unknown>>(items: T[], spec?: ScriptListViewSpec<T>): void;
  timeline<T extends Record<string, unknown>>(items: T[], spec?: ScriptTimelineViewSpec<T>): void;
  heatmap(days: ScriptHeatmapDay[], spec?: ScriptHeatmapViewSpec): void;
  chart: ScriptChartFacade;
}

export interface ScriptListViewSpec<T extends Record<string, unknown>> {
  title?: string;
  detail?: string;
  pageSize?: number;
  className?: string;
  item?: (item: T, index: number) => ListItemView;
}

export interface ScriptTimelineViewSpec<T extends Record<string, unknown>> {
  title?: string;
  detail?: string;
  pageSize?: number;
  className?: string;
  item?: (item: T) => TimelineItemView;
}

export interface ScriptHeatmapDay {
  day: string;
  count?: number;
  net?: number;
  totalTime?: number;
  items?: CalendarHeatmapDay["items"];
}

export interface ScriptHeatmapViewSpec {
  title?: string;
  detail?: string;
  className?: string;
  initialScope?: "month" | "week" | "year";
  initialGrain?: "day" | "week" | "month";
  initialMode?: "all" | "net" | "time";
}

export interface ScriptChartFacade {
  line(points: LineChartPoint[], spec: ScriptLineChartSpec): void;
  doughnut(rows: DoughnutChartDatum[], spec: ScriptDoughnutChartSpec): void;
}

export interface ScriptLineChartSpec {
  title: string;
  detail?: string;
  className?: string;
  height?: number;
  series: LineChartSeries[];
  valueLabel?: (value: number) => string;
  legend?: boolean;
  scale?: "diverging" | "positive";
}

export interface ScriptDoughnutChartSpec {
  title: string;
  detail?: string;
  className?: string;
  height?: number;
  valueLabel?: (value: number) => string;
  legend?: boolean;
}

export interface CreateScriptContextOptions {
  app: {
    workspace: {
      openLinkText(path: string, sourcePath: string, newLeaf: boolean, openState?: { eState?: { line?: number } } | undefined): Promise<unknown>;
      getActiveFile?(): { path: string } | null;
    };
  };
  store: IndexStore;
  consumers: LifeOSConsumers;
  container: HTMLElement;
  applicationContracts?: { relations(): ContractOwnedRelation[] };
  graphRelations?: ContractOwnedRelation[];
  projectionFields?: ProjectionPayloadFieldResolver;
}

export function createScriptContext(options: CreateScriptContextOptions): ScriptContext {
  return {
    query: createScriptQuery(options.store, {
      relations: options.graphRelations ?? options.applicationContracts?.relations(),
      projectionFields: options.projectionFields
    }),
    prism: createScriptPrism(options),
    views: createScriptViews(options),
    consumers: options.consumers,
    ui: LifeOSUICore,
    chart: ChartAdapter,
    container: options.container,
    formatMoney: formatScriptMoney,
    formatDate: formatScriptDate,
    formatSignedNumber: (value: number) => formatSignedNumber(value),
    openSource: (path: string, line?: number) => openSource(options.app, path, line)
  };
}

export function createScriptPrism(options: CreateScriptContextOptions): ScriptPrismFacade {
  const execute = (spec: PrismSpecV1) => executePrism(options.store, spec, {
    currentPath: options.app.workspace.getActiveFile?.()?.path
  });
  return {
    execute,
    render: async (spec) => {
      const result = await execute(spec);
      renderPrismResult(options.container, options.app as never, result);
      return result;
    }
  };
}

export function createScriptViews(options: CreateScriptContextOptions): ScriptViewFacade {
  return {
    list: (items, spec = {}) => {
      LifeOSUICore.renderListView(options.container, {
        app: options.app as never,
        title: spec.title ?? "脚本列表",
        items,
        detail: spec.detail,
        pageSize: spec.pageSize,
        className: spec.className,
        listClass: "atom-uicore-list atom-script-list",
        emptyTitle: "暂无脚本数据",
        emptyDetail: "当前脚本没有返回可展示的记录。",
        item: spec.item ?? defaultScriptListItem
      });
    },
    timeline: (items, spec = {}) => {
      LifeOSUICore.renderTimeline(options.container, {
        app: options.app as never,
        title: spec.title ?? "脚本时间线",
        items,
        detail: spec.detail,
        pageSize: spec.pageSize,
        className: spec.className,
        listClass: "atom-timeline atom-script-timeline",
        emptyTitle: "暂无脚本时间线",
        emptyDetail: "当前脚本没有返回可展示的时间线记录。",
        item: (item) => spec.item?.(item) ?? defaultScriptTimelineItem(item)
      });
    },
    heatmap: (days, spec = {}) => {
      LifeOSUICore.renderCalendarHeatmap(options.container, {
        app: options.app as never,
        title: spec.title ?? "脚本热力图",
        days: days.map(normalizeScriptHeatmapDay).filter((day) => Boolean(day.day)),
        detail: spec.detail,
        className: spec.className,
        initialScope: spec.initialScope,
        initialGrain: spec.initialGrain,
        initialMode: spec.initialMode,
        emptyTitle: "暂无脚本热力数据",
        emptyDetail: "当前脚本没有返回可展示的按日数据。"
      });
    },
    chart: {
      line: (points, spec) => {
        LifeOSUICore.renderLineChart(options.container, {
          title: spec.title,
          detail: spec.detail,
          className: spec.className,
          height: spec.height,
          points,
          series: spec.series,
          valueLabel: spec.valueLabel ?? ((value) => formatSignedNumber(value)),
          legend: spec.legend,
          scale: spec.scale,
          emptyTitle: "暂无脚本趋势数据",
          emptyDetail: "当前脚本没有返回可绘制的趋势记录。"
        });
      },
      doughnut: (rows, spec) => {
        LifeOSUICore.renderDoughnutChart(options.container, {
          title: spec.title,
          detail: spec.detail,
          className: spec.className,
          height: spec.height,
          rows,
          valueLabel: spec.valueLabel ?? ((value) => formatSignedNumber(value)),
          legend: spec.legend,
          emptyTitle: "暂无脚本占比数据",
          emptyDetail: "当前脚本没有返回可切分的记录。"
        });
      }
    }
  };
}

export function createScriptQuery(
  store: IndexStore,
  options: { relations?: ContractOwnedRelation[]; projectionFields?: ProjectionPayloadFieldResolver } = {}
): ScriptContext["query"] {
  return {
    atoms: async (spec) => applyScriptFilter(await store.queryAtoms(buildScriptPushdownQuery(spec, "atoms")), spec) as AtomRecord[],
    objects: async (spec) => applyScriptFilter(await store.queryObjects(buildScriptPushdownQuery(spec, "objects")), spec) as ObjectRecord[],
    extensions: async (spec) => applyScriptFilter(await store.queryExtensions(buildScriptPushdownQuery(spec, "extensions")), spec) as ExtensionRecord[],
    projections: async (spec) => applyScriptFilter((await store.queryProjections(buildScriptPushdownQuery(spec, "projections"))).map(projectionRecordWithReadablePayload), spec) as ProjectionRecord[],
    projectionsOwned: async (spec) => applyScriptFilter((await store.queryProjections(buildScriptPushdownQuery(spec, "projections")))
      .map((projection) => projectionRecordWithOwnedPayloadForNamespace(projection, options.projectionFields ?? (() => []))), spec) as ProjectionRecord[],
    graph: async (spec) => executeGraphQuery(store, spec, { relations: options.relations })
  };
}

function getEqValue(val: ScriptWhereValue): unknown {
  if (val === null || typeof val !== "object") {
    return val;
  }
  if ("eq" in val) {
    return val.eq;
  }
  return undefined;
}

type ScriptQuerySource = "atoms" | "objects" | "extensions" | "projections";
type ScriptPushdownQuery = AtomQuery | ObjectQuery | ExtensionQuery | ProjectionQuery;

export function buildScriptPushdownQuery(spec?: ScriptQueryFilter, source?: "atoms"): AtomQuery;
export function buildScriptPushdownQuery(spec?: ScriptQueryFilter, source?: "objects"): ObjectQuery;
export function buildScriptPushdownQuery(spec?: ScriptQueryFilter, source?: "extensions"): ExtensionQuery;
export function buildScriptPushdownQuery(spec?: ScriptQueryFilter, source?: "projections"): ProjectionQuery;
export function buildScriptPushdownQuery(spec?: ScriptQueryFilter, source?: ScriptQuerySource): ScriptPushdownQuery;
export function buildScriptPushdownQuery(spec?: ScriptQueryFilter, source?: ScriptQuerySource): ScriptPushdownQuery {
  if (!spec || !spec.where) return {};
  const where = spec.where;
  const query: ScriptPushdownQuery = {};

  if (source === "atoms") {
    const atomQuery = query as AtomQuery;
    if ("atomType" in where) {
      const val = getEqValue(where.atomType);
      if (typeof val === "string") atomQuery.atomType = val;
    }
    if ("sourcePath" in where) {
      const val = getEqValue(where.sourcePath);
      if (typeof val === "string") atomQuery.sourcePath = val;
    }
    if ("atomId" in where) {
      const val = getEqValue(where.atomId);
      if (typeof val === "string") atomQuery.atomIds = [val];
    }
    if ("occurredAt" in where) {
      const val = where.occurredAt;
      if (val && typeof val === "object") {
        if ("eq" in val) {
          assignOccurredAtDayPushdown(atomQuery, val.eq);
        } else if ("gte" in val && typeof val.gte === "number") {
          atomQuery.occurredAfter = val.gte;
        } else if ("gt" in val && typeof val.gt === "number") {
          atomQuery.occurredAfter = val.gt;
        }
        if ("lte" in val && typeof val.lte === "number") {
          atomQuery.occurredBefore = val.lte;
        } else if ("lt" in val && typeof val.lt === "number") {
          atomQuery.occurredBefore = val.lt;
        }
      } else {
        assignOccurredAtDayPushdown(atomQuery, val);
      }
    }
  } else if (source === "objects") {
    const objectQuery = query as ObjectQuery;
    if ("objectType" in where) {
      const val = getEqValue(where.objectType);
      if (typeof val === "string") objectQuery.objectType = val;
    }
    if ("supertag" in where) {
      const val = getEqValue(where.supertag);
      if (typeof val === "string") objectQuery.supertag = val;
    }
    if ("sourcePath" in where) {
      const val = getEqValue(where.sourcePath);
      if (typeof val === "string") objectQuery.sourcePath = val;
    }
    if ("objectId" in where) {
      const val = getEqValue(where.objectId);
      if (typeof val === "string") objectQuery.objectIds = [val];
    }
  } else if (source === "extensions") {
    const extensionQuery = query as ExtensionQuery;
    if ("ownerType" in where) {
      const val = getEqValue(where.ownerType);
      if (val === "atom" || val === "object") extensionQuery.ownerType = val;
    }
    if ("ownerId" in where) {
      const val = getEqValue(where.ownerId);
      if (typeof val === "string") extensionQuery.ownerId = val;
    }
    if ("sourcePath" in where) {
      const val = getEqValue(where.sourcePath);
      if (typeof val === "string") extensionQuery.sourcePath = val;
    }
    if ("namespace" in where) {
      const val = getEqValue(where.namespace);
      if (typeof val === "string") extensionQuery.namespace = val;
    }
    if ("version" in where) {
      const val = getEqValue(where.version);
      if (typeof val === "string" || typeof val === "number") extensionQuery.version = String(val);
    }
  } else if (source === "projections") {
    const projectionQuery = query as ProjectionQuery;
    if ("namespace" in where) {
      const val = getEqValue(where.namespace);
      if (typeof val === "string") projectionQuery.namespace = val;
    }
    if ("key" in where) {
      const val = getEqValue(where.key);
      if (typeof val === "string") projectionQuery.key = val;
    }
    if ("ownerId" in where) {
      const val = getEqValue(where.ownerId);
      if (typeof val === "string") projectionQuery.ownerId = val;
    }
    if ("dirty" in where) {
      const val = getEqValue(where.dirty);
      if (typeof val === "boolean") projectionQuery.dirty = val;
    }
  }

  return query;
}

function assignOccurredAtDayPushdown(query: AtomQuery, value: unknown): void {
  const range = occurredAtDayRange(value);
  if (!range) return;
  query.occurredAfter = range.start;
  query.occurredBefore = range.end;
}

function occurredAtDayRange(value: unknown): { start: number; end: number } | null {
  const day = semanticDateDayKey(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const start = Date.parse(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(start)) return null;
  return { start, end: start + 86_400_000 - 1 };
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
  return Object.entries(where).every(([field, expected]) => compareWhereValue(readQueryField(item, field), expected, field));
}

function compareWhereValue(actual: unknown, expected: ScriptWhereValue, field: string): boolean {
  if (!isOperatorObject(expected)) return semanticCompare(actual, "=", expected, { field });
  return Object.entries(expected).every(([operator, value]) => {
    switch (operator) {
      case "eq":
        return semanticCompare(actual, "=", value, { field });
      case "ne":
        return semanticCompare(actual, "!=", value, { field });
      case "gt":
        return semanticCompare(actual, ">", value, { field });
      case "gte":
        return semanticCompare(actual, ">=", value, { field });
      case "lt":
        return semanticCompare(actual, "<", value, { field });
      case "lte":
        return semanticCompare(actual, "<=", value, { field });
      case "contains":
        return semanticCompare(actual, "contains", value, { field });
      case "startsWith":
        return semanticCompare(actual, "startsWith", value, { field });
      case "isEmpty":
        return semanticCompare(actual, "isEmpty", null, { field }) === Boolean(value);
      case "isNotEmpty":
        return semanticCompare(actual, "isNotEmpty", null, { field }) === Boolean(value);
      default:
        return false;
    }
  });
}

function compareForSort(left: unknown, right: unknown, direction: "asc" | "desc"): number {
  return semanticSortCompare(left, right, direction);
}

function isOperatorObject(value: ScriptWhereValue): value is Exclude<ScriptWhereValue, string | number | boolean | null> {
  return !!value && typeof value === "object" && ["eq", "ne", "gt", "gte", "lt", "lte", "contains", "startsWith", "isEmpty", "isNotEmpty"].some((key) => key in value);
}

function defaultScriptListItem(item: Record<string, unknown>): ListItemView {
  const record = item as unknown as QueryRecord;
  const title = String(readQueryField(record, "displayText")
    ?? readQueryField(record, "name")
    ?? readQueryField(record, "key")
    ?? readQueryField(record, "sourcePath")
    ?? "未命名记录");
  const sourcePath = readQueryField(record, "sourcePath");
  const line = readQueryField(record, "line");
  return {
    title,
    meta: [
      String(readQueryField(record, "atomType") ?? readQueryField(record, "objectType") ?? readQueryField(record, "namespace") ?? ""),
      String(readQueryField(record, "sourcePath") ?? "")
    ].filter(Boolean),
    sourcePath: typeof sourcePath === "string" ? sourcePath : undefined,
    line: typeof line === "number" ? line : undefined
  };
}

function defaultScriptTimelineItem(item: Record<string, unknown>): TimelineItemView {
  const record = item as unknown as QueryRecord;
  const sourcePath = readQueryField(record, "sourcePath");
  const line = readQueryField(record, "line");
  return {
    title: String(readQueryField(record, "displayText")
      ?? readQueryField(record, "name")
      ?? readQueryField(record, "key")
      ?? readQueryField(record, "sourcePath")
      ?? "未命名记录"),
    date: readQueryField(record, "date") as string | number | Date | undefined,
    occurredAt: numberOrUndefined(readQueryField(record, "occurredAt")),
    amount: numberOrUndefined(readQueryField(record, "amount")),
    time: numberOrUndefined(readQueryField(record, "time")),
    emotion: numberOrUndefined(readQueryField(record, "emotion")),
    sourcePath: typeof sourcePath === "string" ? sourcePath : undefined,
    line: typeof line === "number" ? line : undefined
  };
}

function numberOrUndefined(value: unknown): number | undefined {
  const number = Number(value ?? 0);
  return Number.isFinite(number) && number !== 0 ? number : undefined;
}

function normalizeScriptHeatmapDay(day: ScriptHeatmapDay): CalendarHeatmapDay {
  return {
    day: String(day.day ?? ""),
    count: safeNumber(day.count),
    net: safeNumber(day.net),
    totalTime: safeNumber(day.totalTime),
    items: day.items
  };
}

function safeNumber(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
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
