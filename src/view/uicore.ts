import type { App } from "obsidian";
import type { LifeOSConsumers } from "../consumer/consumers";
import { ChartAdapter, colorWithAlpha } from "./chart-adapter";
import type { FilterableItem } from "./filter-bar";
import { type FilterSortOption, type TableColumn, ViewKit } from "./view-kit";

export interface FacetPolicy {
  search?: boolean;
  tags?: false | {
    enabled?: boolean;
    maxVisible?: number;
    excludeValues?: string[];
    excludePathLike?: boolean;
  };
  links?: false | {
    enabled?: boolean;
    maxVisible?: number;
    excludeValues?: string[];
    excludePathLike?: boolean;
  };
  matchMode?: "auto" | "and" | "or";
}

export interface RosterColumn<T extends Record<string, unknown>> extends TableColumn {
  key: Extract<keyof T, string> | string;
}

export interface MobileCardSpec<T extends Record<string, unknown>> {
  title: (item: T) => string;
  subtitle?: (item: T) => string;
  stats?: Array<{ label: string; value: (item: T) => string }>;
  sourcePath?: (item: T) => string | undefined;
  sourceLine?: (item: T) => number | undefined;
}

export interface RosterSpec<T extends FilterableItem & Record<string, unknown>> {
  title: string;
  items: T[];
  columns: Array<RosterColumn<T>>;
  mobileCard: MobileCardSpec<T>;
  app?: App;
  sourcePath?: (item: T) => string | undefined;
  sourceLine?: (item: T) => number | undefined;
  filters?: FacetPolicy;
  sort?: FilterSortOption[];
  pageSize?: number;
  storageKey?: string;
  placeholder?: string;
}

export interface LayoutSpec {
  priority?: "primary" | "secondary" | "debug";
  title?: string;
}

export interface LayoutModuleSpec extends LayoutSpec {
  key?: string;
  className?: string;
  render: (container: HTMLElement) => void | Promise<void>;
}

export interface PageStackSpec {
  modules: LayoutModuleSpec[];
  className?: string;
}

export interface ChartSpec {
  title: string;
  count?: number;
  detail?: string;
  height?: number;
  priority?: "primary" | "secondary" | "debug";
  className?: string;
}

export interface DivergingBarDatum {
  label: string;
  value: number;
  meta?: string;
  target?: string;
  line?: number;
  occurredAt?: number;
}

export interface DivergingBarChartSpec extends ChartSpec {
  rows: DivergingBarDatum[];
  valueLabel: (value: number) => string;
  maxRows?: number;
  emptyTitle?: string;
  emptyDetail?: string;
  onOpenTarget?: (row: DivergingBarDatum) => void;
}

export interface LineChartPoint {
  key: string;
  label?: string;
  values: Record<string, number>;
  meta?: Record<string, unknown>;
}

export interface LineChartSeries {
  key: string;
  label: string;
  className?: string;
  pointClassName?: string;
  radius?: number;
  fill?: boolean;
}

export interface LineChartThreshold {
  value: number;
  label?: string;
}

export interface LineChartSpec extends ChartSpec {
  points: LineChartPoint[];
  series: LineChartSeries[];
  valueLabel: (value: number) => string;
  pointLabel?: (point: LineChartPoint, series: LineChartSeries) => string;
  emptyTitle?: string;
  emptyDetail?: string;
  legend?: boolean;
  scale?: "diverging" | "positive";
  svgClassName?: string;
  gridLineClassName?: (value: number) => string;
  axisLabelClassName?: string;
  renderControls?: (container: HTMLElement) => void;
  thresholds?: LineChartThreshold[];
}

export interface DualAxisLineChartPoint {
  key: string;
  label?: string;
  leftValue: number;
  rightValue: number;
  meta?: Record<string, unknown>;
}

export interface DualAxisLineChartAxis {
  label: string;
  valueLabel: (value: number) => string;
  domain?: { min: number; max: number };
  ticks?: number[];
  lineClassName?: string;
  pointClassName?: string;
  axisLabelClassName?: string;
  radius?: number;
}

