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

export function registerCalendarHeatmapView(
  registry: ViewRegistry
): void {
  registry.register("calendar-heatmap", async (container, context) => {
      const dataset = await context.consumers.activity.all();
      const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>);
      renderFilterableAggregate(container, items, "calendar-heatmap", "筛选日历原子", (body, visible) => {
        renderCalendarHeatmap(body, context, visible);
      });
    });
}

function renderCalendarHeatmap(container: HTMLElement, context: { app: App }, items: ActivityFilterAtom[]): void {
  const byDay = groupActivityByDay(items);
  ViewKit.renderMetricCards(container, {
    天数: byDay.length,
    原子: items.length,
    时间: formatSignedNumber(sum(items, "time")),
    净值: formatMoney(sum(items, "amount"))
  });
  const body = LifeOSUICore.renderChartShell(container, {
    title: "日历热力",
    count: byDay.length,
    detail: "范围/粒度导航 · 净值与专注双热力"
  });
  if (!byDay.length) {
    ViewKit.renderEmptyState(body, "暂无日历数据", "当前筛选范围内没有带日期的原子。");
    return;
  }
  const latest = byDay.reduce((max, day) => Math.max(max, Date.parse(`${day.day}T00:00:00`)), 0);
  const state: CalendarHeatmapState = {
    scope: "month",
    grain: "day",
    mode: "all",
    cursor: new Date(latest || Date.now())
  };
  const controls = body.createDiv({ cls: "lifeos-calendar-controls" });
  const stage = body.createDiv({ cls: "lifeos-calendar-stage" });

  const render = () => {
    normalizeCalendarState(state);
    controls.empty();
    stage.empty();
    renderCalendarControls(controls, state, render);
    renderCalendarNavigator(controls, state, render);
    const period = calendarPeriod(state);
    const visibleDays = byDay.filter((day) => isDayInPeriod(day.day, period));
    if (!visibleDays.length) {
      ViewKit.renderEmptyState(stage, "当前范围暂无记录", `${calendarPeriodLabel(state)} 内没有匹配当前筛选条件的原子。`);
      return;
    }
    renderCalendarStats(stage, visibleDays, period);
    if (state.mode === "all" || state.mode === "net") {
      renderCalendarHeatmapSection(stage, context, "净值热力图", "net", state, visibleDays);
    }
    if (state.mode === "all" || state.mode === "time") {
      renderCalendarHeatmapSection(stage, context, "专注热力图", "time", state, visibleDays);
    }
  };

  render();
  const recent = [...items].sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)).slice(0, 20);
  renderTimelineModule(context, container, "热力来源", recent as never);
}

type CalendarScope = "month" | "week" | "year";

type CalendarGrain = "day" | "week" | "month";

type CalendarMode = "all" | "net" | "time";

type CalendarSeries = "net" | "time";

interface CalendarHeatmapState {
  scope: CalendarScope;
  grain: CalendarGrain;
  mode: CalendarMode;
  cursor: Date;
}

interface CalendarPeriod {
  start: Date;
  end: Date;
}

function renderCalendarControls(container: HTMLElement, state: CalendarHeatmapState, render: () => void): void {
  const scopeHost = container.createDiv();
  const grainHost = container.createDiv();
  const modeHost = container.createDiv();
  ViewKit.renderSegmentedControl(scopeHost, {
    value: state.scope,
    ariaLabel: "日历热力范围",
    options: [
      { key: "month", label: "月" },
      { key: "week", label: "周" },
      { key: "year", label: "年" }
    ],
    onChange: (value) => {
      state.scope = value as CalendarScope;
      render();
    }
  });
  ViewKit.renderSegmentedControl(grainHost, {
    value: state.grain,
    ariaLabel: "日历热力粒度",
    options: calendarGrainOptions(state.scope),
    onChange: (value) => {
      state.grain = value as CalendarGrain;
      render();
    }
  });
  ViewKit.renderSegmentedControl(modeHost, {
    value: state.mode,
    ariaLabel: "日历热力模式",
    options: [
      { key: "all", label: "全部" },
      { key: "net", label: "净值" },
      { key: "time", label: "专注" }
    ],
    onChange: (value) => {
      state.mode = value as CalendarMode;
      render();
    }
  });
}

function renderCalendarNavigator(container: HTMLElement, state: CalendarHeatmapState, render: () => void): void {
  const nav = container.createDiv({ cls: "lifeos-calendar-nav" });
  nav.createEl("button", { text: "上一" }).addEventListener("click", () => {
    state.cursor = shiftCalendarCursor(state.cursor, state.scope, -1);
    render();
  });
  nav.createDiv({ cls: "lifeos-calendar-nav-label", text: calendarPeriodLabel(state) });
  nav.createEl("button", { text: "下一" }).addEventListener("click", () => {
    state.cursor = shiftCalendarCursor(state.cursor, state.scope, 1);
    render();
  });
}

