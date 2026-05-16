import type { App } from "obsidian";
import type { ViewRegistry } from "../../../view/view-registry";
import * as Shared from "../../../view/views/shared";

type WalletBill = Shared.WalletBill;

interface PredictionOptions {
  dailyConsumption: number;
  predictionDays: number;
  safetyLevel: number;
}

interface WalletBillGroup {
  key: string;
  date: string;
  wallet: string;
  walletPath: string;
  value: number;
  bills: WalletBill[];
  sourcePath?: string;
  line?: number;
}

const {
  ViewKit,
  LifeOSUICore,
  formatMoney,
  formatShortDate,
  currentFilePath,
  pathBaseName,
  objectSummaryFilterItem,
  renderDebugPanelIfRequested
} = Shared;

const WALLET_COLLECTION_LINKS = [
  { label: "钱包集合", sourcePath: "聚合/钱包集合.md" },
  { label: "财务分析", sourcePath: "聚合/财务分析.md" },
  { label: "生活成本", sourcePath: "聚合/生活成本.md" },
  { label: "财务应用集", sourcePath: "聚合/财务应用集.md" }
];

export function registerWalletCollectionView(registry: ViewRegistry): void {
  registry.register("wallet-collection", async (container, context, params) => {
    const startedAt = perfNow();
    const dataset = await context.consumers.wallet.collection();
    const items = dataset.items as Array<Record<string, unknown>>;
    const futureBills = ((dataset as unknown as Record<string, unknown>).futureBills ?? []) as WalletBill[];
    const metrics = dataset.metrics ?? {};
    const prediction = predictionOptions(params);

    renderWalletCollectionBar(container, context);
    ViewKit.renderMetricCards(container, {
      钱包数: Number(metrics.wallets ?? dataset.items.length),
      当前余额: formatMoney(metrics.totalBalance ?? 0),
      现金流: formatMoney(metrics.cashBalance ?? 0),
      贷款: formatMoney(-Number(metrics.liabilities ?? 0)),
      可用额度: formatMoney(metrics.availableCredit ?? 0),
      近期账单: String(metrics.futureBillCount ?? futureBills.length)
    });
    renderPredictionHeader(container, metrics, futureBills, prediction);

    const grid = container.createDiv({ cls: "lifeos-wallet-js-layout" });
    const left = grid.createDiv({ cls: "lifeos-wallet-js-column is-bills" });
    const right = grid.createDiv({ cls: "lifeos-wallet-js-column is-wallets" });
    renderWalletUpcomingBills(left, context, futureBills, metrics);
    renderWalletOverview(right, context, items);

    renderDebugPanelIfRequested(container, params, dataset, "WalletCollection Debug");
    recordMetric(dataset, "telemetry.walletDomRenderMs", elapsedMs(startedAt));
  });
}

function renderWalletCollectionBar(container: HTMLElement, context: { app: App }): void {
  const activePath = currentFilePath({ app: context.app }) ?? "";
  const bar = container.createDiv({ cls: "lifeos-wallet-collection-bar" });
  for (const link of WALLET_COLLECTION_LINKS) {
    const button = bar.createEl("button", {
      cls: `lifeos-wallet-collection-chip${pathBaseName(activePath) === pathBaseName(link.sourcePath) ? " is-active" : ""}`,
      text: link.label,
      attr: { type: "button" }
    });
    ViewKit.bindSourceOpen(context.app, button, { sourcePath: link.sourcePath });
  }
}

function renderPredictionHeader(
  container: HTMLElement,
  metrics: Record<string, unknown>,
  bills: WalletBill[],
  options: PredictionOptions
): void {
  const host = container.createDiv({ cls: "lifeos-wallet-prediction" });
  const controls = host.createDiv({ cls: "lifeos-wallet-prediction-controls" });
  const dailyInput = renderNumberInput(controls, "日消费", options.dailyConsumption, 0, 1);
  const daysInput = renderNumberInput(controls, "预测天数", options.predictionDays, 1, 1);
  const safetyInput = renderNumberInput(controls, "安全水位", options.safetyLevel, 0, 100);
  const result = host.createDiv({ cls: "lifeos-wallet-prediction-result" });
  const chartHost = container.createDiv({ cls: "lifeos-wallet-prediction-chart" });

  const update = () => {
    const dailyConsumption = numberFromInput(dailyInput, options.dailyConsumption);
    const predictionDays = Math.max(1, Math.round(numberFromInput(daysInput, options.predictionDays)));
    const safetyLevel = numberFromInput(safetyInput, options.safetyLevel);
    const projected = projectWalletCollection(metrics, bills, { dailyConsumption, predictionDays, safetyLevel });
    result.empty();
    result.createDiv({ cls: "lifeos-wallet-prediction-item", text: `预测期末余额 ${formatMoney(projected.projectedBalance)}` });
    result.createDiv({ cls: "lifeos-wallet-prediction-item", text: `预测可用额度 ${formatMoney(projected.projectedAvailableCredit)}` });
    result.createDiv({ cls: "lifeos-wallet-prediction-item", text: `可支撑 ${projected.sustainableDays} 天` });
    result.createDiv({ cls: `lifeos-wallet-prediction-item ${projected.isBelowSafety ? "is-warning" : ""}`, text: projected.depletionText });
    chartHost.empty();
    renderPredictionChart(chartHost, metrics, bills, { dailyConsumption, predictionDays, safetyLevel });
  };
  for (const input of [dailyInput, daysInput, safetyInput]) input.addEventListener("input", update);
  update();
}

