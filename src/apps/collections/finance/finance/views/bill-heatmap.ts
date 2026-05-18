import type { App } from "obsidian";
import type { ViewRegistry } from "../../../../../view/view-registry";
import * as Shared from "../../../../../view/views/shared";
import type { CalendarHeatmapDay, CalendarHeatmapViewState } from "../../../../../view/uicore";

type ActivityFilterAtom = Shared.ActivityFilterAtom;

const {
  ViewKit,
  LifeOSUICore,
  formatMoney,
  formatSignedNumber,
  renderTimelineModule
} = Shared;

type ActivityHeatmapKind = "all" | "bill" | "focus";
type ActivityHeatmapMeasure = "amount" | "time" | "count";
type MatchMode = "all" | "any";

interface ActivityHeatmapParams {
  kind?: string;
  atom?: string;
  atomType?: string;
  source?: string;
  tag?: string;
  tags?: string;
  includeTags?: string;
  excludeTag?: string;
  excludeTags?: string;
  notTag?: string;
  link?: string;
  links?: string;
  path?: string;
  includeLinks?: string;
  excludeLink?: string;
  excludeLinks?: string;
  title?: string;
  measure?: string;
  match?: string;
  includeTransfer?: string;
}

interface ActivityHeatmapQuery {
  kind: ActivityHeatmapKind;
  measure: ActivityHeatmapMeasure;
  includeTags: string[];
  excludeTags: string[];
  includeLinks: string[];
  excludeLinks: string[];
  match: MatchMode;
  includeTransfer: boolean;
}

export function registerBillHeatmapView(registry: ViewRegistry): void {
  registry.register("bill-heatmap", async (container, context, params) => {
    const dataset = await context.consumers.activity.all();
    const items = dataset.items as ActivityFilterAtom[];
    renderActivityHeatmap(container, context, items, params as ActivityHeatmapParams);
  });
}

function renderActivityHeatmap(
  container: HTMLElement,
  context: { app: App },
  items: ActivityFilterAtom[],
  params: ActivityHeatmapParams
): void {
  const query = activityHeatmapQuery(params);
  const filtered = filterActivity(items, query);
  const days = groupActivityHeatmapByDay(filtered, query.measure);
  const total = sumMeasure(filtered, query.measure);

  ViewKit.renderMetricCards(container, {
    记录: filtered.length,
    天数: days.length,
    合计: formatMeasure(total, query.measure),
    口径: measureLabel(query.measure)
  });
  const heatmapHost = container.createDiv();
  const sourceHost = container.createDiv();

  const renderSources = (state?: CalendarHeatmapViewState) => {
    sourceHost.empty();
    const sourceItems = sourceItemsForState(filtered, state, query.measure);
    renderTimelineModule(context, sourceHost, "热力来源", sourceItems.slice(0, 30) as never);
  };

  LifeOSUICore.renderCalendarHeatmap(heatmapHost, {
    app: context.app,
    title: params.title?.trim() || activityHeatmapTitle(query),
    days,
    count: filtered.length,
    detail: activityHeatmapDetail(query, filtered.length, total),
    initialMode: query.measure === "time" ? "time" : "net",
    initialScope: "month",
    initialGrain: "day",
    emptyTitle: "暂无匹配记录",
    emptyDetail: "当前索引里没有找到符合原子类型、标签或链接条件的记录。",
    sourceForDay: (day, series) => firstSourceForSeries(day, series),
    onViewChange: renderSources
  });
  if (!days.length) renderSources();
}

function activityHeatmapQuery(params: ActivityHeatmapParams): ActivityHeatmapQuery {
  const kind = heatmapKind(params.kind ?? params.atom ?? params.atomType ?? params.source);
  return {
    kind,
    measure: heatmapMeasure(params.measure, kind),
    includeTags: [
      ...splitFacetValues(params.tag),
      ...splitFacetValues(params.tags),
      ...splitFacetValues(params.includeTags)
    ].filter((tag) => !isNegativeFacet(tag)).map(stripNegativeFacet),
    excludeTags: [
      ...splitFacetValues(params.excludeTag),
      ...splitFacetValues(params.excludeTags),
      ...splitFacetValues(params.notTag),
      ...splitFacetValues(params.tags).filter(isNegativeFacet).map(stripNegativeFacet)
    ],
    includeLinks: [
      ...splitFacetValues(params.link),
      ...splitFacetValues(params.links),
      ...splitFacetValues(params.path),
      ...splitFacetValues(params.includeLinks)
    ].filter((link) => !isNegativeFacet(link)).map(stripNegativeFacet),
    excludeLinks: [
      ...splitFacetValues(params.excludeLink),
      ...splitFacetValues(params.excludeLinks),
      ...splitFacetValues(params.links).filter(isNegativeFacet).map(stripNegativeFacet)
    ],
    match: params.match === "any" || params.match === "or" || params.match === "任一" ? "any" : "all",
    includeTransfer: parseBoolean(params.includeTransfer)
  };
}

