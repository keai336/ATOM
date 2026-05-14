import type { App } from "obsidian";
import type { ViewRegistry } from "../view-registry";
import * as Shared from "./shared";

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

export function registerWalletCollectionView(
  registry: ViewRegistry
): void {
  registry.register("wallet-collection", async (container, context) => {
      const dataset = await context.consumers.wallet.collection();
      const items = dataset.items as Array<Record<string, unknown>>;
      ViewKit.renderMetricCards(container, {
        钱包数: items.length,
        总余额: formatMoney(dataset.metrics?.totalBalance ?? 0),
        负债: formatMoney(-Number(dataset.metrics?.liabilities ?? 0)),
        可用信用: formatMoney(dataset.metrics?.availableCredit ?? 0),
        未来账单: String(dataset.metrics?.futureBillCount ?? 0)
      });
      renderWalletDashboard(container, context, items, dataset);
      renderCashFlowPrediction(container, items, dataset);
      const rosterItems = items.map(objectSummaryFilterItem);
      LifeOSUICore.renderRoster(container, {
        title: "钱包详情",
        items: rosterItems,
        columns: walletRosterColumns(),
        app: context.app,
        sourcePath: (item) => String(item.sourcePath ?? ""),
        sourceLine: (item) => Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
        mobileCard: {
          title: (item) => String(item.name ?? "未命名钱包"),
          subtitle: (item) => walletRosterSubtitle(item),
          stats: [
            { label: "余额", value: (item) => formatMoney(item.balance) },
            { label: "负债", value: (item) => formatMoney(-Number(item.liabilities ?? 0)) },
            { label: "可用信用", value: (item) => formatMoney(item.availableCredit) },
            { label: "关联原子", value: (item) => String(item.atomCount ?? 0) }
          ]
        },
        filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
        sort: walletRosterSortFields(),
        pageSize: 20,
        storageKey: "wallet-collection",
        placeholder: "筛选钱包或业务标签"
      });
    });
}

function renderWalletDashboard(
  container: HTMLElement,
  context: { app: App },
  items: Array<Record<string, unknown>>,
  dataset: { futureBills?: WalletBill[]; cashBalance?: number }
): void {
  const grid = container.createDiv({ cls: "lifeos-chart-grid lifeos-wallet-dashboard" });
  const assetRows = items.map((item) => ({
    label: String(item.name ?? "未命名钱包"),
    value: Number(item.balance ?? 0),
    meta: `负债 ${formatMoney(-Number(item.liabilities ?? 0))} · 可用 ${formatMoney(item.availableCredit ?? 0)}`,
    target: String(item.sourcePath ?? "")
  }));
  renderBarChartModule(grid, context, {
    title: "钱包资产分布",
    detail: `现金口径 ${formatMoney(dataset.cashBalance ?? 0)}`,
    rows: assetRows,
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-wallet"
  });

  const debtRows = items
    .map((item) => ({
      label: String(item.name ?? "未命名钱包"),
      value: -Number(item.liabilities ?? 0),
      meta: `未来账单 ${Number(item.futureBillCount ?? 0)} 笔`,
      target: String(item.sourcePath ?? "")
    }))
    .filter((row) => row.value !== 0);
  renderBarChartModule(grid, context, {
    title: "负债与授信",
    detail: debtRows.length ? "按负债绝对值排序" : "暂无负债",
    rows: debtRows,
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-debt"
  });

  const billRows = [...(dataset.futureBills ?? [])]
    .sort((left, right) => String(left.date ?? "").localeCompare(String(right.date ?? "")))
    .slice(0, 12)
    .map((bill) => ({
      label: `${formatShortDate(bill.date)} ${bill.wallet ?? "钱包"}`,
      value: Number(bill.value ?? 0),
      meta: String(bill.displayText ?? bill.description ?? ""),
      target: String(bill.sourcePath ?? ""),
      line: bill.line,
      occurredAt: dateToTime(bill.date)
    }));
  renderBarChartModule(grid, context, {
    title: "未来现金流",
    detail: `${billRows.length} 笔近期账单`,
    rows: billRows,
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-cashflow"
  });
}