export interface DualAxisLineChartSpec extends ChartSpec {
  points: DualAxisLineChartPoint[];
  leftAxis: DualAxisLineChartAxis;
  rightAxis: DualAxisLineChartAxis;
  emptyTitle?: string;
  emptyDetail?: string;
  svgClassName?: string;
  gridLineClassName?: (value: number) => string;
  pointLabel?: (point: DualAxisLineChartPoint, axis: "left" | "right") => string;
  legend?: boolean;
}

export interface HeatmapCellSpec {
  label: string | string[];
  value?: number;
  valueLabel?: string;
  background?: string;
  title?: string;
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
  empty?: boolean;
  outside?: boolean;
  hasData?: boolean;
  onClick?: () => void;
}

export interface GradientLegendItemSpec {
  label: string;
  maxValue: string;
  minValue?: string;
  gradientClassName: string;
  className?: string;
}

export interface ViewExtensionContext {
  app: App;
  consumers: LifeOSConsumers;
  ui: typeof LifeOSUICore;
  container: HTMLElement;
  params: Record<string, string>;
  openSource: (path: string, line?: number) => Promise<void>;
}

export class LifeOSUICore {
  static async renderPageStack(container: HTMLElement, spec: PageStackSpec): Promise<void> {
    const stack = container.createDiv({ cls: `lifeos-uicore-page-stack ${spec.className ?? ""}`.trim() });
    for (const module of spec.modules) {
      const priority = module.priority ?? "secondary";
      const classes = ["lifeos-uicore-layout-module", `is-${priority}`, module.className].filter(Boolean).join(" ");
      const host = stack.createDiv({ cls: classes });
      if (module.key) host.dataset.lifeosModule = module.key;
      if (module.title) host.createDiv({ cls: "lifeos-uicore-layout-title", text: module.title });
      await module.render(host);
    }
  }

