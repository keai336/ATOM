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

const FINANCE_PROTOCOL_TAGS = new Set(["记账", "转账", "贷款", "还款"]);

export function registerFinanceAnalysisView(
  registry: ViewRegistry
): void {
  registry.register("finance-analysis", async (container, context, params) => {
    const state = createFinanceAnalysisState(params);
    const rerender = async () => {
      container.empty();
      const activeWindow = {
        startDate: state.startDate,
        endDate: state.endDate
      };
      const comparisonWindow = previousFinanceWindow(activeWindow);
      const [analysis, comparison] = await Promise.all([
        context.consumers.finance.analysisWindow(activeWindow),
        comparisonWindow ? context.consumers.finance.analysisWindow(comparisonWindow) : Promise.resolve(undefined)
      ]);
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            className: "atom-finance-analysis-shell",
            render: async (host) => {
              renderFinanceAnalysisPage(host, context, analysis, comparison, comparisonWindow, state, rerender);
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
  comparison: FinanceAnalysisWindow | undefined,
  comparisonWindow: FinanceWindow | undefined,
  state: FinanceAnalysisState,
  rerender: () => Promise<void>
): void {
  const rows = analysis.transactions.items as FinanceRow[];
  const overview = analysis.overview;
  const window = { startDate: state.startDate, endDate: state.endDate };

  renderAppCollectionBar(container, context, "atom-finance-collection-bar", "atom-finance-collection-chip");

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

  renderFinanceDashboard(container, context, analysis, comparison, state, window, comparisonWindow);
}

function renderDateRangeControls(container: HTMLElement, state: FinanceAnalysisState, rerender: () => Promise<void>): void {
  const controls = container.createDiv({ cls: "atom-finance-range-controls" });
  const startField = renderDateField(controls, "开始", state.startDate);
  const endField = renderDateField(controls, "结束", state.endDate);
  const quickBar = controls.createDiv({ cls: "atom-finance-quick-ranges" });
  for (const [label, days] of [["7天", 7], ["30天", 30], ["90天", 90], ["全部", 0]] as const) {
    const button = quickBar.createEl("button", { cls: "atom-finance-range-chip", text: label, attr: { type: "button" } });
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
  const field = container.createDiv({ cls: "atom-finance-range-field" });
  field.createDiv({ cls: "atom-finance-range-label", text: label });
  const input = field.createEl("input", {
    cls: "atom-finance-range-input",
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
  refreshDrillRegion: () => void
): void {
  const path = sign === "income" ? state.incomePath : state.expensePath;
  const buckets = buildFinanceBuckets(rows, sign, path);
  const module = ViewKit.renderModuleShell(container, {
    title,
    count: buckets.length,
    detail: `${financePathLabel(path)} · ${sign === "income" ? "收入" : "支出"}`
  });
  renderFinanceDrillHeader(module, sign, path, state, refreshDrillRegion);
  const chartHost = module.createDiv({ cls: "atom-finance-drill-chart" });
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
      refreshDrillRegion();
    }
  });
}

function renderFinanceDrillHeader(
  container: HTMLElement,
  sign: "expense" | "income",
  path: string[],
  state: FinanceAnalysisState,
  refreshDrillRegion: () => void
): void {
  const bar = container.createDiv({ cls: "atom-finance-drill-bar" });
  const crumbs = bar.createDiv({ cls: "atom-finance-crumbs" });
  crumbs.createDiv({ cls: "atom-finance-crumb-label", text: financePathLabel(path) });
  const actions = bar.createDiv({ cls: "atom-finance-drill-actions" });
  const back = actions.createEl("button", { cls: "atom-finance-drill-chip", text: "上一级", attr: { type: "button" } }) as HTMLButtonElement;
  const reset = actions.createEl("button", { cls: "atom-finance-drill-chip", text: "重置", attr: { type: "button" } }) as HTMLButtonElement;
  back.disabled = path.length === 0;
  back.addEventListener("click", () => {
    if (!path.length) return;
    if (sign === "income") state.incomePath = path.slice(0, -1);
    else state.expensePath = path.slice(0, -1);
    state.focus = sign;
    refreshDrillRegion();
  });
  reset.addEventListener("click", () => {
    if (sign === "income") state.incomePath = [];
    else state.expensePath = [];
    state.focus = sign;
    refreshDrillRegion();
  });
}

function renderFinanceSelectedDetail(
  container: HTMLElement,
  context: { app: App },
  state: FinanceAnalysisState,
  rows: FinanceRow[]
): void {
  const selectedSign = state.focus;
  const activePath = selectedSign === "income" ? state.incomePath : state.expensePath;
  const selectedRows = filterFinanceRows(rows, selectedSign, activePath);
  const detailShell = ViewKit.renderModuleShell(container, {
    title: "下钻明细",
    count: selectedRows.length,
    detail: `${selectedSign === "income" ? "收入" : "支出"} · ${financePathLabel(activePath)} · ${formatMoney(selectedRows.reduce((sum, row) => sum + row.amount, 0))}`
  });
  renderFinanceDetailTable(detailShell, context, selectedRows);
}

function renderFinanceDetailTable(container: HTMLElement, context: { app: App }, rows: FinanceRow[]): void {
  const host = container.createDiv({ cls: "atom-table-scroll" });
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
    dashboardTab: financeDashboardTab(params.tab),
    expensePath: [],
    incomePath: []
  };
}

interface FinanceAnalysisState {
  startDate: string;
  endDate: string;
  focus: "expense" | "income";
  dashboardTab: FinanceDashboardTab;
  expensePath: string[];
  incomePath: string[];
}

type FinanceDashboardTab = "overview" | "category" | "compare" | "transactions" | "accounts";

function financeDashboardTab(value?: string): FinanceDashboardTab {
  if (value === "category") return "category";
  if (value === "compare" || value === "rank") return "compare";
  if (value === "transactions" || value === "top") return "transactions";
  if (value === "accounts" || value === "account") return "accounts";
  return "overview";
}

interface FinanceDrillBucket {
  label: string;
  amount: number;
  count: number;
  path: string[];
}

interface FinanceCategoryRankRow extends RankListRow {
  label: string;
  sign: "expense" | "income";
  amount: number;
  count: number;
  money: number;
  value: number;
}

interface FinanceCategoryComparisonRow extends RankListRow {
  label: string;
  sign: "expense" | "income";
  current: number;
  previous: number;
  delta: number;
  value: number;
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

function buildFinanceCategoryRankRows(rows: Array<Record<string, unknown>>, sign: "expense" | "income"): FinanceCategoryRankRow[] {
  const buckets = new Map<string, { amount: number; count: number }>();
  for (const row of rows) {
    const amount = Number(row.amount ?? 0);
    if (sign === "expense" && amount >= 0) continue;
    if (sign === "income" && amount <= 0) continue;
    const category = String(row.category ?? "未分类") || "未分类";
    const bucket = buckets.get(category) ?? { amount: 0, count: 0 };
    bucket.amount += amount;
    bucket.count += 1;
    buckets.set(category, bucket);
  }
  return [...buckets.entries()]
    .map(([label, bucket]) => ({
      label,
      sign,
      amount: bucket.amount,
      count: bucket.count,
      money: bucket.amount,
      value: Math.abs(bucket.amount),
      meta: `${bucket.count} 笔`
    }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "zh-CN"));
}

function buildFinanceCategoryComparisonRows(
  currentExpense: FinanceCategoryRankRow[],
  currentIncome: FinanceCategoryRankRow[],
  previousExpense: FinanceCategoryRankRow[],
  previousIncome: FinanceCategoryRankRow[]
): FinanceCategoryComparisonRow[] {
  const current = financeCategoryRankMap([...currentExpense, ...currentIncome]);
  const previous = financeCategoryRankMap([...previousExpense, ...previousIncome]);
  const keys = new Set([...current.keys(), ...previous.keys()]);
  return [...keys]
    .map((key) => {
      const currentRow = current.get(key);
      const previousRow = previous.get(key);
      const sign = currentRow?.sign ?? previousRow?.sign ?? "expense";
      const label = currentRow?.label ?? previousRow?.label ?? "未分类";
      const currentValue = Math.abs(currentRow?.amount ?? 0);
      const previousValue = Math.abs(previousRow?.amount ?? 0);
      const delta = currentValue - previousValue;
      return {
        label: `${sign === "expense" ? "支出" : "收入"} · ${label}`,
        sign,
        current: currentValue,
        previous: previousValue,
        delta,
        value: delta,
        meta: `本期 ${formatMoney(currentValue)} · 上期 ${formatMoney(previousValue)}`
      };
    })
    .filter((row) => row.current !== 0 || row.previous !== 0)
    .sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta) || left.label.localeCompare(right.label, "zh-CN"));
}

function buildFinanceComparisonRows(
  currentRows: Array<Record<string, unknown>>,
  previousRows: Array<Record<string, unknown>>
): FinanceCategoryComparisonRow[] {
  return buildFinanceCategoryComparisonRows(
    buildFinanceCategoryRankRows(currentRows, "expense"),
    buildFinanceCategoryRankRows(currentRows, "income"),
    buildFinanceCategoryRankRows(previousRows, "expense"),
    buildFinanceCategoryRankRows(previousRows, "income")
  );
}

function financeCategoryRankMap(rows: FinanceCategoryRankRow[]): Map<string, FinanceCategoryRankRow> {
  return new Map(rows.map((row) => [`${row.sign}:${row.label}`, row]));
}

function sumRankAbs(rows: FinanceCategoryRankRow[]): number {
  return rows.reduce((sum, row) => sum + Math.abs(row.amount), 0);
}

function formatSignedMoney(value: number): string {
  return `${value >= 0 ? "+" : ""}${formatMoney(value)}`;
}

function renderFinanceDashboard(
  container: HTMLElement,
  context: { app: App },
  analysis: { overview: LifeOSDataset; trend: LifeOSDataset; category: LifeOSDataset; account: LifeOSDataset; transactions: LifeOSDataset },
  comparison: { category: LifeOSDataset; transactions: LifeOSDataset } | undefined,
  state: FinanceAnalysisState,
  window: FinanceWindow,
  comparisonWindow?: FinanceWindow
): void {
  const host = container.createDiv({ cls: "atom-finance-dashboard-tabs" });
  const tabHost = host.createDiv({ cls: "atom-finance-dashboard-tabbar" });
  const body = host.createDiv({ cls: "atom-finance-dashboard-body" });
  const categoryRows = analysis.category.items as Array<Record<string, unknown>>;
  const accountRows = analysis.account.items as Array<Record<string, unknown>>;
  const transactionRows = analysis.transactions.items as Array<Record<string, unknown>>;
  const comparisonRows = (comparison?.transactions.items ?? []) as Array<Record<string, unknown>>;
  const compareCount = buildFinanceComparisonRows(transactionRows, comparisonRows).length;
  const render = () => {
    ViewKit.renderSegmentedControl(tabHost, {
      value: state.dashboardTab,
      ariaLabel: "财务分析视图切换",
      options: [
        { key: "overview", label: "总览", count: Number(analysis.overview.metrics?.count ?? transactionRows.length) },
        { key: "category", label: "分类", count: categoryRows.length },
        { key: "compare", label: "对比", count: compareCount },
        { key: "transactions", label: "交易", count: transactionRows.length },
        { key: "accounts", label: "钱包", count: accountRows.length }
      ],
      onChange: (next) => {
        state.dashboardTab = financeDashboardTab(next);
        render();
      }
    });
    body.empty();
    if (state.dashboardTab === "overview") renderFinanceOverview(body, context, analysis, window);
    if (state.dashboardTab === "category") renderFinanceCategoryPage(body, context, state, transactionRows as FinanceRow[], window, render);
    if (state.dashboardTab === "compare") renderFinanceComparePage(body, context, transactionRows, comparisonRows, window, comparisonWindow);
    if (state.dashboardTab === "transactions") renderFinanceTransactionsPage(body, context, transactionRows);
    if (state.dashboardTab === "accounts") renderFinanceAccountChart(body, context, accountRows);
  };
  render();
}

function renderFinanceOverview(
  container: HTMLElement,
  context: { app: App },
  analysis: { trend: LifeOSDataset; category: LifeOSDataset; account: LifeOSDataset; transactions: LifeOSDataset },
  window: FinanceWindow
): void {
  const grid = container.createDiv({ cls: "atom-finance-overview-grid" });
  renderFinanceTrendChart(grid, analysis.trend.items as Array<Record<string, unknown>>);
  renderFinanceCategorySnapshot(grid, context, analysis.transactions.items as Array<Record<string, unknown>>, window);
}

function renderFinanceCategorySnapshot(container: HTMLElement, context: { app: App }, rows: Array<Record<string, unknown>>, window: FinanceWindow): void {
  const expenseRows = buildFinanceCategoryRankRows(rows, "expense").slice(0, 8);
  const incomeRows = buildFinanceCategoryRankRows(rows, "income").slice(0, 8);
  const grid = container.createDiv({ cls: "atom-rank-grid atom-finance-category-snapshot" });
  renderFinanceCategoryRankColumn(grid, context, "支出快照", expenseRows, `${window.startDate} ~ ${window.endDate}`);
  renderFinanceCategoryRankColumn(grid, context, "收入快照", incomeRows, `${window.startDate} ~ ${window.endDate}`);
}

function renderFinanceCategoryPage(
  container: HTMLElement,
  context: { app: App },
  state: FinanceAnalysisState,
  rows: FinanceRow[],
  window: FinanceWindow,
  refresh: () => void
): void {
  const chartGrid = container.createDiv({ cls: "atom-finance-pie-grid" });
  renderFinanceDrillPanel(chartGrid, context, "expense", "支出分类", state, rows, refresh);
  renderFinanceDrillPanel(chartGrid, context, "income", "收入分类", state, rows, refresh);
  renderFinanceSelectedDetail(container, context, state, rows);
  renderFinanceCategoryRank(container, context, rows, window);
}

function renderFinanceCategoryChart(container: HTMLElement, context: { app: App }, rows: Array<Record<string, unknown>>): void {
  renderBarChartModule(container, context, {
    title: "分类收支图",
    detail: "按金额绝对值排序",
    rows: rows.map((item) => ({
      label: String(item.category ?? "未分类"),
      value: Number(item.amount ?? 0),
      meta: Number(item.amount ?? 0) >= 0 ? "收入分类" : "支出分类"
    })),
    valueLabel: formatMoney,
    className: "atom-finance-chart is-category"
  });
}

function renderFinanceAccountChart(container: HTMLElement, context: { app: App }, rows: Array<Record<string, unknown>>): void {
  renderBarChartModule(container, context, {
    title: "按钱包汇总",
    detail: "账户现金流 · 点击账户打开钱包对象",
    rows: rows.map((item) => ({
      label: String(item.method ?? "未归属账户"),
      value: Number(item.net ?? 0),
      meta: `收入 ${formatMoney(item.income ?? 0)} · 支出 ${formatMoney(item.expense ?? 0)} · ${Number(item.count ?? 0)} 笔`,
      target: String(item.walletPath ?? "")
    })),
    valueLabel: formatMoney,
    className: "atom-finance-chart is-account"
  });
}

function renderFinanceComparePage(
  container: HTMLElement,
  _context: { app: App },
  rows: Array<Record<string, unknown>>,
  previousRows: Array<Record<string, unknown>>,
  window: FinanceWindow,
  previousWindow?: FinanceWindow
): void {
  const current = financeDirectionTotals(rows);
  const previous = financeDirectionTotals(previousRows);
  ViewKit.renderMetricCards(container, {
    本期支出: formatMoney(-current.expense),
    支出变化: formatSignedMoney(current.expense - previous.expense),
    本期收入: formatMoney(current.income),
    收入变化: formatSignedMoney(current.income - previous.income),
    净流量变化: formatSignedMoney(current.net - previous.net)
  });
  LifeOSUICore.renderBoundedList(container, {
    title: "同期对比",
    items: buildFinanceComparisonRows(rows, previousRows),
    detail: previousWindow
      ? `本期 ${window.startDate} ~ ${window.endDate} · 上期 ${previousWindow.startDate} ~ ${previousWindow.endDate}`
      : "当前窗口没有可对比的上期范围",
    className: "atom-finance-compare-module",
    listClass: "atom-finance-compare-list",
    pageSize: 20,
    emptyTitle: "暂无同期对比",
    emptyDetail: "当前窗口和上期窗口都没有可对比的分类。当前日期范围需要同时有可识别的收支分类。",
    renderItem: renderFinanceCompareRow
  });
}

function financeDirectionTotals(rows: Array<Record<string, unknown>>): { income: number; expense: number; net: number; count: number } {
  return rows.reduce<{ income: number; expense: number; net: number; count: number }>((total, row) => {
    const amount = Number(row.amount ?? 0);
    if (amount > 0) total.income += amount;
    if (amount < 0) total.expense += Math.abs(amount);
    total.net += amount;
    total.count += 1;
    return total;
  }, { income: 0, expense: 0, net: 0, count: 0 });
}

function renderFinanceCompareRow(container: HTMLElement, row: FinanceCategoryComparisonRow): void {
  const direction = row.delta >= 0 ? "is-up" : "is-down";
  const item = container.createDiv({ cls: `atom-finance-compare-row ${direction}` });
  const main = item.createDiv({ cls: "atom-finance-compare-main" });
  main.createDiv({ cls: "atom-finance-compare-title", text: row.label });
  main.createDiv({
    cls: "atom-finance-compare-meta",
    text: `${row.sign === "expense" ? "支出分类" : "收入分类"} · 较上期${row.delta >= 0 ? "增加" : "减少"}`
  });
  const values = item.createDiv({ cls: "atom-finance-compare-values" });
  values.createDiv({ cls: "atom-finance-compare-value", text: `本期 ${formatMoney(row.current)}` });
  values.createDiv({ cls: "atom-finance-compare-value", text: `上期 ${formatMoney(row.previous)}` });
  values.createDiv({ cls: `atom-finance-compare-delta ${direction}`, text: `差额 ${formatSignedMoney(row.delta)}` });
}

function renderFinanceTransactionsPage(container: HTMLElement, context: { app: App }, rows: Array<Record<string, unknown>>): void {
  renderFinanceTopTransactions(container, context, rows);
  LifeOSUICore.renderRecordList(container, {
    app: context.app,
    title: "全部交易",
    items: rows,
    count: rows.length,
    detail: "按当前时间窗口展示 · 下滚自动加载",
    className: "atom-finance-all-transactions",
    pageSize: 30,
    emptyTitle: "暂无交易",
    emptyDetail: "当前时间窗口没有可展示的财务记录。",
    displayText: (item) => String(item.displayText ?? item.cleanText ?? item.day ?? "交易"),
    date: (item) => String(item.day ?? ""),
    tags: (item) => Array.isArray(item.tags) ? item.tags.map(String) : [],
    amount: (item) => Number(item.amount ?? 0),
    source: (item) => ({
      sourcePath: String(item.sourcePath ?? ""),
      line: Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
      occurredAt: Number.isFinite(Number(item.occurredAt)) ? Number(item.occurredAt) : undefined
    })
  });
}

function renderFinanceTopTransactions(container: HTMLElement, context: { app: App }, rows: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "atom-rank-grid atom-finance-top-grid" });
  renderFinanceTopTransactionColumn(grid, context, "支出 Top 10", rows
    .filter((item) => Number(item.amount ?? 0) < 0)
    .sort((left, right) => Math.abs(Number(right.amount ?? 0)) - Math.abs(Number(left.amount ?? 0)))
    .slice(0, 10), "按支出金额绝对值排序");
  renderFinanceTopTransactionColumn(grid, context, "收入 Top 10", rows
    .filter((item) => Number(item.amount ?? 0) > 0)
    .sort((left, right) => Number(right.amount ?? 0) - Number(left.amount ?? 0))
    .slice(0, 10), "按收入金额排序");
}

