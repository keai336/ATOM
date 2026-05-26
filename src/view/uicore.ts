import type { App } from "obsidian";
import type { LifeOSConsumers } from "../consumer/consumers";
import type { AtomRecord, DisplayPart, LifeOSDataset } from "../types";
import { ChartAdapter, colorWithAlpha } from "./chart-adapter";
import type { FilterableItem } from "./filter-bar";
import {
  type FilterSortOption,
  type TableColumn,
  ViewKit,
  type DataTableOptions,
  type RankListOptions,
  type HorizontalBarSummaryOptions,
  type DebugPanelOptions,
  type TransactionListOptions,
  type RecordListOptions,
  type ProgressiveListOptions,
  type ProgressiveListHandle,
  type RankListRow,
  type HorizontalBarSummaryRow,
  formatMoney,
  formatSignedNumber
} from "./view-kit";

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

export interface DisplaySpec {
  app?: App;
  parts?: DisplayPart[];
  text?: string;
  sourcePath?: string;
  line?: number;
  className?: string;
}

export interface OpenableTextSpec {
  app?: App;
  text: string;
  sourcePath?: string;
  line?: number;
  className?: string;
  title?: string;
}

export interface TimelineItemView {
  title?: string;
  displayParts?: DisplayPart[];
  date?: string | number | Date;
  meta?: string;
  amount?: number;
  time?: number;
  emotion?: number;
  sourcePath?: string;
  line?: number;
  occurredAt?: number;
  evidence?: Array<string | Pick<AtomRecord, "sourcePath" | "line" | "occurredAt">>;
}

export interface TimelineSpec<T> {
  app: App;
  title: string;
  items: T[];
  detail?: string;
  count?: number;
  pageSize?: number;
  emptyTitle?: string;
  emptyDetail?: string;
  className?: string;
  listClass?: string;
  actionLabel?: string;
  onAction?: () => void;
  item: (item: T) => TimelineItemView;
}

export interface ListItemView {
  title: string;
  meta?: string | string[];
  value?: string;
  sourcePath?: string;
  line?: number;
  className?: string;
}

export interface ListViewSpec<T> {
  app?: App;
  title: string;
  items: T[];
  count?: number;
  detail?: string;
  className?: string;
  listClass?: string;
  pageSize?: number;
  autoLoad?: boolean;
  bounded?: boolean;
  emptyTitle?: string;
  emptyDetail?: string;
  actionLabel?: string;
  onAction?: () => void;
  item: (item: T, index: number) => ListItemView;
}

export interface CompassListSpec<T> {
  items: T[];
  label: string;
  pageSize?: number;
  autoLoad?: boolean;
  className?: string;
  listClass?: string;
  emptyTitle?: string;
  emptyDetail?: string;
  renderItem: (list: HTMLElement, item: T, index: number) => void;
}

export interface RecordListSpec<T> {
  app?: App;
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
  displayParts?: (item: T) => DisplayPart[] | undefined;
  displayText: (item: T) => string;
  date?: (item: T) => string;
  tags?: (item: T) => string[];
  amount?: (item: T) => number | undefined;
  amountLabel?: (value: number, item: T) => string;
  amountClass?: (value: number, item: T) => string;
  source?: (item: T) => Pick<AtomRecord, "sourcePath" | "line" | "occurredAt"> | undefined;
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

export interface DoughnutChartDatum {
  label: string;
  value: number;
  meta?: string;
  target?: string;
  line?: number;
  path?: string[];
}

export interface DoughnutChartSpec extends ChartSpec {
  rows: DoughnutChartDatum[];
  valueLabel: (value: number) => string;
  emptyTitle?: string;
  emptyDetail?: string;
  onSelect?: (row: DoughnutChartDatum) => void;
  legend?: boolean;
  svgClassName?: string;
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
  hitRadius?: number;
  tension?: number;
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
  pointLabel?: (point: LineChartPoint, series: LineChartSeries) => string | string[];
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

export interface CalendarHeatmapDay {
  day: string;
  count: number;
  totalTime: number;
  net: number;
  value?: number;
  items?: CalendarHeatmapItem[];
}

export interface CalendarHeatmapItem {
  sourcePath?: string;
  line?: number;
  displayText?: string;
  cleanText?: string;
  text?: string;
  amount?: number;
  time?: number;
  seriesValue?: number;
}

export interface CalendarHeatmapSingleSeriesSpec {
  label: string;
  value: (day: CalendarHeatmapDay) => number;
  valueLabel: (value: number) => string;
  cellValueLabel?: (value: number) => string;
  itemValue?: (item: CalendarHeatmapItem) => number;
  tone?: "diverging" | "intensity";
}

export interface CalendarHeatmapSpec extends ChartSpec {
  app: App;
  days: CalendarHeatmapDay[];
  initialScope?: "month" | "week" | "year";
  initialGrain?: "day" | "week" | "month";
  initialMode?: "all" | "net" | "time";
  singleSeries?: CalendarHeatmapSingleSeriesSpec;
  emptyTitle?: string;
  emptyDetail?: string;
  sourceForDay?: (day: CalendarHeatmapDay, series: "net" | "time") => { sourcePath?: string; line?: number } | undefined;
  onDaySelect?: (day: CalendarHeatmapDay) => void;
  onViewChange?: (view: CalendarHeatmapViewState) => void;
}

export interface CalendarHeatmapViewState {
  scope: "month" | "week" | "year";
  grain: "day" | "week" | "month";
  mode: "all" | "net" | "time";
  period: { start: Date; end: Date };
  visibleDays: CalendarHeatmapDay[];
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
  refreshCurrentFile?: () => Promise<void>;
  ui: typeof LifeOSUICore;
  container: HTMLElement;
  params: Record<string, string>;
  openSource: (path: string, line?: number) => Promise<void>;
}

export class LifeOSUICore {
  static renderDisplay(container: HTMLElement, spec: DisplaySpec): HTMLElement {
    addClasses(container, spec.className);
    ViewKit.renderDisplayParts(spec.app ?? null, container, spec.parts ?? [], spec.text ?? "");
    if (spec.app && spec.sourcePath) ViewKit.bindSourceOpen(spec.app, container, { sourcePath: spec.sourcePath, line: spec.line });
    return container;
  }

  static renderOpenableText(container: HTMLElement, spec: OpenableTextSpec): HTMLElement {
    const element = container.createEl(spec.sourcePath ? "a" : "span", {
      cls: spec.className,
      text: spec.text,
      attr: spec.sourcePath ? { href: spec.sourcePath, "data-href": spec.sourcePath, title: spec.title ?? spec.sourcePath } : undefined
    });
    if (spec.app && spec.sourcePath) ViewKit.bindSourceOpen(spec.app, element, { sourcePath: spec.sourcePath, line: spec.line });
    return element;
  }

  static renderSourceRef(app: App, container: HTMLElement, item: Pick<AtomRecord, "sourcePath" | "line" | "occurredAt">): void {
    ViewKit.renderSourceRef(app, container, item);
  }

  static async renderPageStack(container: HTMLElement, spec: PageStackSpec): Promise<void> {
    const stack = container.createDiv({ cls: `atom-uicore-page-stack ${spec.className ?? ""}`.trim() });
    for (const module of spec.modules) {
      const priority = module.priority ?? "secondary";
      const classes = ["atom-uicore-layout-module", `is-${priority}`, module.className].filter(Boolean).join(" ");
      const host = stack.createDiv({ cls: classes });
      if (module.key) host.dataset.atomModule = module.key;
      if (module.title) host.createDiv({ cls: "atom-uicore-layout-title", text: module.title });
      await module.render(host);
    }
  }

  static renderTimeline(app: App, container: HTMLElement, atoms: AtomRecord[], pageSize?: number): void;
  static renderTimeline<T>(container: HTMLElement, spec: TimelineSpec<T>): void;
  static renderTimeline<T>(
    appOrContainer: App | HTMLElement,
    containerOrSpec: HTMLElement | TimelineSpec<T>,
    atoms?: AtomRecord[],
    pageSize?: number
  ): void {
    const isObsidianApp = (val: any): val is App => val && typeof val === "object" && "workspace" in val;
    if (isObsidianApp(appOrContainer)) {
      const app = appOrContainer;
      const container = containerOrSpec as HTMLElement;
      const ordered = sortAtomsByRecent(atoms || []);
      const timeline = container.createDiv({ cls: "atom-timeline" });
      ViewKit.renderProgressiveList(container, {
        items: ordered,
        pageSize: pageSize ?? 50,
        label: "时间线",
        list: timeline,
        autoLoad: true,
        emptyText: "暂无事件",
        emptyDetail: "当前筛选条件下没有可展示的事件。",
        renderItem: (list, atom) => {
          const item = list.createDiv({ cls: "atom-timeline-item" });
          ViewKit.bindSourceOpen(app, item, atom);
          item.createDiv({ cls: "atom-timeline-date", text: atom.occurredAt ? formatShortDate(atom.occurredAt) : pathShortDate(atom.sourcePath) });
          const text = item.createDiv({ cls: "atom-timeline-text" });
          ViewKit.renderDisplayParts(app, text, atom.displayParts, atom.displayText);
          const evidence = item.createDiv({ cls: "atom-timeline-evidence" });
          ViewKit.renderSourceRef(app, evidence, atom);
        }
      });
    } else {
      const container = appOrContainer as HTMLElement;
      const spec = containerOrSpec as TimelineSpec<T>;
      const body = ViewKit.renderModuleShell(container, {
        title: spec.title,
        count: spec.count ?? spec.items.length,
        detail: spec.detail,
        actionLabel: spec.actionLabel,
        onAction: spec.onAction
      });
      addClasses(body, "atom-uicore-timeline", "atom-uicore-bounded-list", spec.className);
      const timeline = body.createDiv({ cls: spec.listClass ?? "atom-timeline" });
      ViewKit.renderProgressiveList(body, {
        items: spec.items,
        pageSize: spec.pageSize ?? 50,
        label: spec.title,
        list: timeline,
        autoLoad: true,
        emptyText: spec.emptyTitle ?? "暂无事件",
        emptyDetail: spec.emptyDetail ?? "当前筛选条件下没有可展示的事件。",
        renderItem: (list, item) => renderTimelineItem(list, spec.app, spec.item(item))
      });
    }
  }

