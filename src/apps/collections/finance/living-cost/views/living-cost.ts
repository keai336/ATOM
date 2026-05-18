import type { App } from "obsidian";
import type { ViewRegistry } from "../../../../../view/view-registry";
import { renderAppCollectionBar } from "../../../../collection-links";
import * as Shared from "../../../../../view/views/shared";

type ActivityAtom = Shared.ActivityAtom;
type ActivityFilterAtom = Shared.ActivityFilterAtom;
type ChartRow = Shared.ChartRow;
type ProfileActivityModel = Shared.ProfileActivityModel;
type WalletBill = Shared.WalletBill;
type WalletProfileModel = Shared.WalletProfileModel;
type LifeOSDataset = Shared.LifeOSDataset;
type DiagnosticsSnapshot = Shared.DiagnosticsSnapshot;
type FilterSortOption = Shared.FilterSortOption;
type RankListRow = Shared.RankListRow;
type ActivityDayBucket = Shared.ActivityDayBucket;

const {
  ViewKit,
  LifeOSUICore,
  formatMoney,
  formatSignedNumber,
  formatTimestamp,
  atomsToViewItems,
  financeCategoryToViewItem,
  financeDailyToViewItem,
  livingCostToViewItem,
  objectToViewItem,
  activityFilterAtoms,
  averageNonZero,
  addDays,
  compactSubtitle,
  dateToTime,
  dayKey,
  exportFileName,
  formatBirthday,
  formatConfigValue,
  formatShortDate,
  groupActivityByDay,
  isDebugEnabled,
  objectSummaryFilterItem,
  objectSummarySortFields,
  objectTypeLabel,
  parseDayKey,
  rankRows,
  renderBarChartModule,
  renderConfigModule,
  renderDebugPanelIfRequested,
  renderDistributionRows,
  renderFilterableAggregate,
  renderFilterableTimelineSection,
  renderFilterableTransactionSection,
  renderObjectIdentityModule,
  renderProfileActivitySections,
  renderRankModule,
  renderTimelineModule,
  renderTransactionModule,
  selectorFromParams,
  startOfLocalDay,
  sum,
  renderProjectRankLists
} = Shared;

export function registerLivingCostView(
  registry: ViewRegistry
): void {
  registry.register("living-cost", async (container, context) => {
    renderAppCollectionBar(container, context, "lifeos-living-cost-collection-bar", "lifeos-living-cost-collection-chip");
    const dataset = await context.consumers.livingCost.summary();
    const item = (dataset.items[0] ?? {}) as Record<string, unknown>;
    const items = await context.consumers.livingCost.items();
    const livingItems = items.items as Array<Record<string, unknown>>;
    await LifeOSUICore.renderPageStack(container, {
      modules: [
        {
          key: "living-metrics",
          priority: "primary",
          render: (host) => {
              const expectedDailyCost = Number(items.metrics?.expectedDailyCost ?? 0);
              const actualDailyCost = Number(items.metrics?.actualDailyCost ?? 0);
              ViewKit.renderMetricCards(host, {
                项目数: String(item.count ?? 0),
                在役项目: String(items.metrics?.activeCount ?? 0),
                预期年化: `${formatMoney(expectedDailyCost * 365)}/年`,
                实际年化: `${formatMoney(actualDailyCost * 365)}/年`
              });
              renderLivingCostLifecycleDistribution(host, livingItems);
            }
          },
          { key: "living-trends", priority: "primary", render: (host) => renderLivingCostTrendOnly(host, livingItems) },
          { key: "living-details", priority: "secondary", render: (host) => renderLivingCostDetailSection(host, context, livingItems) }
        ]
      });
    });
}

function renderLivingCostSummaryModule(container: HTMLElement, dataset: LifeOSDataset): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "生活成本总览",
    count: dataset.items.length,
    detail: "由 LIFE 原子投影"
  });
  ViewKit.renderDataTable(body, dataset as never, [
    { key: "count", label: "项目数" },
    { key: "totalDays", label: "预期覆盖人天" },
    { key: "totalAmount", label: "总金额", format: formatMoney, numeric: true },
    { key: "dailyAverage", label: "日均", format: formatMoney, numeric: true }
  ]);
}

function renderLivingCostTrendOnly(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  renderLivingCostTrendModule(container, items);
}