function renderFinanceTopTransactionColumn(
  container: HTMLElement,
  context: { app: App },
  title: string,
  rows: Array<Record<string, unknown>>,
  detail: string
): void {
  LifeOSUICore.renderRecordList(container, {
    app: context.app,
    title,
    items: rows,
    count: rows.length,
    detail,
    className: "atom-finance-top-list",
    pageSize: 10,
    emptyTitle: `暂无${title}`,
    emptyDetail: "当前窗口内没有对应方向的交易。",
    displayText: (item) => String(item.displayText ?? item.cleanText ?? item.day ?? "交易"),
    date: (item) => String(item.day ?? ""),
    tags: (item) => Array.isArray(item.tags) ? item.tags.map(String) : [],
    amount: (item) => Number(item.amount ?? 0),
    source: (item) => ({
      sourcePath: String(item.sourcePath ?? ""),
      line: Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
      occurredAt: Number.isFinite(Number(item.occurredAt)) ? Number(item.occurredAt) : undefined
    })
  });
}

function renderFinanceCategoryRank(
  container: HTMLElement,
  context: { app: App },
  rows: Array<Record<string, unknown>>,
  window: FinanceWindow
): void {
  const expenseRows = buildFinanceCategoryRankRows(rows, "expense");
  const incomeRows = buildFinanceCategoryRankRows(rows, "income");
  const grid = container.createDiv({ cls: "atom-rank-grid atom-finance-category-rank-grid" });
  renderFinanceCategoryRankColumn(grid, context, "支出分类排行", expenseRows, `${window.startDate} ~ ${window.endDate} · 支出 ${formatMoney(-sumRankAbs(expenseRows))}`);
  renderFinanceCategoryRankColumn(grid, context, "收入分类排行", incomeRows, `${window.startDate} ~ ${window.endDate} · 收入 ${formatMoney(sumRankAbs(incomeRows))}`);
}