  static renderBoundedList<T>(container: HTMLElement, spec: {
    title: string;
    items: T[];
    count?: number;
    detail?: string;
    className?: string;
    listClass?: string;
    pageSize?: number;
    emptyTitle?: string;
    emptyDetail?: string;
    actionLabel?: string;
    onAction?: () => void;
    renderItem: (container: HTMLElement, item: T) => void;
  }): void {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.count ?? spec.items.length,
      detail: spec.detail,
      actionLabel: spec.actionLabel,
      onAction: spec.onAction
    });
    addClasses(body, "lifeos-uicore-bounded-list", spec.className);
    if (!spec.items.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无数据", spec.emptyDetail ?? "当前没有可显示的记录。");
      return;
    }
    ViewKit.renderProgressiveList(body, {
      items: spec.items,
      pageSize: spec.pageSize ?? 20,
      label: spec.title,
      listClass: spec.listClass ?? "lifeos-uicore-list",
      renderItem: spec.renderItem
    });
  }

  static renderChartShell(container: HTMLElement, spec: ChartSpec): HTMLElement {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.count,
      detail: spec.detail
    });
    addClasses(body, "lifeos-uicore-chart-shell", spec.priority ? `is-${spec.priority}` : undefined, spec.className);
    if (spec.height) body.style.minHeight = `${spec.height}px`;
    return body;
  }

  static renderDivergingBarChart(container: HTMLElement, spec: DivergingBarChartSpec): void {
    const rows = [...spec.rows]
      .filter((row) => Number.isFinite(row.value) && row.value !== 0)
      .sort((left, right) => Math.abs(right.value) - Math.abs(left.value))
      .slice(0, spec.maxRows ?? 12);
    const body = LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? rows.length,
      detail: spec.detail,
      height: spec.height ?? 260,
      priority: spec.priority,
      className: spec.className
    });
    if (!rows.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无图表数据", spec.emptyDetail ?? "当前窗口内没有可绘制的记录。");
      return;
    }
    const theme = ChartAdapter.theme(body);
    const chart = ChartAdapter.createChart(body, {
      type: "bar",
      data: {
        labels: rows.map((row) => row.label),
        datasets: [{
          label: spec.title,
          data: rows.map((row) => row.value),
          backgroundColor: rows.map((row) => colorWithAlpha(row.value >= 0 ? theme.green : theme.red, 0.74)),
          borderColor: rows.map((row) => row.value >= 0 ? theme.green : theme.red),
          borderWidth: 1,
          borderRadius: 5,
          barPercentage: 0.82,
          categoryPercentage: 0.82
        }]
      },
      options: {
        indexAxis: "y",
        layout: { padding: { right: 14 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => {
                const row = rows[item.dataIndex];
                return [spec.valueLabel(row.value), row.meta].filter(Boolean).join(" · ");
              }
            }
          }
        },
        onClick: (_event, elements) => {
          const row = rows[elements[0]?.index ?? -1];
          if (row?.target && spec.onOpenTarget) spec.onOpenTarget(row);
        },
        scales: {
          x: {
            ticks: { callback: (value) => spec.valueLabel(Number(value)) }
          },
          y: {
            ticks: {
              autoSkip: false,
              callback: (_value, index) => rows[index]?.label ?? ""
            }
          }
        }
      }
    });
    if (!chart) {
      renderDivergingBarFallback(body, rows, spec.valueLabel);
    }
  }

  static renderLineChart(container: HTMLElement, spec: LineChartSpec): void {
    const points = spec.points.filter((point) => spec.series.some((series) => Number.isFinite(point.values[series.key])));
    const body = LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? points.length,
      detail: spec.detail,
      height: spec.height ?? 290,
      priority: spec.priority,
      className: spec.className
    });
    spec.renderControls?.(body);
    if (!points.length || !spec.series.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无趋势数据", spec.emptyDetail ?? "当前窗口内没有可绘制的趋势记录。");
      return;
    }
    const theme = ChartAdapter.theme(body);
    const chart = ChartAdapter.createChart(body, {
      type: "line",
      data: {
        labels: points.map((point) => point.label ?? point.key),
        datasets: spec.series.map((series, index) => {
          const color = seriesColor(series, index, theme);
          const fill = series.fill ?? (spec.series.length === 1 || series.key === "net");
          return {
            label: series.label,
            data: points.map((point) => Number(point.values[series.key] ?? 0)),
            borderColor: color,
            backgroundColor: colorWithAlpha(color, fill ? 0.18 : 0.08),
            pointBackgroundColor: color,
            pointBorderColor: color,
            pointRadius: series.radius ?? 3,
            pointHoverRadius: (series.radius ?? 3) + 2,
            borderWidth: series.key === "net" || spec.series.length === 1 ? 2.4 : 1.8,
            tension: 0.32,
            fill
          };
        })
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: spec.legend !== false },
          lifeosThresholds: {
            thresholds: (spec.thresholds ?? []).map((threshold) => ({ ...threshold, color: theme.red }))
          },
          tooltip: {
            callbacks: {
              label: (item: { dataIndex: number; datasetIndex: number; parsed: { y?: number | null } }) => {
                const point = points[item.dataIndex];
                const series = spec.series[item.datasetIndex];
                return spec.pointLabel?.(point, series) ?? `${series.label} ${spec.valueLabel(Number(item.parsed.y ?? 0))}`;
              }
            }
          }
        } as never,
        scales: {
          x: {
            ticks: {
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 7,
              callback: (_value, index) => shortAxisDate(points[index]?.label ?? points[index]?.key ?? "")
            }
          },
          y: {
            beginAtZero: spec.scale === "positive",
            ticks: { callback: (value) => spec.valueLabel(Number(value)) }
          }
        }
      }
    });
    if (!chart) {
      renderLineChartFallback(body, points, spec);
    }
  }

  static renderDualAxisLineChart(container: HTMLElement, spec: DualAxisLineChartSpec): HTMLElement {
    const points = spec.points.filter((point) => Number.isFinite(point.leftValue) || Number.isFinite(point.rightValue));
    const body = LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? points.length,
      detail: spec.detail,
      height: spec.height ?? 290,
      priority: spec.priority,
      className: spec.className
    });
    if (!points.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无趋势数据", spec.emptyDetail ?? "当前窗口内没有可绘制的趋势记录。");
      return body;
    }
    const theme = ChartAdapter.theme(body);
    const chart = ChartAdapter.createChart(body, {
      type: "line",
      data: {
        labels: points.map((point) => point.label ?? point.key),
        datasets: [
          {
            label: spec.leftAxis.label,
            data: points.map((point) => point.leftValue),
            yAxisID: "left",
            borderColor: theme.orange,
            backgroundColor: colorWithAlpha(theme.orange, 0.12),
            pointBackgroundColor: theme.orange,
            pointBorderColor: theme.orange,
            pointRadius: spec.leftAxis.radius ?? 4,
            tension: 0.3,
            fill: false
          },
          {
            label: spec.rightAxis.label,
            data: points.map((point) => point.rightValue),
            yAxisID: "right",
            borderColor: theme.purple,
            backgroundColor: colorWithAlpha(theme.purple, 0.12),
            pointBackgroundColor: theme.purple,
            pointBorderColor: theme.purple,
            pointRadius: spec.rightAxis.radius ?? 4,
            tension: 0.3,
            fill: false
          }
        ]
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: spec.legend !== false },
          tooltip: {
            callbacks: {
              label: (item) => {
                const point = points[item.dataIndex];
                const axis = item.datasetIndex === 0 ? "left" : "right";
                const axisSpec = axis === "left" ? spec.leftAxis : spec.rightAxis;
                const value = axis === "left" ? point.leftValue : point.rightValue;
                return spec.pointLabel?.(point, axis) ?? `${axisSpec.label} ${axisSpec.valueLabel(value)}`;
              }
            }
          }
        },
        scales: {
          x: {
            ticks: {
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 8,
              callback: (_value, index) => shortAxisDate(points[index]?.label ?? points[index]?.key ?? "")
            }
          },
          left: {
            position: "left",
            min: spec.leftAxis.domain?.min,
            max: spec.leftAxis.domain?.max,
            ticks: { callback: (value) => spec.leftAxis.valueLabel(Number(value)) }
          },
          right: {
            position: "right",
            min: spec.rightAxis.domain?.min,
            max: spec.rightAxis.domain?.max,
            grid: { drawOnChartArea: false },
            ticks: { callback: (value) => spec.rightAxis.valueLabel(Number(value)) }
          }
        }
      }
    });
    if (!chart) {
      renderDualAxisLineChartFallback(body, points, spec);
    }
    return body;
  }

  static renderHeatmapCell(container: HTMLElement, spec: HeatmapCellSpec): HTMLElement {
    const value = Number(spec.value ?? 0);
    const hasData = spec.hasData ?? value !== 0;
    const classes = [
      "lifeos-uicore-heatmap-cell",
      spec.className ?? "lifeos-heatmap-cell",
      hasData ? "has-data" : "",
      value < 0 ? "is-negative" : "",
      spec.empty ? "is-empty" : "",
      spec.outside ? "is-outside" : ""
    ].filter(Boolean).join(" ");
    const cell = container.createDiv({ cls: classes });
    if (spec.background) cell.style.background = spec.background;
    if (spec.title) cell.title = spec.title;
    const labels = Array.isArray(spec.label) ? spec.label : [spec.label];
    for (const label of labels) {
      cell.createDiv({ cls: spec.labelClassName ?? "lifeos-uicore-heatmap-cell-label", text: label });
    }
    if (hasData && spec.valueLabel) {
      cell.createDiv({ cls: spec.valueClassName ?? "lifeos-uicore-heatmap-cell-value", text: spec.valueLabel });
    }
    if (hasData && spec.onClick) cell.addEventListener("click", spec.onClick);
    return cell;
  }

  static renderGradientLegend(container: HTMLElement, items: GradientLegendItemSpec[], className?: string): HTMLElement {
    const legend = container.createDiv({ cls: `lifeos-uicore-gradient-legend ${className ?? ""}`.trim() });
    for (const itemSpec of items) {
      const item = legend.createDiv({ cls: `lifeos-uicore-gradient-legend-item ${itemSpec.className ?? ""}`.trim() });
      item.createDiv({ text: itemSpec.minValue ?? "0" });
      item.createDiv({ cls: `lifeos-uicore-gradient-legend-bar ${itemSpec.gradientClassName}` });
      item.createDiv({ text: `${itemSpec.label} ${itemSpec.maxValue}` });
    }
    return legend;
  }

  static renderRoster<T extends FilterableItem & Record<string, unknown>>(container: HTMLElement, spec: RosterSpec<T>): void {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.items.length,
      detail: "roster"
    });
    body.addClass("lifeos-uicore-roster");
    const filterHost = body.createDiv({ cls: "lifeos-roster-filter" });
    const listHost = body.createDiv({ cls: "lifeos-roster-list" });
    const renderRows = (visible: T[]) => renderRosterRows(listHost, visible, spec);
    ViewKit.renderFilterBar(filterHost, spec.items, (visible) => renderRows(visible as T[]), {
      matchMode: spec.filters?.matchMode === "or" ? "or" : "and"
    }, {
      placeholder: spec.placeholder,
      storageKey: spec.storageKey,
      emitInitial: true,
      sortFields: spec.sort,
      maxFacetChips: facetMaxVisible(spec.filters),
      facetPolicy: {
        tags: spec.filters?.tags !== false && spec.filters?.tags?.enabled !== false,
        links: spec.filters?.links !== false && spec.filters?.links?.enabled !== false,
        maxVisible: facetMaxVisible(spec.filters),
        excludeValues: [
          ...facetExcludeValues(spec.filters?.tags),
          ...facetExcludeValues(spec.filters?.links)
        ],
        excludePathLike: facetExcludePathLike(spec.filters)
      }
    });
  }
}

