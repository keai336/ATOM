import type { App } from "obsidian";
import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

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
interface FinanceRow extends Record<string, unknown> {
  amount: number;
  day: string;
  category: string;
  method: string;
  walletPath: string;
  sourcePath: string;
  line?: number;
  tags: string[];
  displayText: string;
  cleanText: string;
  occurredAt?: number;
}
type FinanceAnalysisWindow = {
  overview: LifeOSDataset;
  daily: LifeOSDataset;
  category: LifeOSDataset;
  account: LifeOSDataset;
  trend: LifeOSDataset;
  transactions: LifeOSDataset;
};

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
  currentFilePath,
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
  pathBaseName,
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

const FINANCE_PROTOCOL_TAGS = new Set(["记账", "转账", "贷款", "还款"]);
const FINANCE_COLLECTION_LINKS = [
  { label: "钱包集合", sourcePath: "聚合/钱包集合.md" },
  { label: "财务分析", sourcePath: "聚合/财务分析.md" },
  { label: "生活成本", sourcePath: "聚合/生活成本.md" },
  { label: "财务应用集", sourcePath: "聚合/财务应用集.md" }
];

export function registerFinanceAnalysisView(
  registry: ViewRegistry
): void {
  registry.register("finance-analysis", async (container, context, params) => {
    const state = createFinanceAnalysisState(params);
    const rerender = async () => {
      container.empty();
      const analysis = await context.consumers.finance.analysisWindow({
        startDate: state.startDate,
        endDate: state.endDate
      });
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            className: "lifeos-finance-analysis-shell",
            render: async (host) => {
              renderFinanceAnalysisPage(host, context, analysis, state, rerender);
            }
          }
        ]
      });
    };
    await rerender();
  });
}

function renderFinanceAnalysisPage(
  container: HTMLElement,
  context: { app: App },
  analysis: FinanceAnalysisWindow,
  state: FinanceAnalysisState,
  rerender: () => Promise<void>
): void {
  const rows = analysis.transactions.items as FinanceRow[];
  const overview = analysis.overview;
  const window = { startDate: state.startDate, endDate: state.endDate };

  renderFinanceCollectionBar(container, context);

  ViewKit.renderMetricCards(container, {
    收入: formatMoney(overview.metrics?.income ?? 0),
    支出: formatMoney(overview.metrics?.expense ?? 0),
    净流量: formatMoney(overview.metrics?.net ?? 0),
    交易数: String(overview.metrics?.count ?? 0)
  });

  const controls = ViewKit.renderModuleShell(container, {
    title: "时间范围",
    count: rows.length,
    detail: `${state.startDate || "全部"} ~ ${state.endDate || "全部"} · 点击饼图进入下钻`
  });
  renderDateRangeControls(controls, state, rerender);

  const trendShell = ViewKit.renderModuleShell(container, {
    title: "现金流趋势",
    count: (analysis.trend.items as Array<Record<string, unknown>>).length,
    detail: "收入 / 支出 / 净流量"
  });
  renderFinanceTrendChart(trendShell, analysis.trend.items as Array<Record<string, unknown>>);

  const chartGrid = container.createDiv({ cls: "lifeos-finance-pie-grid" });
  renderFinanceDrillPanel(chartGrid, context, "expense", "支出分析", state, rows, rerender);
  renderFinanceDrillPanel(chartGrid, context, "income", "收入分析", state, rows, rerender);

  const selectedSign = state.focus;
  const activePath = selectedSign === "income" ? state.incomePath : state.expensePath;
  const selectedRows = filterFinanceRows(rows, selectedSign, activePath);
  const detailShell = ViewKit.renderModuleShell(container, {
    title: "分类排行",
    count: selectedRows.length,
    detail: `${selectedSign === "income" ? "收入" : "支出"} · ${financePathLabel(activePath)} · ${formatMoney(selectedRows.reduce((sum, row) => sum + row.amount, 0))}`
  });
  renderFinanceDetailTable(detailShell, context, selectedRows);

  renderFinanceDashboard(container, context, analysis);
  renderFinanceCategoryBreakdown(container, context, analysis.category, window);
}

function renderFinanceCollectionBar(container: HTMLElement, context: { app: App }): void {
  const activePath = currentFilePath({ app: context.app }) ?? "";
  const bar = container.createDiv({ cls: "lifeos-finance-collection-bar" });
  for (const link of FINANCE_COLLECTION_LINKS) {
    const button = bar.createEl("button", {
      cls: `lifeos-finance-collection-chip${pathBaseName(activePath) === pathBaseName(link.sourcePath) ? " is-active" : ""}`,
      text: link.label,
      attr: { type: "button" }
    });
    ViewKit.bindSourceOpen(context.app, button, { sourcePath: link.sourcePath });
  }
}

