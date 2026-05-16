import type { App } from "obsidian";
import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

type ActivityFilterAtom = Shared.ActivityFilterAtom;

const {
  ViewKit,
  LifeOSUICore,
  formatMoney,
  renderTimelineModule
} = Shared;

type BillHeatmapMeasure = "amount" | "count";

interface BillHeatmapParams {
  tag?: string;
  link?: string;
  path?: string;
  title?: string;
  measure?: string;
  includeTransfer?: string;
}

export function registerBillHeatmapView(registry: ViewRegistry): void {
  registry.register("bill-heatmap", async (container, context, params) => {
    const dataset = await context.consumers.activity.all();
    const items = dataset.items as ActivityFilterAtom[];
    renderBillHeatmap(container, context, items, params as BillHeatmapParams);
  });
}

function renderBillHeatmap(
  container: HTMLElement,
  context: { app: App },
  items: ActivityFilterAtom[],
  params: BillHeatmapParams
): void {
  const measure = heatmapMeasure(params.measure);
  const filtered = filterBills(items, params);
  const days = groupBillsByDay(filtered, measure);
  const total = filtered.reduce((sum, item) => sum + billAmount(item), 0);
  ViewKit.renderMetricCards(container, {
    账单: filtered.length,
    天数: days.length,
    合计: formatMoney(total),
    口径: measure === "count" ? "笔数" : "金额"
  });
  LifeOSUICore.renderCalendarHeatmap(container, {
    app: context.app,
    title: params.title?.trim() || billHeatmapTitle(params),
    days,
    count: filtered.length,
    detail: billHeatmapDetail(params, filtered.length, total, measure),
    initialMode: "net",
    initialScope: "month",
    initialGrain: "day",
    emptyTitle: "暂无匹配账单",
    emptyDetail: "当前索引里没有找到符合该标签或链接条件的账单。",
    sourceForDay: (day) => day.items?.[0]
  });
  renderTimelineModule(context, container, "热力来源", filtered.slice(0, 30) as never);
}

function filterBills(items: ActivityFilterAtom[], params: BillHeatmapParams): ActivityFilterAtom[] {
  const includeTransfer = parseBoolean(params.includeTransfer);
  return items
    .filter((item) => item.atomType === "bill")
    .filter((item) => includeTransfer || !normalizedList(item.tags).includes("转账"))
    .filter((item) => !params.tag || normalizedList(item.tags).includes(normalizeFacet(params.tag)))
    .filter((item) => {
      const link = params.link ?? params.path;
      return !link || itemLinksTo(item, link);
    })
    .sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0));
}

function groupBillsByDay(items: ActivityFilterAtom[], measure: BillHeatmapMeasure): Shared.ActivityDayBucket[] {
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
      totalTime: 0,
      net: measure === "count" ? rows.length : rows.reduce((sum, item) => sum + billAmount(item), 0),
      averageEmotion: 0,
      items: rows.map((item) => ({
        ...item,
        amount: measure === "count" ? 1 : billAmount(item),
        time: 0
      }))
    }))
    .sort((left, right) => right.day.localeCompare(left.day));
}

function billHeatmapTitle(params: BillHeatmapParams): string {
  if (params.tag) return `${normalizeFacet(params.tag)}账单热力图`;
  const link = params.link ?? params.path;
  if (link) return `${linkLabel(link)}相关账单热力图`;
  return "账单热力图";
}

function billHeatmapDetail(params: BillHeatmapParams, count: number, total: number, measure: BillHeatmapMeasure): string {
  const clauses = [];
  if (params.tag) clauses.push(`标签 ${normalizeFacet(params.tag)}`);
  if (params.link ?? params.path) clauses.push(`链接 ${linkLabel(params.link ?? params.path ?? "")}`);
  clauses.push(measure === "count" ? "按笔数" : "按金额");
  clauses.push(`${count} 笔`);
  clauses.push(`合计 ${formatMoney(total)}`);
  return clauses.join(" · ");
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

function normalizedList(values: unknown): string[] {
  return Array.isArray(values) ? [...new Set(values.map((value) => normalizeFacet(String(value))).filter(Boolean))] : [];
}

function normalizeFacet(value: string | undefined): string {
  return String(value ?? "").replace(/^#/, "").trim();
}

function linkLabel(value: string): string {
  return normalizeFacet(value).replace(/\.md$/i, "").split("/").pop() || normalizeFacet(value);
}

function billAmount(item: ActivityFilterAtom): number {
  const value = Number(item.amount ?? item.value?.amount ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function heatmapMeasure(value: string | undefined): BillHeatmapMeasure {
  return value === "count" || value === "笔数" ? "count" : "amount";
}

function parseBoolean(value: string | undefined): boolean {
  return ["1", "true", "yes", "是"].includes(String(value ?? "").toLowerCase());
}