function renderRosterRows<T extends FilterableItem & Record<string, unknown>>(container: HTMLElement, rows: T[], spec: RosterSpec<T>): void {
  container.empty();
  const tableHost = container.createDiv({ cls: "lifeos-roster-table" });
  ViewKit.renderDataTable(tableHost, { kind: "uicore.roster", generatedAt: Date.now(), source: "query", items: rows }, spec.columns, {
    app: spec.app,
    source: (item) => rosterSource(item, spec)
  });
  const cards = container.createDiv({ cls: "lifeos-roster-cards" });
  if (!rows.length) {
    ViewKit.renderEmptyState(cards, "暂无数据", "当前筛选条件下没有可显示的记录。");
    return;
  }
  ViewKit.renderProgressiveList(cards, {
    items: rows,
    pageSize: spec.pageSize ?? 20,
    label: spec.title,
    listClass: "lifeos-roster-card-list",
    renderItem: (list, item) => renderMobileCard(list, item, spec.mobileCard, spec.app, rosterSource(item, spec))
  });
}

function renderMobileCard<T extends Record<string, unknown>>(
  container: HTMLElement,
  item: T,
  spec: MobileCardSpec<T>,
  app?: App,
  source?: { sourcePath?: string; line?: number }
): void {
  const card = container.createDiv({ cls: "lifeos-roster-card" });
  if (app && source?.sourcePath) {
    ViewKit.bindSourceOpen(app, card, { sourcePath: source.sourcePath, line: source.line });
  }
  card.createDiv({ cls: "lifeos-roster-card-title", text: spec.title(item) });
  const subtitle = spec.subtitle?.(item);
  if (subtitle) card.createDiv({ cls: "lifeos-roster-card-subtitle", text: subtitle });
  if (spec.stats?.length) {
    const stats = card.createDiv({ cls: "lifeos-roster-card-stats" });
    for (const stat of spec.stats) {
      const row = stats.createDiv({ cls: "lifeos-roster-card-stat" });
      row.createDiv({ cls: "lifeos-roster-card-stat-label", text: stat.label });
      row.createDiv({ cls: "lifeos-roster-card-stat-value", text: stat.value(item) });
    }
  }
}