function renderNumberInput(container: HTMLElement, label: string, value: number, min: number, step: number): HTMLInputElement {
  const wrap = container.createDiv({ cls: "lifeos-wallet-prediction-field" });
  wrap.createEl("span", { cls: "lifeos-wallet-prediction-label", text: label });
  const input = wrap.createEl("input", {
    cls: "lifeos-wallet-prediction-input",
    attr: { type: "number", min: String(min), step: String(step), value: String(value) }
  }) as HTMLInputElement;
  input.value = String(value);
  return input;
}

function renderPredictionChart(
  container: HTMLElement,
  metrics: Record<string, unknown>,
  bills: WalletBill[],
  options: PredictionOptions
): void {
  const points = walletProjectionPoints(metrics, bills, options);
  LifeOSUICore.renderLineChart(container, {
    title: "余额预测",
    count: points.length,
    detail: `日消费 ${formatMoney(options.dailyConsumption)} · 预测 ${options.predictionDays} 天`,
    height: 230,
    className: "lifeos-wallet-forecast-chart",
    points,
    series: [
      { key: "balance", label: "预测余额", radius: 2, hitRadius: 12, fill: true, tension: 0.28 }
    ],
    valueLabel: formatMoney,
    emptyTitle: "暂无预测曲线",
    emptyDetail: "当前没有可用于绘制的钱包余额数据。",
    thresholds: options.safetyLevel > 0 ? [{ value: options.safetyLevel, label: "安全水位" }] : [],
    pointLabel: (point) => {
      const lines = [`${point.label ?? point.key} 余额 ${formatMoney(point.values.balance ?? 0)}`];
      const dailyCost = Number(point.meta?.dailyCost ?? 0);
      if (dailyCost !== 0) lines.push(`日消费 ${formatMoney(-dailyCost)}`);
      const billNet = Number(point.meta?.billNet ?? 0);
      if (billNet !== 0) {
        lines.push(`账单变动 ${formatMoney(billNet)}`);
        const details = Array.isArray(point.meta?.details) ? point.meta.details : [];
        for (const detail of details.slice(0, 8)) lines.push(String(detail));
        if (details.length > 8) lines.push(`另 ${details.length - 8} 笔变动`);
      }
      return lines;
    }
  });
}

function walletProjectionPoints(metrics: Record<string, unknown>, bills: WalletBill[], options: PredictionOptions): Array<{
  key: string;
  label: string;
  values: Record<string, number>;
  meta: Record<string, unknown>;
}> {
  const days = Math.max(1, Math.round(Number(options.predictionDays ?? 1)));
  const daily = Math.max(0, Number(options.dailyConsumption ?? 0));
  const start = startOfDay(new Date());
  const billsByDay = new Map<string, { value: number; details: string[] }>();
  for (const bill of bills) {
    const key = normalizeDateKey(String(bill.date ?? ""));
    if (!key) continue;
    const current = billsByDay.get(key) ?? { value: 0, details: [] };
    const value = Number(bill.value ?? 0);
    current.value += value;
    current.details.push(`${bill.wallet ?? "钱包"} · ${bill.displayText ?? bill.description ?? "账单"} ${formatMoney(value)}`);
    billsByDay.set(key, current);
  }
  const points = [];
  let balance = Number(metrics.totalBalance ?? 0);
  const sampleEvery = Math.max(1, Math.ceil(days / 60));
  for (let offset = 0; offset <= days; offset += 1) {
    const day = addDays(start, offset);
    const key = dateKey(day);
    const billChange = billsByDay.get(key) ?? { value: 0, details: [] };
    const billNet = billChange.value;
    if (offset > 0) balance -= daily;
    balance += billNet;
    const shouldSample = offset === 0 || offset === days || offset % sampleEvery === 0 || billNet !== 0;
    if (shouldSample) {
      points.push({
        key,
        label: key,
        values: { balance: Math.round(balance * 100) / 100 },
        meta: { billNet, details: billChange.details, dailyCost: offset > 0 ? daily : 0 }
      });
    }
  }
  return points;
}