function renderDateRangeControls(container: HTMLElement, state: FinanceAnalysisState, rerender: () => Promise<void>): void {
  const controls = container.createDiv({ cls: "lifeos-finance-range-controls" });
  const startField = renderDateField(controls, "开始", state.startDate);
  const endField = renderDateField(controls, "结束", state.endDate);
  const quickBar = controls.createDiv({ cls: "lifeos-finance-quick-ranges" });
  for (const [label, days] of [["7天", 7], ["30天", 30], ["90天", 90], ["全部", 0]] as const) {
    const button = quickBar.createEl("button", { cls: "lifeos-finance-range-chip", text: label, attr: { type: "button" } });
    button.addEventListener("click", () => {
      if (days === 0) {
        state.startDate = "";
        state.endDate = "";
      } else {
        const end = startOfLocalDay(new Date());
        const start = new Date(end);
        start.setDate(start.getDate() - (days - 1));
        state.startDate = dateInputValue(start);
        state.endDate = dateInputValue(end);
      }
      void rerender();
    });
  }
  startField.addEventListener("change", () => {
    state.startDate = startField.value.trim();
    void rerender();
  });
  endField.addEventListener("change", () => {
    state.endDate = endField.value.trim();
    void rerender();
  });
}

function renderDateField(container: HTMLElement, label: string, value: string): HTMLInputElement {
  const field = container.createDiv({ cls: "lifeos-finance-range-field" });
  field.createDiv({ cls: "lifeos-finance-range-label", text: label });
  const input = field.createEl("input", {
    cls: "lifeos-finance-range-input",
    attr: { type: "date", value }
  }) as HTMLInputElement;
  input.value = value;
  return input;
}

function renderFinanceDrillPanel(
  container: HTMLElement,
  context: { app: App },
  sign: "expense" | "income",
  title: string,
  state: FinanceAnalysisState,
  rows: FinanceRow[],
  rerender: () => Promise<void>
): void {
  const path = sign === "income" ? state.incomePath : state.expensePath;
  const buckets = buildFinanceBuckets(rows, sign, path);
  const module = ViewKit.renderModuleShell(container, {
    title,
    count: buckets.length,
    detail: `${financePathLabel(path)} · ${sign === "income" ? "收入" : "支出"}`
  });
  renderFinanceDrillHeader(module, sign, path, state, rerender);
  const chartHost = module.createDiv({ cls: "lifeos-finance-drill-chart" });
  LifeOSUICore.renderDoughnutChart(chartHost, {
    title,
    count: buckets.length,
    detail: path.length ? `下钻到 ${financePathLabel(path)}` : "点击扇区进入一级分类",
    rows: buckets.map((bucket) => ({
      label: bucket.label,
      value: bucket.amount,
      meta: `${bucket.count} 笔`,
      path: bucket.path
    })),
    valueLabel: formatMoney,
    legend: true,
    emptyTitle: `暂无${title}`,
    emptyDetail: "当前时间窗口没有可展示的分类记录。",
    onSelect: (bucket) => {
      const nextPath = bucket.path ?? [...path, bucket.label];
      if (sign === "income") state.incomePath = nextPath;
      else state.expensePath = nextPath;
      state.focus = sign;
      void rerender();
    }
  });
}

function renderFinanceDrillHeader(
  container: HTMLElement,
  sign: "expense" | "income",
  path: string[],
  state: FinanceAnalysisState,
  rerender: () => Promise<void>
): void {
  const bar = container.createDiv({ cls: "lifeos-finance-drill-bar" });
  const crumbs = bar.createDiv({ cls: "lifeos-finance-crumbs" });
  crumbs.createDiv({ cls: "lifeos-finance-crumb-label", text: financePathLabel(path) });
  const actions = bar.createDiv({ cls: "lifeos-finance-drill-actions" });
  const back = actions.createEl("button", { cls: "lifeos-finance-drill-chip", text: "上一级", attr: { type: "button" } }) as HTMLButtonElement;
  const reset = actions.createEl("button", { cls: "lifeos-finance-drill-chip", text: "重置", attr: { type: "button" } }) as HTMLButtonElement;
  back.disabled = path.length === 0;
  back.addEventListener("click", () => {
    if (!path.length) return;
    if (sign === "income") state.incomePath = path.slice(0, -1);
    else state.expensePath = path.slice(0, -1);
    state.focus = sign;
    void rerender();
  });
  reset.addEventListener("click", () => {
    if (sign === "income") state.incomePath = [];
    else state.expensePath = [];
    state.focus = sign;
    void rerender();
  });
}