function rosterSource<T extends FilterableItem & Record<string, unknown>>(item: T, spec: RosterSpec<T>): { sourcePath?: string; line?: number } | undefined {
  const sourcePath = spec.sourcePath?.(item) ?? spec.mobileCard.sourcePath?.(item) ?? stringValue(item.sourcePath);
  if (!sourcePath) return undefined;
  const line = spec.sourceLine?.(item) ?? spec.mobileCard.sourceLine?.(item) ?? numberValue(item.line);
  return { sourcePath, line };
}

function stringValue(value: unknown): string | undefined {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function facetMaxVisible(policy: FacetPolicy | undefined): number | undefined {
  const tags = facetConfig(policy?.tags)?.maxVisible;
  const links = facetConfig(policy?.links)?.maxVisible;
  return tags ?? links;
}

function facetExcludeValues(value: FacetPolicy["tags"] | FacetPolicy["links"]): string[] {
  return facetConfig(value)?.excludeValues ?? [];
}

function facetExcludePathLike(policy: FacetPolicy | undefined): boolean {
  const tagPolicy = facetConfig(policy?.tags)?.excludePathLike;
  const linkPolicy = facetConfig(policy?.links)?.excludePathLike;
  return tagPolicy === true || linkPolicy === true;
}

function facetConfig(value: FacetPolicy["tags"] | FacetPolicy["links"] | undefined): Exclude<FacetPolicy["tags"], false> | undefined {
  return value && typeof value === "object" ? value : undefined;
}

function addClasses(element: HTMLElement, ...values: Array<string | null | undefined>): void {
  for (const value of values) {
    for (const token of String(value ?? "").split(/\s+/).filter(Boolean)) {
      element.addClass(token);
    }
  }
}

function renderDivergingBarFallback(container: HTMLElement, rows: DivergingBarDatum[], valueLabel: (value: number) => string): void {
  const list = container.createDiv({ cls: "lifeos-cost-trend-fallback lifeos-uicore-chart-fallback" });
  for (const row of rows) list.createDiv({ text: `${row.label} ${valueLabel(row.value)}${row.meta ? ` · ${row.meta}` : ""}` });
}

function renderLineChartFallback(container: HTMLElement, points: LineChartPoint[], spec: LineChartSpec): void {
  const list = container.createDiv({ cls: "lifeos-cost-trend-fallback lifeos-uicore-chart-fallback" });
  for (const point of points) {
    const values = spec.series
      .map((series) => `${series.label} ${spec.valueLabel(Number(point.values[series.key] ?? 0))}`)
      .join(" · ");
    list.createDiv({ text: `${point.label ?? point.key} ${values}` });
  }
  if (spec.legend !== false) renderLineChartLegend(container, spec.series);
}

function renderLineChartLegend(container: HTMLElement, series: LineChartSeries[]): void {
  const legend = container.createDiv({ cls: "lifeos-finance-legend" });
  for (const itemSpec of series) {
    const item = legend.createDiv({ cls: `lifeos-finance-legend-item is-${itemSpec.key}` });
    item.createDiv({ cls: "lifeos-finance-legend-line" });
    item.createDiv({ text: itemSpec.label });
  }
}

function renderDualAxisLineChartFallback(container: HTMLElement, points: DualAxisLineChartPoint[], spec: DualAxisLineChartSpec): void {
  const list = container.createDiv({ cls: "lifeos-cost-trend-fallback lifeos-uicore-chart-fallback" });
  for (const point of points.slice(-60)) {
    list.createDiv({
      text: `${point.label ?? point.key} ${spec.leftAxis.label} ${spec.leftAxis.valueLabel(point.leftValue)} · ${spec.rightAxis.label} ${spec.rightAxis.valueLabel(point.rightValue)}`
    });
  }
  if (spec.legend !== false) renderDualAxisLegend(container, spec);
}

function renderDualAxisLegend(container: HTMLElement, spec: DualAxisLineChartSpec): void {
  const legend = container.createDiv({ cls: "lifeos-finance-legend lifeos-dual-axis-legend" });
  const left = legend.createDiv({ cls: "lifeos-finance-legend-item is-left" });
  left.createDiv({ cls: "lifeos-finance-legend-line" });
  left.createDiv({ text: spec.leftAxis.label });
  const right = legend.createDiv({ cls: "lifeos-finance-legend-item is-right" });
  right.createDiv({ cls: "lifeos-finance-legend-line" });
  right.createDiv({ text: spec.rightAxis.label });
}

function seriesColor(series: LineChartSeries, index: number, theme: ReturnType<typeof ChartAdapter.theme>): string {
  const marker = `${series.key} ${series.className ?? ""} ${series.pointClassName ?? ""}`.toLowerCase();
  if (marker.includes("income")) return theme.green;
  if (marker.includes("expense")) return theme.red;
  if (marker.includes("net") || marker.includes("balance")) return theme.blue;
  return [theme.blue, theme.green, theme.red, theme.orange, theme.purple][index % 5];
}

function shortAxisDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[2]}-${match[3]}` : value;
}