  static renderDataTable<T extends Record<string, unknown> = Record<string, unknown>>(
    container: HTMLElement,
    dataset: LifeOSDataset<T>,
    columns: Array<string | TableColumn>,
    options: DataTableOptions<T> = {}
  ): void {
    if (!dataset.items.length) {
      ViewKit.renderEmptyState(container, "暂无数据", "请先执行 atom: rebuild index，或检查页面 Frontmatter supertag 与记录链接。");
      return;
    }
    const normalized = columns.map((column) => typeof column === "string" ? { key: column, label: column } : column);
    const table = container.createEl("table", { cls: "atom-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const column of normalized) head.createEl("th", { text: column.label });
    const body = table.createEl("tbody");
    for (const item of dataset.items) {
      const row = body.createEl("tr");
      const source = options.source?.(item);
      if (options.app && source?.sourcePath) {
        ViewKit.bindSourceOpen(options.app, row, source);
      }
      for (const column of normalized) {
        const value = column.format ? column.format(item[column.key], item) : String(item[column.key] ?? "");
        const cell = row.createEl("td", { cls: column.numeric ? "atom-number" : undefined });
        if (options.app && source?.sourcePath && isPrimaryLinkColumn(column.key)) {
          const target = source.sourcePath;
          const link = cell.createEl("a", {
            cls: "internal-link atom-table-link",
            text: value,
            attr: { "data-href": target, href: target }
          });
          link.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            void options.app?.workspace.openLinkText(target, target, false, { eState: { line: source.line } });
          });
        } else {
          cell.textContent = value;
        }
      }
    }
  }

  static renderObjectCards(container: HTMLElement, items: Record<string, unknown>[], options: {
    titleKey?: string;
    subtitle?: (item: Record<string, unknown>) => string;
    stats?: Array<{ key: string; label: string; format?: (value: unknown, item: Record<string, unknown>) => string }>;
  } = {}): void {
    if (!items.length) {
      ViewKit.renderEmptyState(container, "暂无对象", "索引里还没有可展示的对象。");
      return;
    }
    const grid = container.createDiv({ cls: "atom-card-grid" });
    for (const item of items) {
      const card = grid.createDiv({ cls: "atom-object-card" });
      card.createDiv({ cls: "atom-object-title", text: String(item[options.titleKey ?? "name"] ?? "未命名") });
      const subtitle = options.subtitle?.(item);
      if (subtitle) card.createDiv({ cls: "atom-object-subtitle", text: subtitle });
      if (options.stats?.length) {
        const stats = card.createDiv({ cls: "atom-object-stats" });
        for (const stat of options.stats) {
          const statNode = stats.createDiv({ cls: "atom-object-stat" });
          statNode.createDiv({ cls: "atom-object-stat-value", text: stat.format ? stat.format(item[stat.key], item) : String(item[stat.key] ?? "") });
          statNode.createDiv({ cls: "atom-object-stat-label", text: stat.label });
        }
      }
    }
  }

  static renderRankList(container: HTMLElement, options: RankListOptions): void {
    const rows = Array.isArray(options.rows) ? options.rows : [];
    addClasses(container, "atom-uicore-bounded-list", options.className);
    if (!rows.length) {
      ViewKit.renderEmptyState(container, options.emptyText ?? "暂无排行", options.emptyDetail ?? "当前数据集中没有可排行的记录。");
      return;
    }
    const maxAbsValue = Math.max(1, ...rows.map((row) => Math.abs(rankValue(row))));
    const list = container.createDiv({ cls: options.listClass ?? "atom-rank-list" });
    ViewKit.renderProgressiveList(container, {
      items: rows,
      pageSize: options.pageSize ?? 20,
      label: options.label ?? "排行",
      list,
      autoLoad: options.autoLoad ?? true,
      renderItem: (target, row, index) => {
        renderRankListRow(target, row, index, options, maxAbsValue);
      }
    });
  }

  static renderHorizontalBarSummary(container: HTMLElement, options: HorizontalBarSummaryOptions): void {
    const rows = (Array.isArray(options.rows) ? options.rows : [])
      .filter((row) => Number.isFinite(row.value))
      .slice(0, options.maxRows ?? 12);
    if (!rows.length) {
      ViewKit.renderEmptyState(container, options.emptyText ?? "暂无分布数据", options.emptyDetail ?? "当前集合没有可绘制的统计数据。");
      return;
    }

    const summary = container.createDiv({ cls: `atom-horizontal-bar-summary ${options.className ?? ""}`.trim() });
    for (const row of rows) {
      const item = summary.createDiv({ cls: `atom-horizontal-bar-row ${row.className ?? ""}`.trim() });
      item.createDiv({ cls: "atom-horizontal-bar-label", text: row.label });
      if (row.meta) item.createDiv({ cls: "atom-horizontal-bar-meta", text: row.meta });
      item.createDiv({ cls: "atom-horizontal-bar-value", text: options.valueLabel?.(row.value, row) ?? formatSignedNumber(row.value) });
      const track = item.createDiv({
        cls: "atom-microbar-track",
        attr: { "aria-label": `${row.label} ${options.valueLabel?.(row.value, row) ?? formatSignedNumber(row.value)}` }
      });
      const fill = track.createDiv({ cls: `atom-microbar-fill ${microbarClassName(row)}`.trim() });
      fill.style.width = `${horizontalBarPercent(row.value, rows)}%`;
      fill.setAttribute("data-value", String(row.value));
    }
  }

  static renderDebugPanel(container: HTMLElement, options: DebugPanelOptions = {}): void {
    const rows = options.rows?.length ? [...options.rows] : defaultDebugRows(options.dataset, options.interaction);
    const body = ViewKit.renderModuleShell(container, {
      title: options.title ?? "Debug",
      count: rows.length,
      detail: "诊断信息"
    });
    body.addClass("atom-debug-body");
    for (const [key, value] of rows) {
      const row = body.createDiv({ cls: "atom-debug-row" });
      row.createDiv({ cls: "atom-debug-key", text: String(key) });
      row.createDiv({ cls: "atom-debug-value", text: sanitizeDebugValue(formatDebugValue(value)) });
    }
  }

  static renderTransactionList(
    app: App,
    container: HTMLElement,
    atoms: AtomRecord[],
    pageSize = 50,
    options: TransactionListOptions = {}
  ): void {
    const ordered = sortAtomsByRecent(atoms);
    LifeOSUICore.renderRecordList(container, {
      app,
      items: ordered,
      pageSize,
      label: "交易",
      emptyTitle: "暂无交易",
      emptyDetail: "当前对象还没有关联到账单原子。",
      displayParts: (atom) => atom.displayParts,
      displayText: (atom) => atom.displayText,
      date: (atom) => atom.occurredAt ? formatDate(atom.occurredAt) : pathDate(atom.sourcePath),
      tags: (atom) => options.showTags === false ? [] : transactionDisplayTags(atom, options),
      amount: (atom) => Number(atom.value.amount ?? 0),
      source: (atom) => atom
    });
  }

  static renderProgressiveRows<T>(
    container: HTMLElement,
    rows: T[],
    renderRow: (row: T) => void,
    options: { pageSize?: number; label?: string } = {}
  ): void {
    const pageSize = Math.max(1, Number(options.pageSize ?? 50) || 50);
    let rendered = 0;
    const footer = rows.length > pageSize ? container.createDiv({ cls: "atom-progressive-footer" }) : null;
    const status = footer?.createDiv({ cls: "atom-progressive-status" });
    const button = footer?.createEl("button", { cls: "atom-progressive-button", text: "加载更多" });

    const renderNext = () => {
      const next = rows.slice(rendered, rendered + pageSize);
      for (const row of next) renderRow(row);
      rendered += next.length;
      if (status) status.textContent = `${options.label ?? "列表"} ${Math.min(rendered, rows.length)} / ${rows.length}`;
      if (button && rendered >= rows.length) button.style.display = "none";
    };

    button?.addEventListener("click", renderNext);
    renderNext();
  }