function renderFinanceDetailTable(container: HTMLElement, context: { app: App }, rows: FinanceRow[]): void {
  const host = container.createDiv({ cls: "lifeos-table-scroll" });
  ViewKit.renderDataTable(host, {
    kind: "finance-analysis.detail",
    generatedAt: Date.now(),
    items: rows,
    source: "query"
  }, [
    { key: "day", label: "日期" },
    { key: "displayText", label: "描述" },
    { key: "method", label: "钱包" },
    { key: "amount", label: "金额", format: formatMoney, numeric: true },
    { key: "category", label: "一级标签" }
  ], {
    app: context.app,
    source: (item) => ({
      sourcePath: String(item.sourcePath ?? ""),
      line: Number.isFinite(Number(item.line)) ? Number(item.line) : undefined
    })
  });
}

function createFinanceAnalysisState(params: Record<string, string>): FinanceAnalysisState {
  const window = defaultFinanceWindow();
  return {
    startDate: params.startDate?.trim() || params.start?.trim() || window.startDate,
    endDate: params.endDate?.trim() || params.end?.trim() || window.endDate,
    focus: params.focus === "income" ? "income" : "expense",
    expensePath: [],
    incomePath: []
  };
}

interface FinanceAnalysisState {
  startDate: string;
  endDate: string;
  focus: "expense" | "income";
  expensePath: string[];
  incomePath: string[];
}

interface FinanceDrillBucket {
  label: string;
  amount: number;
  count: number;
  path: string[];
}

function financeBusinessTags(tags: string[]): string[] {
  return tags.map((tag) => String(tag).trim()).filter((tag) => tag && !FINANCE_PROTOCOL_TAGS.has(tag));
}

function financePathLabel(path: string[]): string {
  return path.length ? path.join(" / ") : "全部";
}

function buildFinanceBuckets(rows: FinanceRow[], sign: "expense" | "income", path: string[]): FinanceDrillBucket[] {
  const filtered = filterFinanceRows(rows, sign, path);
  const buckets = new Map<string, FinanceDrillBucket>();
  for (const row of filtered) {
    const businessTags = financeBusinessTags(row.tags ?? []);
    const nextLabel = businessTags[path.length] ?? "未分类";
    const nextPath = [...path, nextLabel];
    const key = nextPath.join(" / ");
    const bucket = buckets.get(key) ?? { label: nextLabel, amount: 0, count: 0, path: nextPath };
    bucket.amount += row.amount;
    bucket.count += 1;
    buckets.set(key, bucket);
  }
  return [...buckets.values()].sort((left, right) => Math.abs(right.amount) - Math.abs(left.amount));
}

function filterFinanceRows(rows: FinanceRow[], sign: "expense" | "income", path: string[]): FinanceRow[] {
  return rows.filter((row) => {
    if (sign === "income" && row.amount <= 0) return false;
    if (sign === "expense" && row.amount >= 0) return false;
    const businessTags = financeBusinessTags(row.tags ?? []);
    return path.every((segment, index) => businessTags[index] === segment);
  });
}

function renderFinanceDashboard(
  container: HTMLElement,
  context: { app: App },
  analysis: { trend: LifeOSDataset; category: LifeOSDataset; account: LifeOSDataset; transactions: LifeOSDataset }
): void {
  const grid = container.createDiv({ cls: "lifeos-chart-grid lifeos-finance-dashboard" });
  renderFinanceTrendChart(grid, analysis.trend.items as Array<Record<string, unknown>>);
  renderBarChartModule(grid, context, {
    title: "分类收支图",
    detail: "按金额绝对值排序",
    rows: (analysis.category.items as Array<Record<string, unknown>>).map((item) => ({
      label: String(item.category ?? "未分类"),
      value: Number(item.amount ?? 0),
      meta: Number(item.amount ?? 0) >= 0 ? "收入分类" : "支出分类"
    })),
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-category"
  });
  renderBarChartModule(grid, context, {
    title: "按钱包汇总",
    detail: "账户现金流 · 点击账户打开钱包对象",
    rows: (analysis.account.items as Array<Record<string, unknown>>).map((item) => ({
      label: String(item.method ?? "未归属账户"),
      value: Number(item.net ?? 0),
      meta: `收入 ${formatMoney(item.income ?? 0)} · 支出 ${formatMoney(item.expense ?? 0)} · ${Number(item.count ?? 0)} 笔`,
      target: String(item.walletPath ?? "")
    })),
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-account"
  });
  const topRows = (analysis.transactions.items as Array<Record<string, unknown>>)
    .slice(0, 10)
    .map((item) => ({
      label: String(item.displayText ?? item.cleanText ?? item.day ?? "交易"),
      value: Number(item.amount ?? 0),
      meta: `${String(item.day ?? "")} · ${String(item.method ?? "")}`,
      target: String(item.sourcePath ?? ""),
      line: typeof item.line === "number" ? item.line : undefined,
      occurredAt: typeof item.occurredAt === "number" ? item.occurredAt : undefined
    }));
  renderBarChartModule(grid, context, {
    title: "TOP 交易",
    detail: "点击打开来源记录",
    rows: topRows,
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-top"
  });
}

