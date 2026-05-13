import type { App } from "obsidian";
import type { LifeOSConsumers } from "../consumer/consumers";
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
    if (!canRenderSvg()) {
      renderDivergingBarFallback(body, rows, spec.valueLabel);
      return;
    }

    const svg = document.createElementNS(SVG_NS, "svg");
    const width = 760;
    const rowHeight = 28;
    const height = 44 + rows.length * rowHeight;
    const axisX = 300;
    const maxValue = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
    svg.setAttribute("class", spec.className ?? "lifeos-finance-chart");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", spec.title);
    svg.appendChild(svgLine(axisX, 18, axisX, height - 14, { class: "lifeos-finance-axis" }));
    rows.forEach((row, index) => {
      const y = 32 + index * rowHeight;
      const positive = row.value >= 0;
      const barWidth = Math.max(4, (Math.abs(row.value) / maxValue) * 390);
      const x = positive ? axisX : axisX - barWidth;
      svg.appendChild(svgText(axisX - 10, y + 5, truncateLabel(row.label, 24), {
        class: "lifeos-finance-label",
        "text-anchor": "end"
      }));
      const bar = document.createElementNS(SVG_NS, "rect");
      bar.setAttribute("class", `lifeos-finance-bar ${positive ? "is-income" : "is-expense"}`);
      bar.setAttribute("x", String(x));
      bar.setAttribute("y", String(y - 10));
      bar.setAttribute("width", String(barWidth));
      bar.setAttribute("height", "18");
      bar.setAttribute("rx", "3");
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = [row.label, spec.valueLabel(row.value), row.meta].filter(Boolean).join(" · ");
      bar.appendChild(title);
      if (row.target && spec.onOpenTarget) {
        bar.setAttribute("tabindex", "0");
        bar.setAttribute("role", "button");
        bar.addEventListener("click", () => spec.onOpenTarget?.(row));
      }
      svg.appendChild(bar);
      svg.appendChild(svgText(positive ? x + barWidth + 8 : x - 8, y + 5, spec.valueLabel(row.value), {
        class: `lifeos-finance-value ${positive ? "is-income" : "is-expense"}`,
        "text-anchor": positive ? "start" : "end"
      }));
    });
    body.appendChild(svg);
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
    if (!canRenderSvg()) {
      renderLineChartFallback(body, points, spec);
      return;
    }

    const width = 760;
    const height = 260;
    const padding = { left: 56, right: 24, top: 22, bottom: 36 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const allValues = points.flatMap((point) => spec.series.map((series) => Number(point.values[series.key] ?? 0)));
    const scale = spec.scale ?? "diverging";
    const maxValue = Math.max(1, ...allValues.map((value) => scale === "positive" ? value : Math.abs(value)));
    const x = (index: number) => padding.left + (index / Math.max(1, points.length - 1)) * chartWidth;
    const y = (value: number) => scale === "positive"
      ? padding.top + ((maxValue - Math.max(0, value)) / maxValue) * chartHeight
      : padding.top + ((maxValue - value) / (maxValue * 2)) * chartHeight;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", spec.svgClassName ?? "lifeos-finance-trend-svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", spec.title);
    const axisValues = scale === "positive" ? [0, maxValue / 2, maxValue] : [-maxValue, 0, maxValue];
    for (const value of axisValues) {
      const lineY = y(value);
      svg.appendChild(svgLine(padding.left, lineY, width - padding.right, lineY, {
        class: spec.gridLineClassName?.(value) ?? (value === 0 ? "lifeos-finance-gridline is-zero" : "lifeos-finance-gridline")
      }));
      svg.appendChild(svgText(padding.left - 8, lineY + 4, spec.valueLabel(value), {
        class: spec.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "end"
      }));
    }
    for (const series of spec.series) {
      const line = points
        .map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(Number(point.values[series.key] ?? 0)).toFixed(1)}`)
        .join(" ");
      svg.appendChild(svgPath(line, { class: series.className ?? `lifeos-finance-trend-line is-${series.key}` }));
      points.forEach((point, index) => {
        const value = Number(point.values[series.key] ?? 0);
        const circle = svgCircle(x(index), y(value), series.radius ?? (series.key === "net" ? 4 : 3), {
          class: series.pointClassName ?? `lifeos-finance-trend-point is-${series.key}`
        });
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = spec.pointLabel?.(point, series) ?? `${point.label ?? point.key} ${series.label} ${spec.valueLabel(value)}`;
        circle.appendChild(title);
        svg.appendChild(circle);
      });
    }
    const labelEvery = Math.max(1, Math.ceil(points.length / 6));
    points.forEach((point, index) => {
      if (index % labelEvery !== 0 && index !== points.length - 1) return;
      svg.appendChild(svgText(x(index), height - 10, (point.label ?? point.key).slice(5), {
        class: spec.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "middle"
      }));
    });
    body.appendChild(svg);
    if (spec.legend !== false) renderLineChartLegend(body, spec.series);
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
    if (!canRenderSvg()) {
      renderDualAxisLineChartFallback(body, points, spec);
      return body;
    }

    const width = 760;
    const height = 260;
    const padding = { left: 52, right: 58, top: 22, bottom: 38 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const leftDomain = spec.leftAxis.domain ?? symmetricDomain(points.map((point) => point.leftValue));
    const rightDomain = spec.rightAxis.domain ?? symmetricDomain(points.map((point) => point.rightValue));
    const x = (index: number) => padding.left + (points.length <= 1 ? 0.5 : index / (points.length - 1)) * chartWidth;
    const y = (value: number, domain: { min: number; max: number }) => {
      const span = Math.max(1, domain.max - domain.min);
      return padding.top + ((domain.max - value) / span) * chartHeight;
    };
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", spec.svgClassName ?? "lifeos-dual-axis-line-svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", spec.title);

    for (const value of spec.leftAxis.ticks ?? [leftDomain.min, 0, leftDomain.max]) {
      const lineY = y(value, leftDomain);
      svg.appendChild(svgLine(padding.left, lineY, width - padding.right, lineY, {
        class: spec.gridLineClassName?.(value) ?? (value === 0 ? "lifeos-finance-gridline is-zero" : "lifeos-finance-gridline")
      }));
      svg.appendChild(svgText(padding.left - 10, lineY + 4, spec.leftAxis.valueLabel(value), {
        class: spec.leftAxis.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "end"
      }));
    }
    for (const value of spec.rightAxis.ticks ?? [rightDomain.min, 0, rightDomain.max]) {
      const lineY = y(value, rightDomain);
      svg.appendChild(svgText(width - padding.right + 8, lineY + 4, spec.rightAxis.valueLabel(value), {
        class: spec.rightAxis.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "start"
      }));
    }

    const labelEvery = Math.max(1, Math.floor(points.length / 8));
    points.forEach((point, index) => {
      if (index % labelEvery !== 0 && index !== points.length - 1) return;
      svg.appendChild(svgText(x(index), height - 12, (point.label ?? point.key).slice(5), {
        class: spec.leftAxis.axisLabelClassName ?? "lifeos-finance-axis-label",
        "text-anchor": "middle"
      }));
    });
    const pathFor = (axis: "left" | "right") => points
      .map((point, index) => {
        const value = axis === "left" ? point.leftValue : point.rightValue;
        const domain = axis === "left" ? leftDomain : rightDomain;
        return `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(value, domain).toFixed(1)}`;
      })
      .join(" ");
    svg.appendChild(svgPath(pathFor("left"), {
      class: spec.leftAxis.lineClassName ?? "lifeos-dual-axis-line is-left"
    }));
    svg.appendChild(svgPath(pathFor("right"), {
      class: spec.rightAxis.lineClassName ?? "lifeos-dual-axis-line is-right"
    }));
    points.forEach((point, index) => {
      for (const axis of ["left", "right"] as const) {
        const axisSpec = axis === "left" ? spec.leftAxis : spec.rightAxis;
        const domain = axis === "left" ? leftDomain : rightDomain;
        const value = axis === "left" ? point.leftValue : point.rightValue;
        const circle = svgCircle(x(index), y(value, domain), axisSpec.radius ?? 4, {
          class: axisSpec.pointClassName ?? `lifeos-dual-axis-point is-${axis}`
        });
        const title = document.createElementNS(SVG_NS, "title");
        title.textContent = spec.pointLabel?.(point, axis) ?? `${point.label ?? point.key} ${axisSpec.label} ${axisSpec.valueLabel(value)}`;
        circle.appendChild(title);
        svg.appendChild(circle);
      }
    });
    body.appendChild(svg);
    if (spec.legend !== false) renderDualAxisLegend(body, spec);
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

const SVG_NS = "http://www.w3.org/2000/svg";

function canRenderSvg(): boolean {
  return typeof document !== "undefined" && typeof document.createElementNS === "function";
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

function symmetricDomain(values: number[]): { min: number; max: number } {
  const maxAbs = Math.max(1, ...values.filter(Number.isFinite).map((value) => Math.abs(value)));
  return { min: -maxAbs, max: maxAbs };
}

function svgLine(x1: number, y1: number, x2: number, y2: number, attrs: Record<string, string>): SVGLineElement {
  const line = document.createElementNS(SVG_NS, "line") as SVGLineElement;
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  applySvgAttrs(line, attrs);
  return line;
}

function svgPath(d: string, attrs: Record<string, string>): SVGPathElement {
  const path = document.createElementNS(SVG_NS, "path") as SVGPathElement;
  path.setAttribute("d", d);
  applySvgAttrs(path, attrs);
  return path;
}

function svgCircle(cx: number, cy: number, r: number, attrs: Record<string, string>): SVGCircleElement {
  const circle = document.createElementNS(SVG_NS, "circle") as SVGCircleElement;
  circle.setAttribute("cx", String(cx));
  circle.setAttribute("cy", String(cy));
  circle.setAttribute("r", String(r));
  applySvgAttrs(circle, attrs);
  return circle;
}

function svgText(x: number, y: number, text: string, attrs: Record<string, string>): SVGTextElement {
  const node = document.createElementNS(SVG_NS, "text") as SVGTextElement;
  node.setAttribute("x", String(x));
  node.setAttribute("y", String(y));
  node.setAttribute("font-size", "11");
  node.textContent = text;
  applySvgAttrs(node, attrs);
  return node;
}

function applySvgAttrs(node: SVGElement, attrs: Record<string, string>): void {
  for (const [key, value] of Object.entries(attrs)) {
    if (value) node.setAttribute(key, value);
  }
}

function truncateLabel(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, Math.max(1, max - 1))}...` : value;
}