function renderFinanceCategoryRankColumn(
  container: HTMLElement,
  context: { app: App },
  title: string,
  rows: FinanceCategoryRankRow[],
  detail: string
): void {
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: rows.length,
    detail
  });
  ViewKit.renderRankList(body, {
    app: context.app,
    rows,
    label: title,
    pageSize: 10,
    emptyText: `暂无${title}`,
    formatMeta: (row) => `${row.count ?? 0} 笔`,
    formatValue: (_value, row) => formatMoney(row.money ?? 0)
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
    className: "atom-finance-trend",
    svgClassName: "atom-finance-trend-svg",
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

function previousFinanceWindow(window: FinanceWindow): FinanceWindow | undefined {
  const start = parseDayKey(window.startDate);
  const end = parseDayKey(window.endDate);
  if (!start || !end || end.getTime() < start.getTime()) return undefined;
  const spanDays = Math.max(1, Math.round((startOfLocalDay(end).getTime() - startOfLocalDay(start).getTime()) / 86400000) + 1);
  const previousEnd = addDays(startOfLocalDay(start), -1);
  const previousStart = addDays(previousEnd, -(spanDays - 1));
  return { startDate: dateInputValue(previousStart), endDate: dateInputValue(previousEnd) };
}

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderFinanceDailySummary(container: HTMLElement, dataset: LifeOSDataset, window?: FinanceWindow): void {
  const rows = (dataset.items as Array<Record<string, unknown>>).map((item) => financeDailyToViewItem(item, formatMoney));
  const shell = container.createDiv({ cls: "atom-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "atom-activity-body" });
  const renderRows = (visible: Array<Record<string, unknown>>) => {
    body.empty();
    const total = visible.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit.renderModuleShell(body, {
      title: "日汇总",
      count: visible.length,
      detail: `${window ? `${window.startDate} ~ ${window.endDate} · ` : ""}筛选合计 ${formatMoney(total)}`
    });
    const tableHost = moduleBody.createDiv({ cls: "atom-table-scroll" });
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

