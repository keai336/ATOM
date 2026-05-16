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

export function registerFinanceAnalysisView(
  registry: ViewRegistry
): void {
  registry.register("finance-analysis", async (container, context) => {
      const window = defaultFinanceWindow();
      const analysis = await context.consumers.finance.analysisWindow(window);
      const overview = analysis.overview;
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            key: "finance-metrics",
            priority: "primary",
            render: (host) => {
              host.createDiv({ cls: "lifeos-view-meta", text: `统计窗口 ${window.startDate} ~ ${window.endDate}` });
              ViewKit.renderMetricCards(host, {
                收入: formatMoney(overview.metrics?.income ?? 0),
                支出: formatMoney(overview.metrics?.expense ?? 0),
                净流量: formatMoney(overview.metrics?.net ?? 0),
                交易数: String(overview.metrics?.count ?? 0)
              });
            }
          },
          { key: "finance-dashboard", priority: "primary", render: (host) => renderFinanceDashboard(host, context, analysis) },
          { key: "finance-category", priority: "secondary", render: (host) => renderFinanceCategoryBreakdown(host, context, analysis.category, window) },
          { key: "finance-daily", priority: "secondary", render: (host) => renderFinanceDailySummary(host, analysis.daily, window) }
        ]
      });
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