function renderCalendarStats(container: HTMLElement, days: ActivityDayBucket[], period: CalendarPeriod): void {
  const stats = container.createDiv({ cls: "lifeos-calendar-stats" });
  stats.createDiv({ text: `${formatDayKey(period.start)} 至 ${formatDayKey(period.end)}` });
  stats.createDiv({ text: `${days.length} 天有记录` });
  stats.createDiv({ text: `净值 ${formatMoney(days.reduce((total, day) => total + day.net, 0))}` });
  stats.createDiv({ text: `专注 ${formatSignedNumber(days.reduce((total, day) => total + day.totalTime, 0))}` });
}

function renderCalendarHeatmapSection(
  container: HTMLElement,
  context: { app: App },
  title: string,
  series: CalendarSeries,
  state: CalendarHeatmapState,
  days: ActivityDayBucket[]
): void {
  const total = days.reduce((sum, day) => sum + calendarSeriesValue(day, series), 0);
  const body = LifeOSUICore.renderChartShell(container, {
    title,
    count: days.filter((day) => calendarSeriesValue(day, series) !== 0).length,
    detail: `${calendarScopeLabel(state.scope)} · ${calendarGrainLabel(state.grain)} · 合计 ${formatCalendarSeriesValue(total, series)}`
  });
  const grain = effectiveCalendarGrain(state);
  if (grain === "day" && state.scope === "month") {
    renderCalendarMonthGrid(body, context, days, series, state.cursor);
  } else if (grain === "day" && state.scope === "week") {
    renderCalendarWeekGrid(body, context, days, series, state.cursor);
  } else if (grain === "day") {
    renderCalendarYearGrid(body, context, days, series, state.cursor.getFullYear());
  } else {
    renderCalendarBars(body, days, series, state);
  }
  renderCalendarLegend(body, days, series);
}

function renderCalendarMonthGrid(
  container: HTMLElement,
  context: { app: App },
  days: ActivityDayBucket[],
  series: CalendarSeries,
  cursor: Date
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "lifeos-calendar-month-grid" });
  for (const label of ["一", "二", "三", "四", "五", "六", "日"]) {
    grid.createDiv({ cls: "lifeos-calendar-dow", text: label });
  }
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  for (let i = 0; i < startOffset; i++) grid.createDiv({ cls: "lifeos-calendar-cell is-empty" });
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  for (let date = 1; date <= daysInMonth; date++) {
    const key = formatDayKey(new Date(cursor.getFullYear(), cursor.getMonth(), date));
    renderCalendarDayCell(grid, context, key, dayMap.get(key), series, maxAbs, String(date));
  }
}

function renderCalendarWeekGrid(
  container: HTMLElement,
  context: { app: App },
  days: ActivityDayBucket[],
  series: CalendarSeries,
  cursor: Date
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "lifeos-calendar-week-grid" });
  const start = startOfIsoWeek(cursor);
  for (let offset = 0; offset < 7; offset++) {
    const date = addDays(start, offset);
    const key = formatDayKey(date);
    const label = `${["周一", "周二", "周三", "周四", "周五", "周六", "周日"][offset]}\n${date.getMonth() + 1}/${date.getDate()}`;
    renderCalendarDayCell(grid, context, key, dayMap.get(key), series, maxAbs, label);
  }
}

function renderCalendarYearGrid(
  container: HTMLElement,
  context: { app: App },
  days: ActivityDayBucket[],
  series: CalendarSeries,
  year: number
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxCalendarAbs(days, series);
  const wrap = container.createDiv({ cls: "lifeos-calendar-year-wrap" });
  const monthLabels = wrap.createDiv({ cls: "lifeos-calendar-year-months" });
  for (let month = 0; month < 12; month++) monthLabels.createDiv({ text: `${month + 1}月` });
  const grid = wrap.createDiv({ cls: "lifeos-calendar-year-grid" });
  const start = startOfIsoWeek(new Date(year, 0, 1));
  const end = new Date(year, 11, 31);
  for (let week = 0; week < 54; week++) {
    const column = grid.createDiv({ cls: "lifeos-calendar-year-column" });
    for (let offset = 0; offset < 7; offset++) {
      const date = addDays(start, week * 7 + offset);
      const key = formatDayKey(date);
      if (date.getFullYear() !== year || date > end) {
        column.createDiv({ cls: "lifeos-calendar-year-cell is-outside" });
        continue;
      }
      renderCalendarDayCell(column, context, key, dayMap.get(key), series, maxAbs, String(date.getDate()), "lifeos-calendar-year-cell");
    }
  }
}