function projectWalletCollection(
  metrics: Record<string, unknown>,
  bills: WalletBill[],
  options: PredictionOptions,
  today = new Date()
): { projectedBalance: number; projectedAvailableCredit: number; sustainableDays: number; depletionText: string; isBelowSafety: boolean } {
  const totalBalance = Number(metrics.totalBalance ?? 0);
  const availableCredit = Number(metrics.availableCredit ?? totalBalance);
  const daily = Math.max(0, Number(options.dailyConsumption ?? 0));
  const days = Math.max(1, Math.round(Number(options.predictionDays ?? 1)));
  const safety = Math.max(0, Number(options.safetyLevel ?? 0));
  const todayStart = startOfDay(today).getTime();
  const horizon = addDays(startOfDay(today), days).getTime();
  const futureNet = bills.reduce((sum, bill) => {
    const date = Date.parse(String(bill.date ?? ""));
    if (!Number.isFinite(date) || date < todayStart || date > horizon) return sum;
    return sum + Number(bill.value ?? 0);
  }, 0);
  const projectedBalance = totalBalance + futureNet - daily * days;
  const projectedAvailableCredit = availableCredit + futureNet - daily * days;
  const sustainableBase = availableCredit + futureNet - safety;
  const sustainableDays = daily > 0 ? Math.max(0, Math.floor(sustainableBase / daily)) : Number.POSITIVE_INFINITY;
  const isBelowSafety = projectedAvailableCredit < safety;
  const depletionText = daily <= 0
    ? "未设置日消费"
    : sustainableDays >= days
      ? `${days} 天内高于安全水位`
      : `预计 ${dateKey(addDays(today, sustainableDays))} 触及安全水位`;
  return {
    projectedBalance,
    projectedAvailableCredit,
    sustainableDays: Number.isFinite(sustainableDays) ? sustainableDays : 9999,
    depletionText,
    isBelowSafety
  };
}

function renderWalletUpcomingBills(
  container: HTMLElement,
  context: { app: App },
  bills: WalletBill[],
  metrics: Record<string, unknown>
): void {
  const groups = groupWalletBills(bills);
  const body = ViewKit.renderModuleShell(container, {
    title: "资金雷达",
    count: groups.length,
    detail: `未来流入 ${formatMoney(metrics.futureInflow ?? 0)} · 未来流出 ${formatMoney(metrics.futureOutflow ?? 0)}`
  });
  if (!groups.length) {
    ViewKit.renderEmptyState(body, "近期无待办账单", "当前钱包集合没有未来还款或入账提醒。");
    return;
  }
  const list = body.createDiv({ cls: "lifeos-bill-list lifeos-wallet-bill-list" });
  for (const group of groups.slice(0, 50)) {
    const amount = Number(group.value ?? 0);
    const row = list.createDiv({ cls: "lifeos-bill-row lifeos-wallet-bill-row" });
    row.setAttribute("title", billGroupTooltip(group));
    if (group.sourcePath) ViewKit.bindSourceOpen(context.app, row, { sourcePath: group.sourcePath, line: group.line });
    row.createDiv({ cls: "lifeos-bill-date", text: formatShortDate(group.date) });
    const main = row.createDiv({ cls: "lifeos-bill-main" });
    renderBillGroupTitle(main, context, group);
    renderWalletLink(main, context, group);
    row.createDiv({
      cls: `lifeos-bill-amount ${amount >= 0 ? "is-income" : "is-expense"}`,
      text: formatMoney(amount)
    });
    if (group.sourcePath) {
      const source = row.createDiv({ cls: "lifeos-bill-source" });
      ViewKit.renderSourceRef(context.app, source, { sourcePath: group.sourcePath, line: group.line });
    }
  }
}

function renderBillGroupTitle(container: HTMLElement, context: { app: App }, group: WalletBillGroup): void {
  const title = container.createDiv({ cls: "lifeos-bill-title" });
  const bill = group.bills[0];
  if (!bill || group.bills.length > 1) {
    title.textContent = `${group.bills.length}笔账单`;
    return;
  }
  ViewKit.renderDisplayParts(context.app, title, bill.displayParts ?? [], String(bill.displayText ?? bill.description ?? "未命名账单"));
}