function renderFinanceTrendChart(container: HTMLElement, rows: Array<Record<string, unknown>>): void {
  const points = rows
    .filter((row) => row.day && row.day !== "undated")
    .map((row) => ({
      key: String(row.day),
      label: String(row.day),
      values: {
        income: Number(row.income ?? 0),
        expense: Number(row.expense ?? 0),
        net: Number(row.net ?? 0)
      },
      meta: { count: Number(row.count ?? 0) }
    }));
  LifeOSUICore.renderLineChart(container, {
    title: "现金流趋势",
    count: points.length,
    detail: "收入/支出/净流量 · hover 查看每日值",
    height: 290,
    className: "lifeos-finance-trend",
    svgClassName: "lifeos-finance-trend-svg",
    points,
    series: [
      { key: "income", label: "收入" },
      { key: "expense", label: "支出" },
      { key: "net", label: "净流量", radius: 4 }
    ],
    valueLabel: formatMoney,
    emptyTitle: "暂无趋势数据",
    emptyDetail: "当前窗口内没有带日期的财务记录。",
    pointLabel: (point, series) => `${point.label ?? point.key} ${financeTrendLabel(series.key)} ${formatMoney(point.values[series.key] ?? 0)} · ${Number(point.meta?.count ?? 0)} 笔`
  });
}

function financeTrendLabel(key: string): string {
  if (key === "income") return "收入";
  if (key === "expense") return "支出";
  return "净流量";
}

type FinanceWindow = { startDate: string; endDate: string };

function defaultFinanceWindow(today = new Date()): FinanceWindow {
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  return { startDate: dateInputValue(start), endDate: dateInputValue(end) };
}

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderFinanceDailySummary(container: HTMLElement, dataset: LifeOSDataset, window?: FinanceWindow): void {
  const rows = (dataset.items as Array<Record<string, unknown>>).map((item) => financeDailyToViewItem(item, formatMoney));
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  const renderRows = (visible: Array<Record<string, unknown>>) => {
    body.empty();
    const total = visible.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit.renderModuleShell(body, {
      title: "日汇总",
      count: visible.length,
      detail: `${window ? `${window.startDate} ~ ${window.endDate} · ` : ""}筛选合计 ${formatMoney(total)}`
    });
    const tableHost = moduleBody.createDiv({ cls: "lifeos-table-scroll" });
    ViewKit.renderDataTable(tableHost, { ...dataset, items: visible }, [
      { key: "day", label: "日期" },
      { key: "amount", label: "金额", format: formatMoney, numeric: true }
    ]);
  };
  ViewKit.renderFilterBar(filterHost, rows as never, (visible) => renderRows(visible as never), {
    startDate: window?.startDate,
    endDate: window?.endDate
  }, {
    placeholder: "筛选日期或金额",
    storageKey: window ? `finance-analysis:daily:${window.startDate}:${window.endDate}` : "finance-analysis:daily",
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "day", label: "按日期", direction: "desc" },
      { key: "amount", label: "按金额", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

function renderFinanceCategoryBreakdown(container: HTMLElement, context: { app: App }, dataset: LifeOSDataset, window?: FinanceWindow): void {
  const rows = (dataset.items as Array<Record<string, unknown>>).map((item) => financeCategoryToViewItem(item, formatMoney));
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  const renderRows = (visible: Array<Record<string, unknown>>) => {
    body.empty();
    const total = visible.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit.renderModuleShell(body, {
      title: "分类排行",
      count: visible.length,
      detail: `${window ? `${window.startDate} ~ ${window.endDate} · ` : ""}筛选合计 ${formatMoney(total)}`
    });
    const rankRows = visible
      .map((item) => ({
        label: String(item.category ?? "未分类"),
        value: Math.abs(Number(item.amount ?? 0)),
        money: Number(item.amount ?? 0),
        meta: Number(item.amount ?? 0) >= 0 ? "收入分类" : "支出分类"
      } satisfies RankListRow))
      .sort((left, right) => Math.abs(Number(right.money ?? 0)) - Math.abs(Number(left.money ?? 0)));
    ViewKit.renderRankList(moduleBody, { app: context.app, rows: rankRows });
    const tableHost = moduleBody.createDiv({ cls: "lifeos-table-scroll" });
    ViewKit.renderDataTable(tableHost, { ...dataset, items: visible }, [
      { key: "category", label: "分类" },
      { key: "amount", label: "金额", format: formatMoney, numeric: true }
    ]);
  };
  ViewKit.renderFilterBar(filterHost, rows as never, (visible) => renderRows(visible as never), {}, {
    placeholder: "筛选分类",
    storageKey: "finance-analysis:category",
    emitInitial: true,
    sortFields: [
      { key: "category", label: "按分类", direction: "asc" },
      { key: "amount", label: "按金额", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