function renderCalendarBars(container: HTMLElement, days: ActivityDayBucket[], series: CalendarSeries, state: CalendarHeatmapState): void {
  const grain = effectiveCalendarGrain(state);
  const rows = aggregateCalendarDays(days, grain, series);
  const maxAbs = Math.max(1, ...rows.map((row) => Math.abs(row.value)));
  const chart = container.createDiv({ cls: `lifeos-calendar-bars is-${series}` });
  for (const row of rows) {
    const column = chart.createDiv({ cls: "lifeos-calendar-bar-column" });
    const track = column.createDiv({ cls: "lifeos-calendar-bar-track" });
    const fill = track.createDiv({ cls: `lifeos-calendar-bar-fill ${row.value < 0 ? "is-negative" : "is-positive"}` });
    fill.style.height = `${Math.max(4, Math.min(100, Math.abs(row.value) / maxAbs * 100)).toFixed(1)}%`;
    fill.style.background = calendarHeatColor(series, row.value, maxAbs);
    column.createDiv({ cls: "lifeos-calendar-bar-value", text: formatCalendarSeriesValue(row.value, series) });
    column.createDiv({ cls: "lifeos-calendar-bar-label", text: row.label });
  }
}

function renderCalendarDayCell(
  container: HTMLElement,
  context: { app: App },
  dayKey: string,
  bucket: ActivityDayBucket | undefined,
  series: CalendarSeries,
  maxAbs: number,
  label: string,
  cellClass = "lifeos-calendar-cell"
): void {
  const value = bucket ? calendarSeriesValue(bucket, series) : 0;
  LifeOSUICore.renderHeatmapCell(container, {
    label: label.includes("\n") ? label.split("\n") : [label],
    value,
    valueLabel: bucket && value !== 0 ? formatCalendarSeriesValue(value, series) : undefined,
    background: calendarHeatColor(series, value, maxAbs),
    title: bucket ? calendarTooltip(bucket, series) : `${dayKey}: 无记录`,
    className: cellClass,
    labelClassName: "lifeos-uicore-heatmap-cell-label lifeos-calendar-cell-label",
    valueClassName: "lifeos-uicore-heatmap-cell-value lifeos-calendar-cell-value",
    hasData: Boolean(bucket && value !== 0),
    onClick: bucket && value !== 0 ? () => openCalendarBucketSource(context.app, bucket, series) : undefined
  });
}

function renderCalendarLegend(container: HTMLElement, days: ActivityDayBucket[], series: CalendarSeries): void {
  if (series === "net") {
    const maxIncome = Math.max(0, ...days.map((day) => day.net));
    const maxExpense = Math.max(0, ...days.map((day) => Math.abs(Math.min(0, day.net))));
    LifeOSUICore.renderGradientLegend(container, [
      {
        label: "支出",
        maxValue: formatMoney(-maxExpense),
        gradientClassName: "lifeos-calendar-gradient-expense lifeos-uicore-gradient-expense",
        className: "lifeos-calendar-legend-item"
      },
      {
        label: "收入",
        maxValue: formatMoney(maxIncome),
        gradientClassName: "lifeos-calendar-gradient-income lifeos-uicore-gradient-income",
        className: "lifeos-calendar-legend-item"
      }
    ], "lifeos-calendar-legend");
    return;
  }
  LifeOSUICore.renderGradientLegend(container, [
    {
      label: "专注",
      maxValue: formatSignedNumber(Math.max(0, ...days.map((day) => day.totalTime))),
      gradientClassName: "lifeos-calendar-gradient-time lifeos-uicore-gradient-time",
      className: "lifeos-calendar-legend-item"
    }
  ], "lifeos-calendar-legend");
}

function calendarGrainOptions(scope: CalendarScope): Array<{ key: string; label: string }> {
  if (scope === "year") return [{ key: "day", label: "日" }, { key: "week", label: "周" }, { key: "month", label: "月" }];
  if (scope === "month") return [{ key: "day", label: "日" }, { key: "week", label: "周" }];
  return [{ key: "day", label: "日" }];
}

function normalizeCalendarState(state: CalendarHeatmapState): void {
  const allowed = new Set(calendarGrainOptions(state.scope).map((option) => option.key));
  if (!allowed.has(state.grain)) state.grain = "day";
}

function effectiveCalendarGrain(state: CalendarHeatmapState): CalendarGrain {
  normalizeCalendarState(state);
  return state.grain;
}