function renderWalletLink(container: HTMLElement, context: { app: App }, group: WalletBillGroup): void {
  const meta = container.createDiv({ cls: "lifeos-bill-meta" });
  LifeOSUICore.renderOpenableText(meta, {
    app: context.app,
    text: group.wallet,
    sourcePath: openableWalletPath(group),
    className: "lifeos-bill-wallet-link"
  });
}

function openableWalletPath(group: WalletBillGroup): string | undefined {
  const path = String(group.walletPath ?? "").trim();
  if (!path || path === group.wallet) return undefined;
  return path;
}

function renderWalletOverview(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  LifeOSUICore.renderRoster(container, {
    title: "钱包详情",
    items: items.map(objectSummaryFilterItem),
    columns: [
      { key: "name", label: "钱包" },
      { key: "currentBalance", label: "综合", format: formatMoney, numeric: true },
      { key: "positiveBalance", label: "正值", format: formatMoney, numeric: true },
      { key: "debt", label: "负债", format: formatMoney, numeric: true },
      { key: "creditLimit", label: "信用", format: formatMoney, numeric: true },
      { key: "tags", label: "标签", format: (_value, item) => walletOverviewTags(item) }
    ],
    app: context.app,
    sourcePath: (item) => String(item.sourcePath ?? ""),
    sourceLine: (item) => Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
    mobileCard: {
      title: (item) => String(item.name ?? "未命名钱包"),
      subtitle: (item) => walletOverviewTags(item),
      stats: [
        { label: "综合", value: (item) => formatMoney(item.currentBalance ?? item.balance ?? 0) },
        { label: "正值", value: (item) => formatMoney(item.positiveBalance ?? 0) },
        { label: "负债", value: (item) => formatMoney(item.debt ?? 0) },
        { label: "信用", value: (item) => formatMoney(item.creditLimit ?? 0) }
      ]
    },
    filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
    sort: [
      { key: "currentBalance", label: "净值", numeric: true, absolute: true, direction: "desc" },
      { key: "positiveBalance", label: "正值", numeric: true, absolute: true, direction: "desc" },
      { key: "debt", label: "负债", numeric: true, absolute: true, direction: "desc" },
      { key: "creditLimit", label: "信用", numeric: true, absolute: true, direction: "desc" }
    ],
    pageSize: 30,
    storageKey: "wallet-collection:overview",
    placeholder: "搜索钱包"
  });
}

function groupWalletBills(bills: WalletBill[]): WalletBillGroup[] {
  const groups = new Map<string, WalletBillGroup>();
  for (const bill of bills) {
    const date = normalizeDateKey(String(bill.date ?? ""));
    if (!date) continue;
    const wallet = String(bill.wallet ?? "钱包");
    const walletPath = String(bill.walletPath ?? wallet);
    const key = `${date}|${walletPath || wallet}`;
    const group = groups.get(key) ?? {
      key,
      date,
      wallet,
      walletPath,
      value: 0,
      bills: [],
      sourcePath: bill.sourcePath,
      line: bill.line
    };
    group.value += Number(bill.value ?? 0);
    group.bills.push(bill);
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => Date.parse(left.date) - Date.parse(right.date) || left.wallet.localeCompare(right.wallet));
}

function billGroupTooltip(group: WalletBillGroup): string {
  return [
    `${group.date} ${group.wallet} ${formatMoney(group.value)}`,
    ...group.bills.map((bill) => `${bill.displayText ?? bill.description ?? "账单"} ${formatMoney(bill.value ?? 0)}`)
  ].join("\n");
}

function walletOverviewTags(item: Record<string, unknown>): string {
  const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
  return tags.filter((tag) => tag && tag !== "钱包").slice(0, 3).join(" · ") || "标准";
}

function predictionOptions(params: Record<string, string>): PredictionOptions {
  return {
    dailyConsumption: numberParam(params, ["dailyConsumption", "daily", "dayCost", "costPerDay", "日消费"], 0),
    predictionDays: Math.max(1, Math.round(numberParam(params, ["predictionDays", "days", "predictDays", "预测天数"], 30))),
    safetyLevel: numberParam(params, ["safetyLevel", "safety", "安全水位"], 0)
  };
}

function numberParam(params: Record<string, string>, keys: string[], fallback: number): number {
  for (const key of keys) {
    const value = Number(params[key]);
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function numberFromInput(input: HTMLInputElement, fallback: number): number {
  const value = Number(input.value);
  return Number.isFinite(value) ? value : fallback;
}

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function normalizeDateKey(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return dateKey(parsed);
}

function recordMetric(dataset: { metrics?: Record<string, unknown> }, key: string, value: number): void {
  dataset.metrics = { ...(dataset.metrics ?? {}), [key]: value };
}

function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}