  static renderProgressiveList<T>(container: HTMLElement, options: ProgressiveListOptions<T>): ProgressiveListHandle {
    const rows = Array.isArray(options.items) ? options.items : [];
    const pageSize = Math.max(1, Number(options.pageSize ?? 50) || 50);
    const list = options.list ?? container.createDiv({ cls: options.listClass ?? "atom-progressive-list" });
    let rendered = 0;

    if (!rows.length) {
      ViewKit.renderEmptyState(list, options.emptyText ?? "暂无记录", options.emptyDetail ?? "当前列表没有可展示的记录。");
      return { renderNext: () => undefined, shown: () => 0, total: 0 };
    }

    const footerContainer = options.footerHost ?? container;
    const footer = rows.length > pageSize ? footerContainer.createDiv({ cls: `atom-progressive-footer${options.autoLoad ? " is-auto" : ""}` }) : null;
    const status = footer?.createDiv({ cls: "atom-progressive-status" });
    const sentinel = options.autoLoad ? footer?.createDiv({ cls: "atom-progressive-sentinel" }) : null;
    const supportsAutoLoad = options.autoLoad && typeof IntersectionObserver !== "undefined";
    const button = footer && (!options.autoLoad || !supportsAutoLoad)
      ? footer.createEl("button", { cls: "atom-progressive-button", text: "加载更多" })
      : null;

    const renderNext = () => {
      const next = rows.slice(rendered, rendered + pageSize);
      next.forEach((row, offset) => options.renderItem(list, row, rendered + offset));
      rendered += next.length;
      if (status) status.textContent = `${options.label ?? "列表"} ${Math.min(rendered, rows.length)} / ${rows.length}`;
      if (button && rendered >= rows.length) button.style.display = "none";
      if (sentinel && rendered >= rows.length) sentinel.remove();
    };

    button?.addEventListener("click", renderNext);
    renderNext();
    if (sentinel && supportsAutoLoad) {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting) && rendered < rows.length) renderNext();
        if (rendered >= rows.length) observer.disconnect();
      }, { root: container, rootMargin: "0px 0px 160px 0px" });
      observer.observe(sentinel);
    }
    return { renderNext, shown: () => rendered, total: rows.length };
  }

  static renderListView<T>(container: HTMLElement, spec: ListViewSpec<T>): void {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.count ?? spec.items.length,
      detail: spec.detail,
      actionLabel: spec.actionLabel,
      onAction: spec.onAction
    });
    addClasses(body, "atom-uicore-list-view", spec.bounded === false ? undefined : "atom-uicore-bounded-list", spec.className);
    if (!spec.items.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无数据", spec.emptyDetail ?? "当前没有可显示的记录。");
      return;
    }
    ViewKit.renderProgressiveList(body, {
      items: spec.items,
      pageSize: spec.pageSize ?? 20,
      label: spec.title,
      autoLoad: spec.autoLoad ?? true,
      listClass: spec.listClass ?? "atom-uicore-list",
      renderItem: (list, item, index) => renderListViewItem(list, spec, item, index)
    });
  }

  static renderCompassList<T>(container: HTMLElement, spec: CompassListSpec<T>): ProgressiveListHandle {
    addClasses(container, "atom-uicore-compass-list", "atom-uicore-bounded-list", spec.className);
    return ViewKit.renderProgressiveList(container, {
      items: spec.items,
      pageSize: spec.pageSize ?? 15,
      label: spec.label,
      autoLoad: spec.autoLoad ?? true,
      listClass: spec.listClass ?? "atom-rank-list",
      emptyText: spec.emptyTitle ?? `暂无${spec.label}`,
      emptyDetail: spec.emptyDetail ?? "当前筛选条件下没有可展示的记录。",
      renderItem: spec.renderItem
    });
  }

  static renderRecordList<T>(container: HTMLElement, options: RecordListOptions<T>): void;
  static renderRecordList<T>(container: HTMLElement, spec: RecordListSpec<T>): void;
  static renderRecordList<T>(
    container: HTMLElement,
    optionsOrSpec: RecordListOptions<T> | RecordListSpec<T>
  ): void {
    if (typeof (optionsOrSpec as any).title === "string") {
      const spec = optionsOrSpec as RecordListSpec<T>;
      LifeOSUICore.renderBoundedList(container, {
        title: spec.title,
        items: spec.items,
        count: spec.count,
        detail: spec.detail,
        className: spec.className,
        listClass: ["atom-record-list", "atom-transaction-list", spec.listClass].filter(Boolean).join(" "),
        pageSize: spec.pageSize ?? 50,
        emptyTitle: spec.emptyTitle ?? "暂无记录",
        emptyDetail: spec.emptyDetail ?? "当前没有可显示的记录。",
        actionLabel: spec.actionLabel,
        onAction: spec.onAction,
        renderItem: (list, item) => renderRecordListItem(list, spec, item)
      });
    } else {
      const options = optionsOrSpec as RecordListOptions<T>;
      const items = Array.isArray(options.items) ? options.items : [];
      if (!items.length) {
        ViewKit.renderEmptyState(container, options.emptyTitle ?? "暂无记录", options.emptyDetail ?? "当前没有可显示的记录。");
        return;
      }
      const list = container.createDiv({
        cls: ["atom-record-list", "atom-transaction-list", options.listClass].filter(Boolean).join(" ")
      });
      ViewKit.renderProgressiveList(container, {
        items,
        pageSize: options.pageSize ?? 50,
        label: options.label ?? "记录",
        list,
        autoLoad: true,
        renderItem: (target, item) => {
          const amount = options.amount?.(item);
          const amountClass = amount === undefined
            ? ""
            : options.amountClass?.(amount, item) ?? (amount > 0 ? "is-income" : amount < 0 ? "is-expense" : "");
          const row = target.createDiv({
            cls: ["atom-record-row", "atom-transaction-row", amountClass].filter(Boolean).join(" ")
          });
          const source = options.source?.(item);
          if (options.app && source?.sourcePath) ViewKit.bindSourceOpen(options.app, row, source);
          const main = row.createDiv({ cls: "atom-record-main atom-transaction-main" });
          const text = main.createDiv({ cls: "atom-record-text atom-transaction-text" });
          ViewKit.renderDisplayParts(options.app ?? null, text, options.displayParts?.(item) ?? [], options.displayText(item));
          const meta = main.createDiv({ cls: "atom-record-meta atom-transaction-meta" });
          const date = options.date?.(item);
          if (date) meta.createEl("span", { cls: "atom-record-date atom-transaction-date", text: date });
          const tags = [...new Set((options.tags?.(item) ?? []).map((tag) => String(tag).replace(/^#/, "").trim()).filter(Boolean))];
          if (tags.length) {
            const tagHost = meta.createDiv({ cls: "atom-record-tags atom-transaction-tags" });
            for (const tag of tags) LifeOSUICore.renderRecordTag(tagHost, tag, options.app);
          }
          if (options.app && source) ViewKit.renderSourceRef(options.app, meta, source);
          if (amount !== undefined) {
            row.createDiv({
              cls: "atom-record-amount atom-transaction-amount",
              text: options.amountLabel?.(amount, item) ?? formatMoney(amount)
            });
          }
        }
      });
    }
  }

  private static renderRecordTag(container: HTMLElement, tag: string, app?: App): void {
    const parsed = parseWikiTag(tag);
    if (parsed && app) {
      const link = container.createEl("a", {
        cls: "internal-link atom-record-tag atom-transaction-tag",
        text: parsed.label,
        attr: {
          href: parsed.target,
          "data-href": parsed.target,
          title: parsed.target
        }
      });
      link.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        void app.workspace.openLinkText(parsed.target, parsed.target, false);
      });
      return;
    }
    container.createEl("span", { cls: "atom-record-tag atom-transaction-tag", text: parsed?.label ?? tag });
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
    addClasses(body, "atom-uicore-bounded-list", spec.className);
    if (!spec.items.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无数据", spec.emptyDetail ?? "当前没有可显示的记录。");
      return;
    }
    ViewKit.renderProgressiveList(body, {
      items: spec.items,
      pageSize: spec.pageSize ?? 20,
      label: spec.title,
      autoLoad: true,
      listClass: spec.listClass ?? "atom-uicore-list",
      renderItem: spec.renderItem
    });
  }

  static renderChartShell(container: HTMLElement, spec: ChartSpec): HTMLElement {
    const body = ViewKit.renderModuleShell(container, {
      title: spec.title,
      count: spec.count,
      detail: spec.detail
    });
    addClasses(body, "atom-uicore-chart-shell", spec.priority ? `is-${spec.priority}` : undefined, spec.className);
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
    const chartHost = body.createDiv({ cls: "atom-chart-host" });
    chartHost.style.position = "relative";
    chartHost.style.height = `${spec.height ?? 260}px`;
    chartHost.style.width = "100%";
    const theme = ChartAdapter.theme(body);
    const chart = ChartAdapter.createChart(chartHost, {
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

  static renderDoughnutChart(container: HTMLElement, spec: DoughnutChartSpec): void {
    const rows = [...spec.rows].filter((row) => Number.isFinite(row.value) && row.value !== 0).sort((left, right) => Math.abs(right.value) - Math.abs(left.value));
    const totalAbs = rows.reduce((sum, row) => sum + Math.abs(row.value), 0);
    const body = LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? rows.length,
      detail: spec.detail,
      height: spec.height ?? 280,
      priority: spec.priority,
      className: spec.className
    });
    if (!rows.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无饼图数据", spec.emptyDetail ?? "当前窗口内没有可切分的记录。");
      return;
    }
    const chartHost = body.createDiv({ cls: "atom-chart-host" });
    chartHost.style.position = "relative";
    chartHost.style.height = `${spec.height ?? 280}px`;
    chartHost.style.width = "100%";
    const theme = ChartAdapter.theme(body);
    const palette = [theme.blue, theme.green, theme.orange, theme.purple, theme.red, "#06b6d4", "#84cc16", "#f59e0b", "#8b5cf6", "#ef4444"];
    const chart = ChartAdapter.createChart(chartHost, {
      type: "doughnut",
      data: {
        labels: rows.map((row) => row.label),
        datasets: [{
          label: spec.title,
          data: rows.map((row) => Math.abs(row.value)),
          backgroundColor: rows.map((_, index) => colorWithAlpha(palette[index % palette.length], 0.84)),
          borderColor: rows.map((_, index) => palette[index % palette.length]),
          borderWidth: 1,
          hoverOffset: 5
        }]
      },
      options: {
        cutout: "58%",
        plugins: {
          legend: { display: spec.legend !== false, position: "right" },
          tooltip: {
            callbacks: {
              label: (item) => {
                const row = rows[item.dataIndex];
                const percent = totalAbs ? `${(Math.abs(row.value) / totalAbs * 100).toFixed(1)}%` : "";
                return [row.label, spec.valueLabel(row.value), percent, row.meta].filter(Boolean).join(" · ");
              }
            }
          }
        },
        onClick: (_event, elements) => {
          const row = rows[elements[0]?.index ?? -1];
          if (row && spec.onSelect) spec.onSelect(row);
        }
      }
    });
    if (!chart) {
      const fallback = body.createDiv({ cls: "atom-doughnut-fallback" });
      for (const row of rows) {
        fallback.createDiv({ text: `${row.label} ${spec.valueLabel(row.value)}${row.meta ? ` · ${row.meta}` : ""}` });
      }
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
    const chartHost = body.createDiv({ cls: "atom-chart-host" });
    chartHost.style.position = "relative";
    chartHost.style.height = `${spec.height ?? 290}px`;
    chartHost.style.width = "100%";
    const theme = ChartAdapter.theme(body);
    const chart = ChartAdapter.createChart(chartHost, {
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
            backgroundColor: fill ? lineGradientFill(color) : colorWithAlpha(color, 0.08),
            pointBackgroundColor: color,
            pointBorderColor: color,
            pointRadius: series.radius ?? 3,
            pointHitRadius: series.hitRadius ?? Math.max(8, (series.radius ?? 3) + 6),
            pointHoverRadius: (series.radius ?? 3) + 2,
            borderWidth: series.key === "net" || spec.series.length === 1 ? 2.4 : 1.8,
            tension: series.tension ?? 0.32,
            fill
          };
        })
      },
      options: {
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: spec.legend !== false },
          atomThresholds: {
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
    const chartHost = body.createDiv({ cls: "atom-chart-host" });
    chartHost.style.position = "relative";
    chartHost.style.height = `${spec.height ?? 290}px`;
    chartHost.style.width = "100%";
    const theme = ChartAdapter.theme(body);
    const chart = ChartAdapter.createChart(chartHost, {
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
      "atom-uicore-heatmap-cell",
      spec.className ?? "atom-heatmap-cell",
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
      cell.createDiv({ cls: spec.labelClassName ?? "atom-uicore-heatmap-cell-label", text: label });
    }
    if (hasData && spec.valueLabel) {
      cell.createDiv({ cls: spec.valueClassName ?? "atom-uicore-heatmap-cell-value", text: spec.valueLabel });
    }
    if (hasData && spec.onClick) cell.addEventListener("click", spec.onClick);
    return cell;
  }

  static renderCalendarHeatmap(container: HTMLElement, spec: CalendarHeatmapSpec): void {
    const days = [...spec.days].sort((left, right) => right.day.localeCompare(left.day));
    const body = LifeOSUICore.renderChartShell(container, {
      title: spec.title,
      count: spec.count ?? days.length,
      detail: spec.detail,
      priority: spec.priority,
      className: spec.className
    });
    if (!days.length) {
      ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无日历数据", spec.emptyDetail ?? "当前筛选范围内没有带日期的原子。");
      return;
    }
    const latest = days.reduce((max, day) => Math.max(max, Date.parse(`${day.day}T00:00:00`)), 0);
    const state: UICoreCalendarState = {
      scope: spec.initialScope ?? "month",
      grain: spec.initialGrain ?? "day",
      mode: spec.initialMode ?? "all",
      cursor: new Date(latest || Date.now())
    };
    const controls = body.createDiv({ cls: "atom-calendar-controls" });
    const stage = body.createDiv({ cls: "atom-calendar-stage" });
    const render = () => {
      normalizeUICoreCalendarState(state);
      controls.empty();
      stage.empty();
      renderUICoreCalendarControls(controls, state, render, !spec.singleSeries);
      renderUICoreCalendarNavigator(controls, state, render);
      const period = uicoreCalendarPeriod(state);
      const visibleDays = days.filter((day) => isUICoreDayInPeriod(day.day, period));
      if (!visibleDays.length) {
        ViewKit.renderEmptyState(stage, "当前范围暂无记录", `${uicoreCalendarPeriodLabel(state)} 内没有匹配当前筛选条件的原子。`);
        spec.onViewChange?.({ ...state, period, visibleDays: [] });
        return;
      }
      if (spec.singleSeries) {
        renderUICoreCalendarSingleSeriesStats(stage, visibleDays, period, spec.singleSeries);
        renderUICoreCalendarSection(stage, spec, `${spec.singleSeries.label}热力图`, spec.singleSeries, state, visibleDays);
      } else {
        renderUICoreCalendarStats(stage, visibleDays, period);
        if (state.mode === "all" || state.mode === "net") renderUICoreCalendarSection(stage, spec, "净值热力图", "net", state, visibleDays);
        if (state.mode === "all" || state.mode === "time") renderUICoreCalendarSection(stage, spec, "专注热力图", "time", state, visibleDays);
      }
      spec.onViewChange?.({ ...state, period, visibleDays });
    };
    render();
  }

  static renderGradientLegend(container: HTMLElement, items: GradientLegendItemSpec[], className?: string): HTMLElement {
    const legend = container.createDiv({ cls: `atom-uicore-gradient-legend ${className ?? ""}`.trim() });
    for (const itemSpec of items) {
      const item = legend.createDiv({ cls: `atom-uicore-gradient-legend-item ${itemSpec.className ?? ""}`.trim() });
      item.createDiv({ text: itemSpec.minValue ?? "0" });
      item.createDiv({ cls: `atom-uicore-gradient-legend-bar ${itemSpec.gradientClassName}` });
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
    body.addClass("atom-uicore-roster");
    const filterHost = body.createDiv({ cls: "atom-roster-filter" });
    const listHost = body.createDiv({ cls: "atom-roster-list" });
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
  const tableHost = container.createDiv({ cls: "atom-roster-table" });
  ViewKit.renderDataTable(tableHost, { kind: "uicore.roster", generatedAt: Date.now(), source: "query", items: rows }, spec.columns, {
    app: spec.app,
    source: (item) => rosterSource(item, spec)
  });
  const cards = container.createDiv({ cls: "atom-roster-cards" });
  if (!rows.length) {
    ViewKit.renderEmptyState(cards, "暂无数据", "当前筛选条件下没有可显示的记录。");
    return;
  }
  ViewKit.renderProgressiveList(cards, {
    items: rows,
    pageSize: spec.pageSize ?? 20,
    label: spec.title,
    autoLoad: true,
    listClass: "atom-roster-card-list",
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
  const card = container.createDiv({ cls: "atom-roster-card" });
  if (app && source?.sourcePath) {
    ViewKit.bindSourceOpen(app, card, { sourcePath: source.sourcePath, line: source.line });
  }
  const title = card.createDiv({ cls: "atom-roster-card-title" });
  LifeOSUICore.renderOpenableText(title, {
    app,
    text: spec.title(item),
    sourcePath: source?.sourcePath,
    line: source?.line,
    className: source?.sourcePath ? "atom-openable-title" : undefined
  });
  const subtitle = spec.subtitle?.(item);
  if (subtitle) card.createDiv({ cls: "atom-roster-card-subtitle", text: subtitle });
  if (spec.stats?.length) {
    const stats = card.createDiv({ cls: "atom-roster-card-stats" });
    for (const stat of spec.stats) {
      const row = stats.createDiv({ cls: "atom-roster-card-stat" });
      row.createDiv({ cls: "atom-roster-card-stat-label", text: stat.label });
      row.createDiv({ cls: "atom-roster-card-stat-value", text: stat.value(item) });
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

function renderListViewItem<T>(container: HTMLElement, spec: ListViewSpec<T>, item: T, index: number): void {
  const view = spec.item(item, index);
  const row = container.createDiv({ cls: ["atom-uicore-list-row", view.className].filter(Boolean).join(" ") });
  if (spec.app && view.sourcePath) ViewKit.bindSourceOpen(spec.app, row, { sourcePath: view.sourcePath, line: view.line });
  const main = row.createDiv({ cls: "atom-uicore-list-main" });
  LifeOSUICore.renderOpenableText(main.createDiv({ cls: "atom-uicore-list-title" }), {
    app: spec.app,
    text: view.title || "未命名记录",
    sourcePath: view.sourcePath,
    line: view.line
  });
  const meta = Array.isArray(view.meta) ? view.meta.filter(Boolean).join(" · ") : view.meta;
  if (meta) main.createDiv({ cls: "atom-uicore-list-meta", text: meta });
  if (view.value) row.createDiv({ cls: "atom-uicore-list-value", text: view.value });
}

function renderRecordListItem<T>(container: HTMLElement, spec: RecordListSpec<T>, item: T): void {
  const amount = spec.amount?.(item);
  const amountClass = amount === undefined
    ? ""
    : spec.amountClass?.(amount, item) ?? (amount > 0 ? "is-income" : amount < 0 ? "is-expense" : "");
  const row = container.createDiv({
    cls: ["atom-record-row", "atom-transaction-row", amountClass].filter(Boolean).join(" ")
  });
  const source = spec.source?.(item);
  if (spec.app && source?.sourcePath) ViewKit.bindSourceOpen(spec.app, row, source);
  const main = row.createDiv({ cls: "atom-record-main atom-transaction-main" });
  const text = main.createDiv({ cls: "atom-record-text atom-transaction-text" });
  ViewKit.renderDisplayParts(spec.app ?? null, text, spec.displayParts?.(item) ?? [], spec.displayText(item));
  const meta = main.createDiv({ cls: "atom-record-meta atom-transaction-meta" });
  const date = spec.date?.(item);
  if (date) meta.createEl("span", { cls: "atom-record-date atom-transaction-date", text: date });
  const tags = [...new Set((spec.tags?.(item) ?? []).map((tag) => String(tag).replace(/^#/, "").trim()).filter(Boolean))];
  if (tags.length) {
    const tagHost = meta.createDiv({ cls: "atom-record-tags atom-transaction-tags" });
    for (const tag of tags) renderRecordTag(tagHost, tag, spec.app);
  }
  if (spec.app && source) ViewKit.renderSourceRef(spec.app, meta, source);
  if (amount !== undefined) {
    row.createDiv({
      cls: "atom-record-amount atom-transaction-amount",
      text: spec.amountLabel?.(amount, item) ?? formatTimelineMoney(amount)
    });
  }
}

function renderRecordTag(container: HTMLElement, tag: string, app?: App): void {
  const parsed = parseWikiTag(tag);
  if (parsed && app) {
    const link = container.createEl("a", {
      cls: "internal-link atom-record-tag atom-transaction-tag",
      text: parsed.label,
      attr: {
        href: parsed.target,
        "data-href": parsed.target,
        title: parsed.target
      }
    });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void app.workspace.openLinkText(parsed.target, parsed.target, false);
    });
    return;
  }
  container.createEl("span", { cls: "atom-record-tag atom-transaction-tag", text: parsed?.label ?? tag });
}

function parseWikiTag(tag: string): { target: string; label: string } | null {
  const match = tag.trim().match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
  if (!match) return null;
  const target = match[1]?.trim() ?? "";
  if (!target) return null;
  const fileLabel = target.split(/[\\/]/).pop()?.replace(/\.md$/i, "") ?? target;
  return {
    target,
    label: match[2]?.trim() || fileLabel
  };
}

function renderTimelineItem(container: HTMLElement, app: App, item: TimelineItemView): void {
  const row = container.createDiv({ cls: "atom-timeline-item" });
  if (item.sourcePath) ViewKit.bindSourceOpen(app, row, { sourcePath: item.sourcePath, line: item.line });
  row.createDiv({ cls: "atom-timeline-date", text: timelineDate(item) });
  const main = row.createDiv({ cls: "atom-timeline-main" });
  const text = main.createDiv({ cls: "atom-timeline-text" });
  LifeOSUICore.renderDisplay(text, {
    app,
    parts: item.displayParts,
    text: item.title ?? item.meta ?? "未命名记录",
    sourcePath: item.sourcePath,
    line: item.line
  });
  const sourceRow = main.createDiv({ cls: "atom-timeline-source-row" });
  const evidenceItems = item.evidence?.length
    ? item.evidence
    : item.sourcePath
      ? [{ sourcePath: item.sourcePath, line: item.line, occurredAt: item.occurredAt }]
      : [];
  for (const evidenceItem of evidenceItems) {
    ViewKit.renderSourceRef(app, sourceRow, typeof evidenceItem === "string" ? { sourcePath: evidenceItem } : evidenceItem);
  }
  if (item.meta && !evidenceItems.length) sourceRow.createEl("span", { text: item.meta });
  const meta = row.createDiv({ cls: "atom-timeline-meta" });
  renderTimelineBadges(meta, item);
}

function renderTimelineBadges(container: HTMLElement, item: TimelineItemView): void {
  const time = Number(item.time ?? 0);
  const emotion = Number(item.emotion ?? 0);
  const amount = Number(item.amount ?? 0);
  if (time !== 0) container.createEl("span", { cls: "atom-timeline-badge is-time", text: `T ${formatCompactNumber(time)}` });
  if (emotion !== 0) container.createEl("span", { cls: "atom-timeline-badge is-emotion", text: `♥${formatCompactNumber(emotion)}` });
  if (amount !== 0) container.createEl("span", {
    cls: `atom-timeline-badge ${amount > 0 ? "is-income" : "is-expense"}`,
    text: formatTimelineMoney(amount)
  });
}

function formatCompactNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatTimelineMoney(value: number): string {
  return `${value < 0 ? "-" : ""}¥${Math.abs(value).toFixed(2)}`;
}

type UICoreCalendarScope = "month" | "week" | "year";
type UICoreCalendarGrain = "day" | "week" | "month";
type UICoreCalendarMode = "all" | "net" | "time";
type UICoreCalendarSeries = "net" | "time";
type UICoreCalendarDisplaySeries = UICoreCalendarSeries | CalendarHeatmapSingleSeriesSpec;

interface UICoreCalendarState {
  scope: UICoreCalendarScope;
  grain: UICoreCalendarGrain;
  mode: UICoreCalendarMode;
  cursor: Date;
}

interface UICoreCalendarPeriod {
  start: Date;
  end: Date;
}

function renderUICoreCalendarControls(container: HTMLElement, state: UICoreCalendarState, render: () => void, showMode = true): void {
  const scopeHost = container.createDiv();
  const grainHost = container.createDiv();
  ViewKit.renderSegmentedControl(scopeHost, {
    value: state.scope,
    ariaLabel: "日历热力范围",
    options: [
      { key: "month", label: "月" },
      { key: "week", label: "周" },
      { key: "year", label: "年" }
    ],
    onChange: (value) => {
      state.scope = value as UICoreCalendarScope;
      render();
    }
  });
  ViewKit.renderSegmentedControl(grainHost, {
    value: state.grain,
    ariaLabel: "日历热力粒度",
    options: uicoreCalendarGrainOptions(state.scope),
    onChange: (value) => {
      state.grain = value as UICoreCalendarGrain;
      render();
    }
  });
  if (!showMode) return;
  const modeHost = container.createDiv();
  ViewKit.renderSegmentedControl(modeHost, {
    value: state.mode,
    ariaLabel: "日历热力模式",
    options: [
      { key: "all", label: "全部" },
      { key: "net", label: "净值" },
      { key: "time", label: "专注" }
    ],
    onChange: (value) => {
      state.mode = value as UICoreCalendarMode;
      render();
    }
  });
}

function renderUICoreCalendarNavigator(container: HTMLElement, state: UICoreCalendarState, render: () => void): void {
  const nav = container.createDiv({ cls: "atom-calendar-nav" });
  nav.createEl("button", { text: "上一" }).addEventListener("click", () => {
    state.cursor = shiftUICoreCalendarCursor(state.cursor, state.scope, -1);
    render();
  });
  nav.createDiv({ cls: "atom-calendar-nav-label", text: uicoreCalendarPeriodLabel(state) });
  nav.createEl("button", { text: "下一" }).addEventListener("click", () => {
    state.cursor = shiftUICoreCalendarCursor(state.cursor, state.scope, 1);
    render();
  });
}

function renderUICoreCalendarStats(container: HTMLElement, days: CalendarHeatmapDay[], period: UICoreCalendarPeriod): void {
  const stats = container.createDiv({ cls: "atom-calendar-stats" });
  stats.createDiv({ text: `${formatDateKey(period.start)} 至 ${formatDateKey(period.end)}` });
  stats.createDiv({ text: `${days.length} 天有记录` });
  stats.createDiv({ text: `净值 ${formatUICoreCalendarValue(days.reduce((total, day) => total + day.net, 0), "net")}` });
  stats.createDiv({ text: `专注 ${formatUICoreCalendarValue(days.reduce((total, day) => total + day.totalTime, 0), "time")}` });
}

function renderUICoreCalendarSingleSeriesStats(
  container: HTMLElement,
  days: CalendarHeatmapDay[],
  period: UICoreCalendarPeriod,
  series: CalendarHeatmapSingleSeriesSpec
): void {
  const stats = container.createDiv({ cls: "atom-calendar-stats" });
  const total = days.reduce((sum, day) => sum + uicoreCalendarSeriesValue(day, series), 0);
  stats.createDiv({ text: `${formatDateKey(period.start)} 至 ${formatDateKey(period.end)}` });
  stats.createDiv({ text: `${days.length} 天有记录` });
  stats.createDiv({ text: `${series.label} ${series.valueLabel(total)}` });
}

function renderUICoreCalendarSection(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  title: string,
  series: UICoreCalendarDisplaySeries,
  state: UICoreCalendarState,
  days: CalendarHeatmapDay[]
): void {
  const total = days.reduce((sum, day) => sum + uicoreCalendarSeriesValue(day, series), 0);
  const body = LifeOSUICore.renderChartShell(container, {
    title,
    count: days.filter((day) => uicoreCalendarSeriesValue(day, series) !== 0).length,
    detail: `${uicoreCalendarScopeLabel(state.scope)} · ${uicoreCalendarGrainLabel(state.grain)} · 合计 ${formatUICoreCalendarValue(total, series)}`
  });
  const grain = effectiveUICoreCalendarGrain(state);
  if (grain === "day" && state.scope === "month") renderUICoreCalendarMonthGrid(body, spec, days, series, state.cursor);
  else if (grain === "day" && state.scope === "week") renderUICoreCalendarWeekGrid(body, spec, days, series, state.cursor);
  else if (grain === "day") renderUICoreCalendarYearGrid(body, spec, days, series, state.cursor.getFullYear());
  else renderUICoreCalendarBars(body, days, series, state);
  renderUICoreCalendarLegend(body, days, series);
}

function renderUICoreCalendarMonthGrid(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  days: CalendarHeatmapDay[],
  series: UICoreCalendarDisplaySeries,
  cursor: Date
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxUICoreCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "atom-calendar-month-grid" });
  for (const label of ["一", "二", "三", "四", "五", "六", "日"]) grid.createDiv({ cls: "atom-calendar-dow", text: label });
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  for (let i = 0; i < startOffset; i += 1) grid.createDiv({ cls: "atom-calendar-cell is-empty" });
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  for (let date = 1; date <= daysInMonth; date += 1) {
    const key = formatDateKey(new Date(cursor.getFullYear(), cursor.getMonth(), date));
    renderUICoreCalendarDayCell(grid, spec, key, dayMap.get(key), series, maxAbs, String(date));
  }
}

function renderUICoreCalendarWeekGrid(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  days: CalendarHeatmapDay[],
  series: UICoreCalendarDisplaySeries,
  cursor: Date
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxUICoreCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "atom-calendar-week-grid" });
  const start = startOfIsoWeek(cursor);
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(start, offset);
    const key = formatDateKey(date);
    const label = `${["周一", "周二", "周三", "周四", "周五", "周六", "周日"][offset]}\n${date.getMonth() + 1}/${date.getDate()}`;
    renderUICoreCalendarDayCell(grid, spec, key, dayMap.get(key), series, maxAbs, label);
  }
}

function renderUICoreCalendarYearGrid(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  days: CalendarHeatmapDay[],
  series: UICoreCalendarDisplaySeries,
  year: number
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxUICoreCalendarAbs(days, series);
  const wrap = container.createDiv({ cls: "atom-calendar-year-wrap" });
  const monthLabels = wrap.createDiv({ cls: "atom-calendar-year-months" });
  for (let month = 0; month < 12; month += 1) monthLabels.createDiv({ text: `${month + 1}月` });
  const grid = wrap.createDiv({ cls: "atom-calendar-year-grid" });
  const start = startOfIsoWeek(new Date(year, 0, 1));
  const end = new Date(year, 11, 31);
  for (let week = 0; week < 54; week += 1) {
    const column = grid.createDiv({ cls: "atom-calendar-year-column" });
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDays(start, week * 7 + offset);
      const key = formatDateKey(date);
      if (date.getFullYear() !== year || date > end) {
        column.createDiv({ cls: "atom-calendar-year-cell is-outside" });
        continue;
      }
      renderUICoreCalendarDayCell(column, spec, key, dayMap.get(key), series, maxAbs, String(date.getDate()), "atom-calendar-year-cell");
    }
  }
}

function renderUICoreCalendarBars(container: HTMLElement, days: CalendarHeatmapDay[], series: UICoreCalendarDisplaySeries, state: UICoreCalendarState): void {
  const grain = effectiveUICoreCalendarGrain(state);
  const rows = aggregateUICoreCalendarDays(days, grain, series);
  const maxAbs = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  const chart = container.createDiv({ cls: `atom-calendar-bars is-${typeof series === "string" ? series : "single-series"}` });
  for (const row of rows) {
    const column = chart.createDiv({ cls: "atom-calendar-bar-column" });
    const track = column.createDiv({ cls: "atom-calendar-bar-track" });
    const fill = track.createDiv({ cls: `atom-calendar-bar-fill ${row.value < 0 ? "is-negative" : "is-positive"}` });
    fill.style.height = `${Math.max(4, Math.min(100, Math.abs(row.value) / maxAbs * 100)).toFixed(1)}%`;
    fill.style.background = uicoreCalendarHeatColor(series, row.value, maxAbs);
    column.createDiv({ cls: "atom-calendar-bar-value", text: formatUICoreCalendarValue(row.value, series) });
    column.createDiv({ cls: "atom-calendar-bar-label", text: row.label });
  }
}

function renderUICoreCalendarDayCell(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  dayKey: string,
  bucket: CalendarHeatmapDay | undefined,
  series: UICoreCalendarDisplaySeries,
  maxAbs: number,
  label: string,
  cellClass = "atom-calendar-cell"
): void {
  const value = bucket ? uicoreCalendarSeriesValue(bucket, series) : 0;
  const source = bucket
    ? (typeof series === "string" ? spec.sourceForDay?.(bucket, series) : undefined) ?? defaultUICoreCalendarSource(bucket, series)
    : undefined;
  LifeOSUICore.renderHeatmapCell(container, {
    label: label.includes("\n") ? label.split("\n") : [label],
    value,
    valueLabel: bucket && value !== 0 ? formatUICoreCalendarCellValue(value, series) : undefined,
    background: uicoreCalendarHeatColor(series, value, maxAbs),
    title: bucket ? uicoreCalendarTooltip(bucket, series) : `${dayKey}: 无记录`,
    className: cellClass,
    labelClassName: "atom-uicore-heatmap-cell-label atom-calendar-cell-label",
    valueClassName: "atom-uicore-heatmap-cell-value atom-calendar-cell-value",
    hasData: Boolean(bucket && value !== 0),
    onClick: bucket && value !== 0 && (spec.onDaySelect || source?.sourcePath) ? () => {
      if (spec.onDaySelect) {
        spec.onDaySelect(bucket);
        return;
      }
      void spec.app.workspace.openLinkText(source!.sourcePath!, source!.sourcePath!, false, { eState: { line: source!.line } });
    } : undefined
  });
}

function renderUICoreCalendarLegend(container: HTMLElement, days: CalendarHeatmapDay[], series: UICoreCalendarDisplaySeries): void {
  if (typeof series !== "string") {
    if (series.tone === "diverging") {
      const maxPositive = Math.max(0, ...days.map((day) => uicoreCalendarSeriesValue(day, series)));
      const maxNegative = Math.max(0, ...days.map((day) => Math.abs(Math.min(0, uicoreCalendarSeriesValue(day, series)))));
      LifeOSUICore.renderGradientLegend(container, [
        { label: `${series.label} -`, maxValue: series.valueLabel(-maxNegative), gradientClassName: "atom-calendar-gradient-expense atom-uicore-gradient-expense", className: "atom-calendar-legend-item" },
        { label: `${series.label} +`, maxValue: series.valueLabel(maxPositive), gradientClassName: "atom-calendar-gradient-income atom-uicore-gradient-income", className: "atom-calendar-legend-item" }
      ], "atom-calendar-legend");
      return;
    }
    LifeOSUICore.renderGradientLegend(container, [
      { label: series.label, maxValue: series.valueLabel(Math.max(0, ...days.map((day) => uicoreCalendarSeriesValue(day, series)))), gradientClassName: "atom-calendar-gradient-time atom-uicore-gradient-time", className: "atom-calendar-legend-item" }
    ], "atom-calendar-legend");
    return;
  }
  if (series === "net") {
    const maxIncome = Math.max(0, ...days.map((day) => day.net));
    const maxExpense = Math.max(0, ...days.map((day) => Math.abs(Math.min(0, day.net))));
    LifeOSUICore.renderGradientLegend(container, [
      { label: "支出", maxValue: formatUICoreCalendarValue(-maxExpense, "net"), gradientClassName: "atom-calendar-gradient-expense atom-uicore-gradient-expense", className: "atom-calendar-legend-item" },
      { label: "收入", maxValue: formatUICoreCalendarValue(maxIncome, "net"), gradientClassName: "atom-calendar-gradient-income atom-uicore-gradient-income", className: "atom-calendar-legend-item" }
    ], "atom-calendar-legend");
    return;
  }
  LifeOSUICore.renderGradientLegend(container, [
    { label: "专注", maxValue: formatUICoreCalendarValue(Math.max(0, ...days.map((day) => day.totalTime)), "time"), gradientClassName: "atom-calendar-gradient-time atom-uicore-gradient-time", className: "atom-calendar-legend-item" }
  ], "atom-calendar-legend");
}

function uicoreCalendarGrainOptions(scope: UICoreCalendarScope): Array<{ key: string; label: string }> {
  if (scope === "year") return [{ key: "day", label: "日" }, { key: "week", label: "周" }, { key: "month", label: "月" }];
  if (scope === "month") return [{ key: "day", label: "日" }, { key: "week", label: "周" }];
  return [{ key: "day", label: "日" }];
}

function normalizeUICoreCalendarState(state: UICoreCalendarState): void {
  const allowed = new Set(uicoreCalendarGrainOptions(state.scope).map((option) => option.key));
  if (!allowed.has(state.grain)) state.grain = "day";
}

function effectiveUICoreCalendarGrain(state: UICoreCalendarState): UICoreCalendarGrain {
  normalizeUICoreCalendarState(state);
  return state.grain;
}

function shiftUICoreCalendarCursor(cursor: Date, scope: UICoreCalendarScope, amount: number): Date {
  if (scope === "year") return new Date(cursor.getFullYear() + amount, cursor.getMonth(), 1);
  if (scope === "week") return addDays(cursor, amount * 7);
  return new Date(cursor.getFullYear(), cursor.getMonth() + amount, 1);
}

function uicoreCalendarPeriod(state: UICoreCalendarState): UICoreCalendarPeriod {
  if (state.scope === "year") return { start: new Date(state.cursor.getFullYear(), 0, 1), end: new Date(state.cursor.getFullYear(), 11, 31, 23, 59, 59, 999) };
  if (state.scope === "week") {
    const start = startOfIsoWeek(state.cursor);
    return { start, end: endOfDay(addDays(start, 6)) };
  }
  return { start: new Date(state.cursor.getFullYear(), state.cursor.getMonth(), 1), end: new Date(state.cursor.getFullYear(), state.cursor.getMonth() + 1, 0, 23, 59, 59, 999) };
}

function uicoreCalendarPeriodLabel(state: UICoreCalendarState): string {
  if (state.scope === "year") return `${state.cursor.getFullYear()}年`;
  if (state.scope === "week") {
    const week = getIsoWeek(state.cursor);
    return `${week.year}年 第${week.week}周`;
  }
  return `${state.cursor.getFullYear()}年${state.cursor.getMonth() + 1}月`;
}

function uicoreCalendarScopeLabel(scope: UICoreCalendarScope): string {
  if (scope === "year") return "年";
  if (scope === "week") return "周";
  return "月";
}

function uicoreCalendarGrainLabel(grain: UICoreCalendarGrain): string {
  if (grain === "month") return "月粒度";
  if (grain === "week") return "周粒度";
  return "日粒度";
}

function isUICoreDayInPeriod(day: string, period: UICoreCalendarPeriod): boolean {
  const date = parseDayKey(day);
  return Boolean(date && date >= period.start && date <= period.end);
}

function uicoreCalendarSeriesValue(day: CalendarHeatmapDay, series: UICoreCalendarDisplaySeries): number {
  const value = typeof series === "string" ? (series === "time" ? day.totalTime : day.net) : series.value(day);
  return Number.isFinite(value) ? value : 0;
}

function maxUICoreCalendarAbs(days: CalendarHeatmapDay[], series: UICoreCalendarDisplaySeries): number {
  return Math.max(1, ...days.map((day) => Math.abs(uicoreCalendarSeriesValue(day, series))));
}

function uicoreCalendarHeatColor(series: UICoreCalendarDisplaySeries, value: number, maxAbs: number): string {
  if (!value) return "var(--background-secondary)";
  const pct = Math.max(12, Math.min(70, 12 + Math.abs(value) / Math.max(1, maxAbs) * 58));
  const color = typeof series === "string"
    ? series === "time" ? "var(--color-blue)" : value > 0 ? "var(--color-green)" : "var(--color-red)"
    : series.tone === "diverging" ? value > 0 ? "var(--color-green)" : "var(--color-red)" : "var(--color-blue)";
  return `color-mix(in srgb, ${color} ${pct.toFixed(1)}%, var(--background-secondary))`;
}

function formatUICoreCalendarValue(value: number, series: UICoreCalendarDisplaySeries): string {
  return typeof series === "string"
    ? series === "time" ? formatSignedNumberLike(value) : formatMoneyLike(value)
    : series.valueLabel(value);
}

function formatUICoreCalendarCellValue(value: number, series: UICoreCalendarDisplaySeries): string {
  return typeof series === "string" ? formatUICoreCalendarValue(value, series) : series.cellValueLabel?.(value) ?? series.valueLabel(value);
}

function uicoreCalendarTooltip(bucket: CalendarHeatmapDay, series: UICoreCalendarDisplaySeries): string {
  const value = uicoreCalendarSeriesValue(bucket, series);
  const samples = (bucket.items ?? [])
    .filter((item) => Math.abs(uicoreCalendarItemValue(item, series)) > 0)
    .slice(0, 3)
    .map((item) => item.displayText || item.cleanText || item.text)
    .filter(Boolean);
  const label = typeof series === "string" ? "" : `${series.label} `;
  return [`${bucket.day}: ${label}${formatUICoreCalendarValue(value, series)}`, `${bucket.count} 条记录`, ...samples.map((sample) => `- ${sample}`)].join("\n");
}

function aggregateUICoreCalendarDays(days: CalendarHeatmapDay[], grain: UICoreCalendarGrain, series: UICoreCalendarDisplaySeries): Array<{ key: string; label: string; value: number }> {
  const rows = new Map<string, { label: string; value: number }>();
  for (const day of days) {
    const date = parseDayKey(day.day);
    if (!date) continue;
    const key = grain === "month" ? day.day.slice(0, 7) : isoWeekKey(date);
    const label = grain === "month" ? `${date.getMonth() + 1}月` : isoWeekKey(date).split("-")[1];
    const current = rows.get(key) ?? { label, value: 0 };
    current.value += uicoreCalendarSeriesValue(day, series);
    rows.set(key, current);
  }
  return [...rows.entries()].map(([key, row]) => ({ key, ...row })).sort((left, right) => left.key.localeCompare(right.key));
}

function defaultUICoreCalendarSource(day: CalendarHeatmapDay, series: UICoreCalendarDisplaySeries): { sourcePath?: string; line?: number } | undefined {
  return (day.items ?? []).find((item) => Math.abs(uicoreCalendarItemValue(item, series)) > 0) ?? day.items?.[0];
}

function uicoreCalendarItemValue(item: CalendarHeatmapItem, series: UICoreCalendarDisplaySeries): number {
  const value = typeof series === "string"
    ? series === "time" ? Number(item.time ?? 0) : Number(item.amount ?? 0)
    : series.itemValue ? series.itemValue(item) : Number(item.seriesValue ?? 1);
  return Number.isFinite(value) ? value : 0;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function parseDayKey(day: string): Date | null {
  const parsed = new Date(`${day}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function startOfIsoWeek(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7));
  return copy;
}

function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

function getIsoWeek(date: Date): { year: number; week: number } {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() + 3 - ((copy.getDay() + 6) % 7));
  const year = copy.getFullYear();
  const firstThursday = new Date(year, 0, 4);
  const week = 1 + Math.round(((copy.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return { year, week };
}

function isoWeekKey(date: Date): string {
  const week = getIsoWeek(date);
  return `${week.year}-W${String(week.week).padStart(2, "0")}`;
}

function formatMoneyLike(value: number): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "";
  return `${amount < 0 ? "-" : ""}¥${Math.abs(amount).toFixed(2)}`;
}

function formatSignedNumberLike(value: number): string {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return "";
  return number.toFixed(Number.isInteger(number) ? 0 : 2);
}

function timelineDate(item: TimelineItemView): string {
  const value = item.date ?? item.occurredAt;
  if (value instanceof Date) return formatShortDateKey(value);
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return formatShortDateKey(new Date(value));
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? formatShortDateKey(parsed) : value;
  }
  const sourceDate = item.sourcePath?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
  return sourceDate ? sourceDate.slice(5) : "";
}

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatShortDateKey(date: Date): string {
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function renderDivergingBarFallback(container: HTMLElement, rows: DivergingBarDatum[], valueLabel: (value: number) => string): void {
  const list = container.createDiv({ cls: "atom-cost-trend-fallback atom-uicore-chart-fallback" });
  for (const row of rows) list.createDiv({ text: `${row.label} ${valueLabel(row.value)}${row.meta ? ` · ${row.meta}` : ""}` });
}

function renderLineChartFallback(container: HTMLElement, points: LineChartPoint[], spec: LineChartSpec): void {
  const list = container.createDiv({ cls: "atom-cost-trend-fallback atom-uicore-chart-fallback" });
  for (const point of points) {
    const values = spec.series
      .map((series) => `${series.label} ${spec.valueLabel(Number(point.values[series.key] ?? 0))}`)
      .join(" · ");
    list.createDiv({ text: `${point.label ?? point.key} ${values}` });
  }
  for (const threshold of spec.thresholds ?? []) {
    list.createDiv({ text: `${threshold.label ?? "阈值"} ${spec.valueLabel(threshold.value)}` });
  }
  if (spec.legend !== false) renderLineChartLegend(container, spec.series);
}

function renderLineChartLegend(container: HTMLElement, series: LineChartSeries[]): void {
  const legend = container.createDiv({ cls: "atom-finance-legend" });
  for (const itemSpec of series) {
    const item = legend.createDiv({ cls: `atom-finance-legend-item is-${itemSpec.key}` });
    item.createDiv({ cls: "atom-finance-legend-line" });
    item.createDiv({ text: itemSpec.label });
  }
}

function renderDualAxisLineChartFallback(container: HTMLElement, points: DualAxisLineChartPoint[], spec: DualAxisLineChartSpec): void {
  const list = container.createDiv({ cls: "atom-cost-trend-fallback atom-uicore-chart-fallback" });
  for (const point of points.slice(-60)) {
    list.createDiv({
      text: `${point.label ?? point.key} ${spec.leftAxis.label} ${spec.leftAxis.valueLabel(point.leftValue)} · ${spec.rightAxis.label} ${spec.rightAxis.valueLabel(point.rightValue)}`
    });
  }
  if (spec.legend !== false) renderDualAxisLegend(container, spec);
}

function renderDualAxisLegend(container: HTMLElement, spec: DualAxisLineChartSpec): void {
  const legend = container.createDiv({ cls: "atom-finance-legend atom-dual-axis-legend" });
  const left = legend.createDiv({ cls: "atom-finance-legend-item is-left" });
  left.createDiv({ cls: "atom-finance-legend-line" });
  left.createDiv({ text: spec.leftAxis.label });
  const right = legend.createDiv({ cls: "atom-finance-legend-item is-right" });
  right.createDiv({ cls: "atom-finance-legend-line" });
  right.createDiv({ text: spec.rightAxis.label });
}

function seriesColor(series: LineChartSeries, index: number, theme: ReturnType<typeof ChartAdapter.theme>): string {
  const marker = `${series.key} ${series.className ?? ""} ${series.pointClassName ?? ""}`.toLowerCase();
  if (marker.includes("income")) return theme.green;
  if (marker.includes("expense")) return theme.red;
  if (marker.includes("net") || marker.includes("balance")) return theme.blue;
  return [theme.blue, theme.green, theme.red, theme.orange, theme.purple][index % 5];
}

function lineGradientFill(color: string): string | ((context: { chart?: { ctx?: CanvasRenderingContext2D; chartArea?: { top: number; bottom: number } } }) => string | CanvasGradient) {
  return (context) => {
    const ctx = context.chart?.ctx;
    const area = context.chart?.chartArea;
    if (!ctx || !area) return colorWithAlpha(color, 0.2);
    const gradient = ctx.createLinearGradient(0, area.top, 0, area.bottom);
    gradient.addColorStop(0, colorWithAlpha(color, 0.4));
    gradient.addColorStop(1, colorWithAlpha(color, 0));
    return gradient;
  };
}

function shortAxisDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[2]}-${match[3]}` : value;
}

function rankValue(row: RankListRow): number {
  return Number(row.value ?? row.count ?? row.money ?? row.time ?? 0) || 0;
}

function renderRankListRow(container: HTMLElement, row: RankListRow, index: number, options: RankListOptions, maxAbsValue: number): void {
  const target = row.target ?? row.path ?? "";
  const label = row.label ?? row.name ?? (target || "未命名");
  const value = rankValue(row);
  const item = container.createDiv({ cls: "atom-rank-row" });
  item.createDiv({ cls: "atom-rank-index", text: String(index + 1) });
  const main = item.createDiv({ cls: "atom-rank-main" });
  if (target) {
    const link = main.createEl("a", {
      cls: "internal-link atom-rank-name",
      text: label,
      attr: { "data-href": target, href: target }
    });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void options.app?.workspace.openLinkText(target, target, false);
    });
  } else {
    main.createDiv({ cls: "atom-rank-name", text: label });
  }
  main.createDiv({ cls: "atom-rank-meta", text: options.formatMeta?.(row) ?? defaultRankMeta(row) });
  const track = main.createDiv({
    cls: "atom-microbar-track atom-rank-bar",
    attr: { "aria-label": `${label} ${options.formatValue?.(value, row) ?? defaultRankValue(row)}` }
  });
  const fill = track.createDiv({ cls: `atom-microbar-fill ${microbarClassName({ label, value })}`.trim() });
  fill.style.width = `${Math.max(3, Math.min(100, Math.round(Math.abs(value) / Math.max(1, maxAbsValue) * 100)))}%`;
  fill.setAttribute("data-value", String(value));
  const side = item.createDiv({ cls: "atom-rank-side" });
  side.createDiv({ cls: "atom-rank-value", text: options.formatValue?.(value, row) ?? defaultRankValue(row) });
  const evidence = options.showEvidence === true
    ? (row.evidence ?? []).slice(0, Math.max(1, options.maxEvidence ?? 2))
    : [];
  if (evidence.length && options.app) {
    const evidenceHost = side.createDiv({ cls: "atom-rank-evidence" });
    for (const evidenceItem of evidence) {
      ViewKit.renderSourceRef(options.app, evidenceHost, typeof evidenceItem === "string" ? { sourcePath: evidenceItem } : evidenceItem);
    }
  }
}

function defaultRankMeta(row: RankListRow): string {
  if (row.meta) return row.meta;
  const parts = [];
  if (row.count !== undefined) parts.push(`${row.count} 次`);
  if (row.money !== undefined) parts.push(formatMoney(row.money));
  if (row.time !== undefined) parts.push(`${formatSignedNumber(row.time)}h`);
  return parts.join(" · ");
}

function defaultRankValue(row: RankListRow): string {
  if (row.money !== undefined) return formatMoney(row.money);
  if (row.time !== undefined) return formatSignedNumber(row.time);
  return formatSignedNumber(rankValue(row));
}

function microbarClassName(row: HorizontalBarSummaryRow): string {
  const marker = `${row.className ?? ""} ${row.label}`.toLowerCase();
  if (marker.includes("done") || marker.includes("is-done") || marker.includes("positive")) return "is-positive";
  if (marker.includes("paused") || marker.includes("warning")) return "is-warning";
  if (marker.includes("planned") || marker.includes("muted")) return "is-muted";
  if (row.value < 0) return "is-negative";
  return "is-active";
}

function horizontalBarPercent(value: number, rows: HorizontalBarSummaryRow[]): number {
  const max = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  return Math.max(3, Math.min(100, Math.round(Math.abs(value) / max * 100)));
}

function defaultDebugRows(dataset?: DebugPanelOptions["dataset"], interaction?: unknown): Array<[string, unknown]> {
  const rows: Array<[string, unknown]> = [];
  if (dataset) {
    rows.push(["kind", dataset.kind ?? ""]);
    rows.push(["source", dataset.source ?? ""]);
    rows.push(["items", Array.isArray(dataset.items) ? dataset.items.length : 0]);
    rows.push(["metrics", dataset.metrics ?? {}]);
    rows.push(["warnings", Array.isArray(dataset.warnings) ? dataset.warnings.length : 0]);
    rows.push(["errors", Array.isArray(dataset.errors) ? dataset.errors.length : 0]);
  }
  if (interaction !== undefined) rows.push(["interaction", interaction]);
  return rows.length ? rows : [["status", "no debug rows"]];
}

function formatDebugValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function sanitizeDebugValue(value: string): string {
  return value
    .replace(/[A-Za-z]:[\\/][^\n\r\t"]+/g, "本地路径")
    .replace(/\\\\[^\\/\s"]+\\[^\n\r\t"]+/g, "本地路径");
}

function formatDate(value: number): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatShortDate(value: number): string {
  const date = new Date(value);
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateWithWeek(value: number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][date.getDay()];
  return `${formatDate(value)} ${week}`;
}

function pathDate(path: string): string {
  return path.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
}

function pathShortDate(path: string): string {
  const full = path.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  return full ? full.slice(5) : pathDate(path);
}

function sortAtomsByRecent(atoms: AtomRecord[]): AtomRecord[] {
  return [...atoms].sort((left, right) => atomTime(right) - atomTime(left) || Number(right.line ?? 0) - Number(left.line ?? 0));
}

function atomTime(atom: AtomRecord): number {
  const direct = Number(atom.occurredAt ?? 0);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const fromPath = Date.parse(pathDate(atom.sourcePath));
  return Number.isFinite(fromPath) ? fromPath : 0;
}

function isDiaryPath(path: string): boolean {
  const normalized = path.replace(/\\/g, "/").toLowerCase();
  return /(^|\/)(\d+\s*)?(日记|daily|diary|journal)(\/|$)/i.test(normalized)
    || /\d{4}-\d{2}-\d{2}/.test(normalized);
}

function atomFacetList(atom: AtomRecord, key: "tags" | "links"): string[] {
  const value = (atom as AtomRecord & Record<string, unknown>)[key];
  return Array.isArray(value)
    ? value.map((item) => String(item ?? "")).filter(Boolean)
    : [];
}

function transactionDisplayTags(atom: AtomRecord, options: TransactionListOptions): string[] {
  const baseTags = options.displayTags?.(atom) ?? atomFacetList(atom, "tags");
  const amount = Number(atom.value?.amount ?? (atom as AtomRecord & { amount?: unknown }).amount ?? 0);
  const direction = amount > 0 ? "收入" : amount < 0 ? "支出" : "";
  const wallet = String((atom as AtomRecord & { wallet?: unknown }).wallet ?? "").trim();
  const walletPath = String((atom as AtomRecord & { walletPath?: unknown }).walletPath ?? "").trim();
  const walletTag = wallet && walletPath ? `[[${walletPath}|${wallet}]]` : wallet;
  const tags = [direction, ...baseTags, walletTag]
    .map((tag) => tag.replace(/^#/, "").trim())
    .filter((tag) => tag && tag !== "转账");
  return [...new Set(tags)];
}

function isPrimaryLinkColumn(key: string): boolean {
  return ["name", "title", "displayText", "description", "cleanText", "text", "wallet", "task", "project", "person", "method"].includes(key);
}