function renderCashFlowPrediction(
  container: HTMLElement,
  items: Array<Record<string, unknown>>,
  dataset: { futureBills?: WalletBill[]; cashBalance?: number; metrics?: Record<string, unknown> }
): void {
  const cashBalance = Number(dataset.cashBalance ?? dataset.metrics?.cashBalance ?? dataset.metrics?.totalBalance ?? 0);
  const positiveBalance = items.reduce((sum, item) => {
    const bal = Number(item.balance ?? 0);
    return bal > 0 ? sum + bal : sum;
  }, 0);
  const startBalance = cashBalance || positiveBalance;
  const futureBills = [...(dataset.futureBills ?? [])]
    .filter((bill) => bill.date)
    .sort((left, right) => String(left.date ?? "").localeCompare(String(right.date ?? "")));

  // Estimate daily consumption from recent bills if no explicit config
  const totalFutureOutflow = futureBills.reduce((sum, bill) => {
    const v = Number(bill.value ?? 0);
    return v < 0 ? sum + Math.abs(v) : sum;
  }, 0);
  const billSpanDays = futureBills.length > 1
    ? Math.max(1, Math.ceil((Date.parse(String(futureBills[futureBills.length - 1].date)) - Date.parse(String(futureBills[0].date))) / 86400000))
    : 30;
  const estimatedDailyConsumption = totalFutureOutflow > 0 ? totalFutureOutflow / billSpanDays : 20;
  const predictionDays = 180;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Build prediction points
  const billAmountsByDay = new Map<string, number>();
  const billDetailsByDay = new Map<string, WalletBill[]>();
  for (const bill of futureBills) {
    const day = String(bill.date ?? "").slice(0, 10);
    if (!day) continue;
    billAmountsByDay.set(day, (billAmountsByDay.get(day) ?? 0) + Number(bill.value ?? 0));
    billDetailsByDay.set(day, [...(billDetailsByDay.get(day) ?? []), bill]);
  }

  const points: Array<{ key: string; label: string; values: Record<string, number>; meta?: Record<string, unknown> }> = [];
  let balance = startBalance;
  let zeroDay: string | null = null;

  for (let offset = 0; offset <= predictionDays; offset += 1) {
    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    if (offset > 0) {
      balance -= estimatedDailyConsumption;
      const dayBill = billAmountsByDay.get(key);
      if (dayBill !== undefined) balance += dayBill;
    }

    // Sample weekly to keep chart readable
    if (offset % 7 === 0 || offset === predictionDays || (zeroDay === null && balance <= 0)) {
      points.push({
        key,
        label: key,
        values: { balance: Math.round(balance * 100) / 100 },
        meta: {
          bills: billDetailsByDay.get(key) ?? [],
          estimatedDailyConsumption
        }
      });
    }

    if (zeroDay === null && balance <= 0) zeroDay = key;
  }

  const zeroLabel = zeroDay
    ? `❗ 预计 ${zeroDay} 耗尽`
    : `${predictionDays} 天后余额 ${formatMoney(balance)}`;

  LifeOSUICore.renderLineChart(container, {
    title: "现金流预测",
    count: points.length,
    detail: `日均消耗 ${formatMoney(estimatedDailyConsumption)} · ${zeroLabel}`,
    height: 450,
    className: "lifeos-finance-trend lifeos-cashflow-prediction",
    svgClassName: "lifeos-finance-trend-svg",
    scale: "diverging",
    points,
    series: [
      { key: "balance", label: "预测余额", radius: 0, hitRadius: 15, tension: 0.4, fill: true, className: "lifeos-finance-trend-line is-net", pointClassName: "lifeos-finance-trend-point is-net" }
    ],
    valueLabel: formatMoney,
    emptyTitle: "暂无预测数据",
    emptyDetail: "当前没有可用于预测的钱包余额数据。",
    pointLabel: (point, series) => cashFlowPredictionTooltip(point, series),
    thresholds: [{ value: 1000, label: "安全水位线" }]
  });
}

function cashFlowPredictionTooltip(point: { key: string; label?: string; values: Record<string, number>; meta?: Record<string, unknown> }, series: { key: string; label: string }): string[] {
  const lines = [`${point.label ?? point.key} ${series.label} ${formatMoney(point.values[series.key] ?? 0)}`];
  const daily = Number(point.meta?.estimatedDailyConsumption ?? 0);
  if (daily > 0) lines.push(`估算日消耗 ${formatMoney(-daily)}`);
  const bills = Array.isArray(point.meta?.bills) ? point.meta.bills as WalletBill[] : [];
  for (const bill of bills.slice(0, 6)) {
    const amount = Number(bill.value ?? 0);
    const wallet = String(bill.wallet ?? "钱包");
    const label = amount >= 0 ? "收入" : "支出";
    lines.push(`${label} ${wallet} ${formatMoney(amount)}`);
  }
  if (bills.length > 6) lines.push(`另 ${bills.length - 6} 笔变动`);
  return lines;
}

function renderWalletRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule(grid, context, "余额排行", rankRows(items, "balance", {
    valueAsMoney: true,
    absolute: true,
    meta: (item) => String(item.sourcePath ?? "")
  }));
  renderRankModule(grid, context, "负债排行", rankRows(items, "liabilities", {
    valueAsMoney: true,
    absolute: true,
    meta: (item) => `可用信用 ${formatMoney(item.availableCredit ?? 0)}`
  }));
}

function walletRosterColumns() {
  return [
    { key: "name", label: "钱包" },
    { key: "balance", label: "余额", format: formatMoney, numeric: true },
    { key: "liabilities", label: "负债", format: (value: unknown) => formatMoney(-Number(value ?? 0)), numeric: true },
    { key: "availableCredit", label: "可用信用", format: formatMoney, numeric: true },
    { key: "futureBillCount", label: "未来账单" },
    { key: "atomCount", label: "关联原子" }
  ];
}

function walletRosterSortFields(): FilterSortOption[] {
  return [
    { key: "balance", label: "按余额", numeric: true, absolute: true, direction: "desc" },
    { key: "liabilities", label: "按负债", numeric: true, absolute: true, direction: "desc" },
    { key: "availableCredit", label: "按可用信用", numeric: true, absolute: true, direction: "desc" },
    { key: "atomCount", label: "按关联原子", numeric: true, direction: "desc" }
  ];
}

function walletRosterSubtitle(item: Record<string, unknown>): string {
  const futureBillCount = Number(item.futureBillCount ?? 0);
  if (futureBillCount > 0) return `${futureBillCount} 个未来账单`;
  const transactionCount = Number(item.transactionCount ?? 0);
  if (transactionCount > 0) return `${transactionCount} 笔交易`;
  return String(item.objectType ?? "wallet");
}

