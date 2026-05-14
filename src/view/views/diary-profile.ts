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

export function registerDiaryProfileView(
  registry: ViewRegistry
): void {
  registry.register("diary-profile", async (container, context, params) => {
      const sourcePath = params.path ?? currentFilePath(context) ?? "";
      if (!sourcePath) {
        ViewKit.renderEmptyState(container, "未匹配到日记文件", "请在日记文件中使用该视图，或显式传入 path。");
        return;
      }
      const [dataset, allActivity, livingCost] = await Promise.all([
        context.consumers.activity.diary(sourcePath),
        context.consumers.activity.all(),
        context.consumers.livingCost.items()
      ]);
      const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>);
      const allItems = activityFilterAtoms(allActivity.items as Array<ActivityAtom & Record<string, unknown>>);
      renderDiaryProfile(context, container, sourcePath, items, allItems, livingCost.items as Array<Record<string, unknown>>);
      renderDebugPanelIfRequested(container, params, dataset, "DiaryProfile Debug");
    });
}

function renderDiaryProfile(
  context: { app: App },
  container: HTMLElement,
  sourcePath: string,
  items: ActivityFilterAtom[],
  allItems: ActivityFilterAtom[],
  livingItems: Array<Record<string, unknown>>
): void {
  const diaryDay = diaryDayKey(sourcePath, items);
  renderDiaryRelatedStrip(context, container, sourcePath, diaryDay, items, allItems);

  const filterHost = container.createDiv();
  const dashboard = container.createDiv({ cls: "lifeos-diary-dashboard" });
  const columns = container.createDiv({ cls: "lifeos-diary-columns" });
  const storageKey = `diary-profile:${sourcePath}`;

  const renderVisible = (visible: ActivityFilterAtom[]) => {
    dashboard.empty();
    columns.empty();
    renderDiaryDashboard(dashboard, visible, livingItems, diaryDay);
    renderDiaryActivityHeatmap(context, dashboard, allItems, diaryDay);
    renderDiaryColumns(context, columns, visible);
  };

  ViewKit.renderFilterBar(filterHost, items, (visible) => {
    renderVisible(visible);
  }, {}, {
    placeholder: "筛选日记记录",
    storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "按日期", numeric: true, direction: "desc" },
      { key: "time", label: "按时间", numeric: true, direction: "desc" },
      { key: "emotion", label: "按情绪", numeric: true, absolute: true, direction: "desc" },
      { key: "amount", label: "按金额", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

function renderDiaryRelatedStrip(
  context: { app: App },
  container: HTMLElement,
  sourcePath: string,
  diaryDay: string | null,
  items: ActivityFilterAtom[],
  allItems: ActivityFilterAtom[]
): void {
  const related = new Map<string, { label: string; target: string; kind: string }>();
  if (diaryDay) {
    for (const item of allItems) {
      if (item.sourcePath === sourcePath || dayKey(item.occurredAt) !== diaryDay) continue;
      related.set(`source:${item.sourcePath}`, {
        label: pathBaseName(item.sourcePath),
        target: item.sourcePath,
        kind: "来源"
      });
    }
  }
  for (const item of items) {
    for (const link of item.links ?? []) {
      const target = String(link ?? "").trim();
      if (!target || target === pathBaseName(sourcePath) || target === sourcePath) continue;
      related.set(`link:${target}`, {
        label: pathBaseName(target),
        target,
        kind: "关联"
      });
    }
  }

  const strip = container.createDiv({ cls: "lifeos-diary-related" });
  strip.createDiv({ cls: "lifeos-diary-related-label", text: diaryDay ? `今日关联 ${diaryDay}` : "今日关联" });
  const list = strip.createDiv({ cls: "lifeos-diary-related-list" });
  const rows = [...related.values()].slice(0, 24);
  if (!rows.length) {
    list.createDiv({ cls: "lifeos-diary-related-empty", text: "暂无关联文件" });
    return;
  }
  for (const row of rows) {
    const link = list.createEl("button", {
      cls: "lifeos-diary-related-item",
      text: `${row.kind} · ${row.label}`
    });
    link.addEventListener("click", () => {
      void context.app.workspace.openLinkText(row.target, row.target, false);
    });
  }
}

function renderDiaryDashboard(
  container: HTMLElement,
  items: ActivityFilterAtom[],
  livingItems: Array<Record<string, unknown>>,
  diaryDay: string | null
): void {
  const events = items.filter((atom) => atom.atomType === "event");
  const bills = items.filter((atom) => atom.atomType === "bill");
  const transfer = (atom: ActivityFilterAtom) => (atom.tags ?? []).includes("转账");
  const expenses = bills.filter((atom) => atom.amount < 0 && !transfer(atom));
  const income = bills.filter((atom) => atom.amount > 0 && !transfer(atom));
  const net = sum(income, "amount") + sum(expenses, "amount");
  const living = diaryLivingCost(livingItems, diaryDay);

  renderDiaryKpi(container, "专注投入", formatSignedNumber(sum(events, "time")), `${events.length} 条事件`);
  renderDiaryKpi(container, "情绪均值", formatSignedNumber(averageNonZero(events, "emotion")), `${events.filter((atom) => atom.emotion !== 0).length} 条情绪`);
  renderDiaryKpi(container, "今日支出", formatMoney(sum(expenses, "amount")), `${expenses.length} 条支出`);
  renderDiaryKpi(container, "净收支", formatMoney(net), `${income.length} 收入 / ${expenses.length} 支出`);
  renderDiaryKpi(container, "日均成本", formatMoney(living.daily), living.detail, living.tooltip);
}

function renderDiaryKpi(container: HTMLElement, label: string, value: string, detail: string, tooltip = ""): void {
  const card = container.createDiv({ cls: "lifeos-diary-kpi", attr: tooltip ? { title: tooltip } : undefined });
  card.createDiv({ cls: "lifeos-diary-kpi-value", text: value });
  card.createDiv({ cls: "lifeos-diary-kpi-label", text: label });
  card.createDiv({ cls: "lifeos-diary-kpi-detail", text: detail });
}

function renderDiaryActivityHeatmap(context: { app: App }, container: HTMLElement, allItems: ActivityFilterAtom[], diaryDay: string | null): void {
  const end = diaryDay ? parseDayKey(diaryDay) ?? new Date() : new Date();
  const start = addDays(end, -29);
  const recent = allItems.filter((item) => {
    const day = dayKey(item.occurredAt);
    const date = day ? parseDayKey(day) : null;
    return Boolean(date && date >= start && date <= end);
  });
  LifeOSUICore.renderCalendarHeatmap(container, {
    app: context.app,
    title: "近 30 天活动热力",
    detail: "日记画像复用 UICore CalendarHeatmap",
    days: groupActivityByDay(recent),
    initialScope: "month",
    initialGrain: "day",
    initialMode: "all"
  });
}

function renderDiaryColumns(context: { app: App }, container: HTMLElement, items: ActivityFilterAtom[]): void {
  const events = items.filter((atom) => atom.atomType === "event");
  const bills = items.filter((atom) => atom.atomType === "bill");
  const left = container.createDiv({ cls: "lifeos-diary-column" });
  const right = container.createDiv({ cls: "lifeos-diary-column" });
  renderTimelineModule(context, left, "日记事件", events as never);
  renderTransactionModule(context, right, "日记账单", bills as never);
}

function diaryLivingCost(items: Array<Record<string, unknown>>, diaryDay: string | null): { daily: number; detail: string; tooltip: string } {
  const asOf = diaryDay ? parseDayKey(diaryDay) : new Date();
  const day = asOf ?? new Date();
  const active = items
    .map((item) => livingCostAtDate(item, day))
    .filter((item): item is { name: string; daily: number; elapsed: number; days: number } => !!item);
  const daily = active.reduce((sum, item) => sum + item.daily, 0);
  const tooltip = active.length
    ? active
      .sort((left, right) => right.daily - left.daily)
      .map((item) => `${item.name} ${formatMoney(item.daily)}/天 ${item.elapsed}/${item.days}天`)
      .join("\n")
    : "暂无在役生活成本项";
  return {
    daily,
    detail: active.length ? `在役 ${active.length} 项` : "暂无在役项目",
    tooltip
  };
}

function livingCostAtDate(item: Record<string, unknown>, asOf: Date): { name: string; daily: number; elapsed: number; days: number } | null {
  const startMs = Number(item.occurredAt ?? 0);
  const start = Number.isFinite(startMs) && startMs > 0 ? startOfLocalDay(new Date(startMs)) : null;
  const cost = Number(item.cost ?? Math.abs(Number(item.amount ?? 0)));
  const days = Number(item.days ?? 0);
  if (!start || !Number.isFinite(cost) || cost <= 0 || !Number.isFinite(days) || days <= 0) return null;
  const current = startOfLocalDay(asOf);
  if (current < start) return null;
  const retiredDate = typeof item.retiredDate === "string" && item.retiredDate ? parseDayKey(item.retiredDate) : null;
  const rawActualDays = item.actualDays === null || item.actualDays === undefined ? null : Number(item.actualDays);
  const actualDays = Number.isFinite(rawActualDays) && rawActualDays !== null ? rawActualDays : null;
  const elapsed = Math.max(0, Math.floor((current.getTime() - start.getTime()) / 86400000));
  const isRetired = retiredDate ? current >= retiredDate : actualDays !== null ? elapsed >= actualDays : false;
  if (isRetired) return null;
  const denominator = actualDays && actualDays > 0 ? actualDays : elapsed > days && elapsed > 0 ? elapsed : days;
  return {
    name: String(item.name ?? item.displayText ?? "生活成本"),
    daily: denominator > 0 ? cost / denominator : 0,
    elapsed,
    days: denominator
  };
}

function diaryDayKey(sourcePath: string, items: ActivityFilterAtom[]): string | null {
  const pathMatch = sourcePath.match(/(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (pathMatch) return `${pathMatch[1]}-${pathMatch[2]}-${pathMatch[3]}`;
  const firstDated = items.find((item) => item.occurredAt);
  return firstDated ? dayKey(firstDated.occurredAt) : null;
}