function filterActivity(items: ActivityFilterAtom[], query: ActivityHeatmapQuery): ActivityFilterAtom[] {
  return items
    .filter((item) => kindMatches(item, query.kind))
    .filter((item) => query.includeTransfer || item.atomType !== "bill" || !normalizedList(item.tags).includes("转账"))
    .filter((item) => facetsMatch(normalizedList(item.tags), query.includeTags, query.match))
    .filter((item) => !query.excludeTags.length || !facetsMatch(normalizedList(item.tags), query.excludeTags, "any"))
    .filter((item) => linksMatch(item, query.includeLinks, query.match))
    .filter((item) => !query.excludeLinks.length || !linksMatch(item, query.excludeLinks, "any"))
    .filter((item) => hasHeatmapValue(item, query))
    .sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0));
}

function groupActivityHeatmapByDay(items: ActivityFilterAtom[], measure: ActivityHeatmapMeasure): CalendarHeatmapDay[] {
  const buckets = new Map<string, ActivityFilterAtom[]>();
  for (const item of items) {
    const day = Shared.dayKey(item.occurredAt);
    if (!day) continue;
    buckets.set(day, [...(buckets.get(day) ?? []), item]);
  }
  return [...buckets.entries()]
    .map(([day, rows]) => ({
      day,
      count: rows.length,
      totalTime: rows.reduce((sum, item) => sum + itemTime(item), 0),
      net: measure === "count" ? rows.length : rows.reduce((sum, item) => sum + itemAmount(item), 0),
      averageEmotion: 0,
      items: rows.map((item) => ({
        ...item,
        amount: measure === "count" ? 1 : itemAmount(item),
        time: itemTime(item)
      }))
    }))
    .sort((left, right) => right.day.localeCompare(left.day));
}

function sourceItemsForState(
  items: ActivityFilterAtom[],
  state: CalendarHeatmapViewState | undefined,
  measure: ActivityHeatmapMeasure
): ActivityFilterAtom[] {
  const visibleDays = state?.visibleDays?.length ? new Set(state.visibleDays.map((day) => day.day)) : null;
  const seriesMeasure = state?.mode === "time" ? "time" : state?.mode === "net" ? "amount" : measure;
  return items
    .filter((item) => !visibleDays || visibleDays.has(Shared.dayKey(item.occurredAt) ?? ""))
    .filter((item) => state?.mode === "all"
      ? itemAmount(item) !== 0 || itemTime(item) !== 0 || measure === "count"
      : valueForMeasure(item, seriesMeasure === "amount" && measure === "count" ? "count" : seriesMeasure) !== 0)
    .sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0));
}

function firstSourceForSeries(day: CalendarHeatmapDay, series: "net" | "time"): ActivityFilterAtom | undefined {
  const rows = (day.items ?? []) as ActivityFilterAtom[];
  return rows.find((item) => Math.abs(Number(series === "time" ? item.time : item.amount)) > 0) ?? rows[0];
}

function activityHeatmapTitle(query: ActivityHeatmapQuery): string {
  const facets = [
    ...query.includeTags.map((tag) => `#${tag}`),
    ...query.includeLinks.map(linkLabel)
  ];
  const prefix = facets.length ? `${facets.join(" + ")} ` : "";
  return `${prefix}${kindLabel(query.kind)}热力图`;
}

function activityHeatmapDetail(query: ActivityHeatmapQuery, count: number, total: number): string {
  const clauses = [kindLabel(query.kind)];
  if (query.includeTags.length) clauses.push(`标签 ${query.includeTags.join(query.match === "any" ? " / " : " + ")}`);
  if (query.excludeTags.length) clauses.push(`排除标签 ${query.excludeTags.join(" / ")}`);
  if (query.includeLinks.length) clauses.push(`链接 ${query.includeLinks.map(linkLabel).join(query.match === "any" ? " / " : " + ")}`);
  if (query.excludeLinks.length) clauses.push(`排除链接 ${query.excludeLinks.map(linkLabel).join(" / ")}`);
  clauses.push(`按${measureLabel(query.measure)}`);
  clauses.push(`${count} 条`);
  clauses.push(`合计 ${formatMeasure(total, query.measure)}`);
  return clauses.join(" · ");
}