function shiftCalendarCursor(cursor: Date, scope: CalendarScope, amount: number): Date {
  if (scope === "year") return new Date(cursor.getFullYear() + amount, cursor.getMonth(), 1);
  if (scope === "week") return addDays(cursor, amount * 7);
  return new Date(cursor.getFullYear(), cursor.getMonth() + amount, 1);
}

function calendarPeriod(state: CalendarHeatmapState): CalendarPeriod {
  if (state.scope === "year") {
    return {
      start: new Date(state.cursor.getFullYear(), 0, 1),
      end: new Date(state.cursor.getFullYear(), 11, 31, 23, 59, 59, 999)
    };
  }
  if (state.scope === "week") {
    const start = startOfIsoWeek(state.cursor);
    return { start, end: endOfDay(addDays(start, 6)) };
  }
  return {
    start: new Date(state.cursor.getFullYear(), state.cursor.getMonth(), 1),
    end: new Date(state.cursor.getFullYear(), state.cursor.getMonth() + 1, 0, 23, 59, 59, 999)
  };
}

function calendarPeriodLabel(state: CalendarHeatmapState): string {
  if (state.scope === "year") return `${state.cursor.getFullYear()}年`;
  if (state.scope === "week") {
    const week = getIsoWeek(state.cursor);
    return `${week.year}年 第${week.week}周`;
  }
  return `${state.cursor.getFullYear()}年${state.cursor.getMonth() + 1}月`;
}

function calendarScopeLabel(scope: CalendarScope): string {
  if (scope === "year") return "年";
  if (scope === "week") return "周";
  return "月";
}

function calendarGrainLabel(grain: CalendarGrain): string {
  if (grain === "month") return "月粒度";
  if (grain === "week") return "周粒度";
  return "日粒度";
}

function isDayInPeriod(day: string, period: CalendarPeriod): boolean {
  const date = parseDayKey(day);
  return Boolean(date && date >= period.start && date <= period.end);
}

function calendarSeriesValue(day: ActivityDayBucket, series: CalendarSeries): number {
  return series === "time" ? day.totalTime : day.net;
}

function maxCalendarAbs(days: ActivityDayBucket[], series: CalendarSeries): number {
  return Math.max(1, ...days.map((day) => Math.abs(calendarSeriesValue(day, series))));
}

function calendarHeatColor(series: CalendarSeries, value: number, maxAbs: number): string {
  if (!value) return "var(--background-secondary)";
  const pct = Math.max(12, Math.min(70, 12 + Math.abs(value) / Math.max(1, maxAbs) * 58));
  const color = series === "time" ? "var(--color-blue)" : value > 0 ? "var(--color-green)" : "var(--color-red)";
  return `color-mix(in srgb, ${color} ${pct.toFixed(1)}%, var(--background-secondary))`;
}

function formatCalendarSeriesValue(value: number, series: CalendarSeries): string {
  return series === "time" ? formatSignedNumber(value) : formatMoney(value);
}

function calendarTooltip(bucket: ActivityDayBucket, series: CalendarSeries): string {
  const value = calendarSeriesValue(bucket, series);
  const samples = bucket.items
    .filter((item) => Math.abs(series === "time" ? item.time : item.amount) > 0)
    .slice(0, 3)
    .map((item) => item.displayText || item.cleanText || item.text)
    .filter(Boolean);
  return [
    `${bucket.day}: ${formatCalendarSeriesValue(value, series)}`,
    `${bucket.count} 条记录`,
    ...samples.map((sample) => `- ${sample}`)
  ].join("\n");
}

function openCalendarBucketSource(app: App, bucket: ActivityDayBucket, series: CalendarSeries): void {
  const source = bucket.items.find((item) => Math.abs(series === "time" ? item.time : item.amount) > 0) ?? bucket.items[0];
  if (!source?.sourcePath) return;
  void app.workspace.openLinkText(source.sourcePath, source.sourcePath, false, { eState: { line: source.line } });
}

function aggregateCalendarDays(days: ActivityDayBucket[], grain: CalendarGrain, series: CalendarSeries): Array<{ key: string; label: string; value: number }> {
  const rows = new Map<string, { label: string; value: number }>();
  for (const day of days) {
    const date = parseDayKey(day.day);
    if (!date) continue;
    const key = grain === "month" ? day.day.slice(0, 7) : isoWeekKey(date);
    const label = grain === "month" ? `${date.getMonth() + 1}月` : isoWeekKey(date).split("-")[1];
    const current = rows.get(key) ?? { label, value: 0 };
    current.value += calendarSeriesValue(day, series);
    rows.set(key, current);
  }
  return [...rows.entries()]
    .map(([key, row]) => ({ key, ...row }))
    .sort((left, right) => left.key.localeCompare(right.key));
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

function formatDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