function renderLivingCostLifecycleDistribution(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-distribution-grid" });
  const lifecycleBody = ViewKit.renderModuleShell(grid, {
    title: "生命周期状态",
    count: items.length,
    detail: "在役/退役/未开始"
  });
  const counts = new Map<string, number>();
  for (const item of items) {
    const status = item.isActive ? "在役" : item.isRetired ? "已退役" : "未开始";
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  renderDistributionRows(lifecycleBody, [...counts.entries()], items.length, livingCostStatusClassName);
}

type LivingCostTrendMode = "week" | "month" | "year";

interface LivingCostTrendItem {
  start: Date;
  cost: number;
  days: number;
  actualDays: number | null;
  retiredDate: Date | null;
}

interface LivingCostTrendPoint {
  label: string;
  expected: number;
  actual: number;
}

interface LivingCostNormalizedItem extends ReturnType<typeof livingCostToViewItem> {
  expectedDailyCost: number;
  actualDailyCost: number;
  sortActualDailyCost: number;
  isActive?: boolean;
  isRetired?: boolean;
  todayCost?: number;
}

function renderLivingCostTrendModule(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const host = container.createDiv();
  let mode: LivingCostTrendMode = "month";
  const render = () => {
    host.empty();
    const trend = buildLivingCostTrend(items, mode);
    const hasValue = trend.some((point) => point.expected !== 0 || point.actual !== 0);
    LifeOSUICore.renderLineChart(host, {
      title: "月度成本趋势",
      count: items.length,
      detail: "预期/实际日均 · 月度默认，可切换周/月/年",
      height: 310,
      className: "lifeos-living-cost-trend",
      svgClassName: "lifeos-cost-trend-svg",
      gridLineClassName: () => "lifeos-cost-trend-gridline",
      axisLabelClassName: "lifeos-cost-trend-axis",
      scale: "positive",
      legend: false,
      points: hasValue ? trend.map((point) => ({
        key: point.label,
        label: point.label,
        values: { expected: point.expected, actual: point.actual }
      })) : [],
      series: [
        { key: "expected", label: "预期", className: "lifeos-cost-trend-line is-expected", pointClassName: "lifeos-cost-trend-point is-expected", radius: 4 },
        { key: "actual", label: "实际", className: "lifeos-cost-trend-line is-actual", pointClassName: "lifeos-cost-trend-point is-actual", radius: 4 }
      ],
      valueLabel: formatMoney,
      emptyTitle: "暂无趋势数据",
      emptyDetail: "当前 LIFE 条目缺少可计算的开始日期、金额或服役天数。",
      pointLabel: (point, series) => `${point.label ?? point.key} ${series.label} ${formatMoney(point.values[series.key] ?? 0)}/天`,
      renderControls: (body) => {
        ViewKit.renderSegmentedControl(body.createDiv(), {
          value: mode,
          ariaLabel: "生活成本趋势周期",
          options: [
            { key: "week", label: "周" },
            { key: "month", label: "月" },
            { key: "year", label: "年" }
          ],
          onChange: (next) => {
            mode = next as LivingCostTrendMode;
            render();
          }
        });
        const legend = body.createDiv({ cls: "lifeos-cost-trend-legend" });
        legend.createDiv({ cls: "lifeos-cost-trend-legend-item is-expected", text: "预期" });
        legend.createDiv({ cls: "lifeos-cost-trend-legend-item is-actual", text: "实际" });
      }
    });
  };
  render();
}

function buildLivingCostTrend(items: Array<Record<string, unknown>>, mode: LivingCostTrendMode): LivingCostTrendPoint[] {
  const today = startOfLocalDay(new Date());
  const trendItems = items.map(normalizeLivingCostTrendItem).filter((item): item is LivingCostTrendItem => !!item);
  const ranges: Array<{ label: string; start: Date; end: Date }> = [];
  if (mode === "week") {
    for (let index = 11; index >= 0; index -= 1) {
      const end = addDays(today, -index * 7);
      const start = addDays(end, -6);
      ranges.push({ label: `${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`, start, end });
    }
  } else {
    const months = mode === "month" ? 6 : 12;
    for (let index = months - 1; index >= 0; index -= 1) {
      const cursor = new Date(today);
      cursor.setMonth(today.getMonth() - index);
      const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
      ranges.push({ label: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`, start, end });
    }
  }
  return ranges.map((range) => ({
    label: range.label,
    expected: trendItems.reduce((total, item) => total + livingCostPeriodAverage(item, range.start, range.end, false, today), 0),
    actual: trendItems.reduce((total, item) => total + livingCostPeriodAverage(item, range.start, range.end, true, today), 0)
  }));
}

function normalizeLivingCostTrendItem(item: Record<string, unknown>): LivingCostTrendItem | null {
  const startMs = Number(item.occurredAt ?? 0);
  const start = Number.isFinite(startMs) && startMs > 0 ? startOfLocalDay(new Date(startMs)) : null;
  const cost = Number(item.cost ?? Math.abs(Number(item.amount ?? 0)));
  const days = Number(item.days ?? 0);
  if (!start || !Number.isFinite(cost) || cost <= 0 || !Number.isFinite(days) || days <= 0) return null;
  const rawActualDays = item.actualDays === null || item.actualDays === undefined ? null : Number(item.actualDays);
  const actualDays = Number.isFinite(rawActualDays) && rawActualDays !== null && rawActualDays > 0 ? rawActualDays : null;
  const declaredRetiredDate = typeof item.retiredDate === "string" && item.retiredDate ? parseDayKey(item.retiredDate) : null;
  return {
    start,
    cost,
    days,
    actualDays,
    retiredDate: declaredRetiredDate ?? (actualDays ? addDays(start, actualDays) : null)
  };
}

function livingCostPeriodAverage(
  item: LivingCostTrendItem,
  periodStart: Date,
  periodEnd: Date,
  useActual: boolean,
  today: Date
): number {
  const expectedRate = item.cost / item.days;
  if (!useActual) {
    return livingCostPlanPeriodAverage(addDays(item.start, 1), addDays(item.start, item.days), expectedRate, periodStart, periodEnd);
  }
  if (item.actualDays !== null || item.retiredDate) {
    const actualEnd = item.retiredDate ?? addDays(item.start, item.actualDays ?? item.days);
    const actualDays = item.actualDays ?? Math.max(0, Math.floor((actualEnd.getTime() - item.start.getTime()) / 86400000));
    const actualRate = actualDays > 0 ? item.cost / actualDays : 0;
    return livingCostPlanPeriodAverage(addDays(item.start, 1), actualEnd, actualRate, periodStart, periodEnd);
  }
  const reference = periodEnd < today ? periodEnd : today;
  if (reference < item.start) return 0;
  const elapsedAtEnd = Math.max(0, Math.floor((startOfLocalDay(reference).getTime() - item.start.getTime()) / 86400000));
  const denominator = Math.max(item.days, elapsedAtEnd);
  const actualRate = denominator > 0 ? item.cost / denominator : 0;
  return livingCostPlanPeriodAverage(addDays(item.start, 1), startOfLocalDay(reference), actualRate, periodStart, periodEnd);
}

function livingCostPlanPeriodAverage(
  activeStart: Date,
  activeEnd: Date,
  rate: number,
  periodStart: Date,
  periodEnd: Date
): number {
  const overlapStart = Math.max(activeStart.getTime(), startOfLocalDay(periodStart).getTime());
  const overlapEnd = Math.min(startOfLocalDay(activeEnd).getTime(), startOfLocalDay(periodEnd).getTime());
  const overlapDays = Math.max(0, Math.floor((overlapEnd - overlapStart) / 86400000) + 1);
  if (overlapDays <= 0) return 0;
  const periodDays = Math.max(1, Math.floor((startOfLocalDay(periodEnd).getTime() - startOfLocalDay(periodStart).getTime()) / 86400000) + 1);
  return (overlapDays / periodDays) * rate;
}

function renderLivingCostDetailSection(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const normalized: LivingCostNormalizedItem[] = items.map((item) => ({
    ...livingCostToViewItem(item),
    expectedDailyCost: livingCostExpectedDailyCost(item),
    actualDailyCost: livingCostActualDailyCost(item),
    sortActualDailyCost: livingCostSortDailyCost(item)
  }));
  const allTags = [...new Set(normalized.flatMap((item) => item.tags))]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, "zh-CN"))
    .slice(0, 8);
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const statusHost = shell.createDiv({ cls: "lifeos-living-status-switch" });
  const segmentHost = shell.createDiv();
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let status = "active";
  let tag = "all";
  let filterVisible = normalized;

  const statusMatches = (item: LivingCostNormalizedItem) => {
    if (status === "active") return !!item.isActive;
    if (status === "retired") return !!item.isRetired;
    if (status === "pending") return !item.isActive && !item.isRetired;
    return true;
  };
  const tagMatches = (item: LivingCostNormalizedItem) => tag === "all" || item.tags.includes(tag);
  const renderStatusSegments = () => {
    ViewKit.renderSegmentedControl(statusHost, {
      value: status,
      ariaLabel: "生活成本生命周期筛选",
      options: [
        { key: "all", label: "全部", count: filterVisible.length },
        { key: "active", label: "在役", count: filterVisible.filter((item) => item.isActive).length },
        { key: "retired", label: "已退役", count: filterVisible.filter((item) => item.isRetired).length },
        { key: "pending", label: "未开始", count: filterVisible.filter((item) => !item.isActive && !item.isRetired).length }
      ],
      onChange: (next) => {
        status = next;
        renderStatusSegments();
        renderSegments();
        renderBody();
      }
    });
  };
  const renderSegments = () => {
    const statusVisible = filterVisible.filter(statusMatches);
    ViewKit.renderSegmentedControl(segmentHost, {
      value: tag,
      ariaLabel: "生活成本标签筛选",
      options: [
        { key: "all", label: "全部标签", count: statusVisible.length },
        ...allTags.map((tagName) => ({
          key: tagName,
          label: tagName,
          count: statusVisible.filter((item) => item.tags.includes(tagName)).length
        }))
      ],
      onChange: (next) => {
        tag = next;
        renderSegments();
        renderBody();
      }
    });
  };
  const renderBody = () => {
    body.empty();
    const visible = filterVisible.filter(statusMatches).filter(tagMatches);
    const active = visible.filter((item) => item.isActive).length;
    const retired = visible.filter((item) => item.isRetired).length;
    const expectedTodayCost = visible.reduce((sum, item) => sum + Number(item.expectedTodayCost ?? 0), 0);
    const actualTodayCost = visible.reduce((sum, item) => sum + Number(item.todayCost ?? 0), 0);
    LifeOSUICore.renderBoundedList(body, {
      title: "成本项目明细",
      items: visible,
      detail: `${active} 项在役 · ${retired} 项退役 · 预期 ${formatMoney(expectedTodayCost)}/天 · 实际 ${formatMoney(actualTodayCost)}/天`,
      listClass: "lifeos-cost-list",
      pageSize: 20,
      emptyTitle: "暂无生活成本",
      emptyDetail: "当前筛选条件下没有匹配的 LIFE 成本条目。",
      renderItem: (list, item) => renderLivingCostRow(context, list, item)
    });
  };

  renderStatusSegments();
  renderSegments();
  ViewKit.renderFilterBar(filterHost, normalized as never, (visible) => {
    filterVisible = visible as never;
    renderStatusSegments();
    renderSegments();
    renderBody();
  }, {}, {
    placeholder: "筛选成本、来源或标签",
    storageKey: "living-cost:details",
    dateRange: true,
    emitInitial: true,
    facetPolicy: { links: false, tags: { maxVisible: 6, excludePathLike: true } },
    sortFields: [
      { key: "sortActualDailyCost", label: "按实际", numeric: true, absolute: true, direction: "desc" },
      { key: "expectedDailyCost", label: "按预期", numeric: true, absolute: true, direction: "desc" },
      { key: "cost", label: "按总价", numeric: true, absolute: true, direction: "desc" },
      { key: "occurredAt", label: "按开始", numeric: true, direction: "desc" },
      { key: "progress", label: "按进度", numeric: true, direction: "desc" }
    ]
  });
}

function renderLivingCostRow(context: { app: App }, container: HTMLElement, item: Record<string, unknown>): void {
  const row = container.createDiv({ cls: "lifeos-cost-row" });
  const sourcePath = String(item.sourcePath ?? "");
  if (sourcePath) {
    ViewKit.bindSourceOpen(context.app, row, {
      sourcePath,
      line: typeof item.line === "number" ? item.line : undefined
    });
  }
  const main = row.createDiv({ cls: "lifeos-cost-main" });
  main.createDiv({ cls: "lifeos-cost-title", text: String(item.name ?? "未命名生活成本") });
  const elapsed = Number(item.elapsed ?? 0);
  const baseDays = Number(item.progressBaseDays ?? item.days ?? 0);
  const remaining = Number(item.remaining ?? 0);
  main.createDiv({
    cls: "lifeos-cost-meta",
    text: `${elapsed}/${baseDays} 天 · 剩余 ${Math.max(0, Math.ceil(remaining))} 天`
  });
  const progressTrack = main.createDiv({ cls: "lifeos-cost-progress" });
  progressTrack.createDiv({
    cls: "lifeos-cost-progress-bar",
    attr: { style: `width:${Math.max(4, Math.min(100, Number(item.progress ?? 0) * 100)).toFixed(1)}%` }
  });
  const side = row.createDiv({ cls: "lifeos-cost-side" });
  side.createDiv({ cls: "lifeos-cost-daily is-expected", text: `预期 ${formatMoney(livingCostExpectedDailyCost(item))}/天` });
  side.createDiv({ cls: "lifeos-cost-daily is-actual", text: `实际 ${formatMoney(livingCostActualDailyCost(item))}/天` });
  if (sourcePath) {
    ViewKit.renderSourceRef(context.app, side, {
      sourcePath,
      line: typeof item.line === "number" ? item.line : undefined,
      occurredAt: typeof item.occurredAt === "number" ? item.occurredAt : undefined
    });
  }
}

function livingCostExpectedDailyCost(item: Record<string, unknown>): number {
  return Number(item.dailyCost ?? 0);
}

function livingCostActualDailyCost(item: Record<string, unknown>): number {
  if (!item.isActive && !item.isRetired) return 0;
  return Number(item.actualDailyCost ?? item.dailyCost ?? 0);
}

function livingCostSortDailyCost(item: Record<string, unknown>): number {
  return Number(item.todayCost || item.actualDailyCost || item.dailyCost || 0);
}

function livingCostStatusClassName(label: string): string {
  if (label === "在役") return "is-active";
  if (label === "已退役") return "is-paused";
  return "is-muted";
}