function heatmapKind(value: string | undefined): ActivityHeatmapKind {
  const normalized = normalizeFacet(value).toLowerCase();
  if (["focus", "time", "event", "events", "专注", "事件"].includes(normalized)) return "focus";
  if (["all", "activity", "全部", "原子"].includes(normalized)) return "all";
  return "bill";
}

function heatmapMeasure(value: string | undefined, kind: ActivityHeatmapKind): ActivityHeatmapMeasure {
  const normalized = normalizeFacet(value).toLowerCase();
  if (["time", "focus", "专注", "时长"].includes(normalized)) return "time";
  if (["count", "笔数", "条数"].includes(normalized)) return "count";
  return kind === "focus" ? "time" : "amount";
}

function kindMatches(item: ActivityFilterAtom, kind: ActivityHeatmapKind): boolean {
  if (kind === "all") return true;
  if (kind === "focus") return item.atomType === "event";
  return item.atomType === "bill";
}

function facetsMatch(values: string[], required: string[], match: MatchMode): boolean {
  if (!required.length) return true;
  const set = new Set(values);
  return match === "any" ? required.some((value) => set.has(value)) : required.every((value) => set.has(value));
}

function linksMatch(item: ActivityFilterAtom, required: string[], match: MatchMode): boolean {
  if (!required.length) return true;
  return match === "any" ? required.some((link) => itemLinksTo(item, link)) : required.every((link) => itemLinksTo(item, link));
}

function itemLinksTo(item: ActivityFilterAtom, target: string): boolean {
  const targetValues = linkCandidates(target);
  return normalizedList(item.links).some((link) => targetValues.has(link) || [...targetValues].some((candidate) => link.endsWith(`/${candidate}`)));
}

function linkCandidates(value: string): Set<string> {
  const normalized = normalizeFacet(value);
  const withoutMd = normalized.replace(/\.md$/i, "");
  const base = withoutMd.split("/").pop() ?? withoutMd;
  return new Set([normalized, withoutMd, base].filter(Boolean));
}

function splitFacetValues(value: string | undefined): string[] {
  return String(value ?? "")
    .split(/[,\n，、|]/)
    .map(normalizeFacet)
    .filter(Boolean);
}

function normalizedList(values: unknown): string[] {
  return Array.isArray(values) ? [...new Set(values.map((value) => normalizeFacet(String(value))).filter(Boolean))] : [];
}

function normalizeFacet(value: string | undefined): string {
  return String(value ?? "").replace(/^#/, "").trim();
}

function isNegativeFacet(value: string): boolean {
  return /^[-!！]/.test(value);
}

function stripNegativeFacet(value: string): string {
  return value.replace(/^[-!！]/, "").trim();
}

function linkLabel(value: string): string {
  return normalizeFacet(value).replace(/\.md$/i, "").split("/").pop() || normalizeFacet(value);
}

function itemAmount(item: ActivityFilterAtom): number {
  const value = Number(item.amount ?? item.value?.amount ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function itemTime(item: ActivityFilterAtom): number {
  const value = Number(item.time ?? item.value?.time ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function valueForMeasure(item: ActivityFilterAtom, measure: ActivityHeatmapMeasure): number {
  if (measure === "time") return itemTime(item);
  if (measure === "count") return 1;
  return itemAmount(item);
}

function hasHeatmapValue(item: ActivityFilterAtom, query: ActivityHeatmapQuery): boolean {
  if (query.measure === "count") return true;
  if (query.kind === "all") return itemAmount(item) !== 0 || itemTime(item) !== 0;
  return valueForMeasure(item, query.measure) !== 0;
}

function sumMeasure(items: ActivityFilterAtom[], measure: ActivityHeatmapMeasure): number {
  return items.reduce((sum, item) => sum + valueForMeasure(item, measure), 0);
}

function measureLabel(measure: ActivityHeatmapMeasure): string {
  if (measure === "time") return "专注";
  if (measure === "count") return "条数";
  return "金额";
}

function kindLabel(kind: ActivityHeatmapKind): string {
  if (kind === "focus") return "专注";
  if (kind === "all") return "活动";
  return "账单";
}

function formatMeasure(value: number, measure: ActivityHeatmapMeasure): string {
  if (measure === "amount") return formatMoney(value);
  if (measure === "time") return formatSignedNumber(value);
  return String(value);
}

function parseBoolean(value: string | undefined): boolean {
  return ["1", "true", "yes", "是"].includes(String(value ?? "").toLowerCase());
}
