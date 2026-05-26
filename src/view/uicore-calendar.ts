import { ViewKit } from "./view-kit";
import type {
  CalendarHeatmapDay,
  CalendarHeatmapItem,
  CalendarHeatmapSingleSeriesSpec,
  CalendarHeatmapSpec,
  ChartSpec,
  GradientLegendItemSpec,
  HeatmapCellSpec
} from "./uicore";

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

interface UICoreCalendarRenderers {
  renderChartShell: (container: HTMLElement, spec: ChartSpec) => HTMLElement;
  renderHeatmapCell: (container: HTMLElement, spec: HeatmapCellSpec) => HTMLElement;
  renderGradientLegend: (container: HTMLElement, items: GradientLegendItemSpec[], className?: string) => HTMLElement;
}

export function renderCalendarHeatmap(container: HTMLElement, spec: CalendarHeatmapSpec, renderers: UICoreCalendarRenderers): void {
  const days = [...spec.days].sort((left, right) => right.day.localeCompare(left.day));
  const body = renderers.renderChartShell(container, {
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
      renderUICoreCalendarSection(stage, spec, `${spec.singleSeries.label}热力图`, spec.singleSeries, state, visibleDays, renderers);
    } else {
      renderUICoreCalendarStats(stage, visibleDays, period);
      if (state.mode === "all" || state.mode === "net") renderUICoreCalendarSection(stage, spec, "净值热力图", "net", state, visibleDays, renderers);
      if (state.mode === "all" || state.mode === "time") renderUICoreCalendarSection(stage, spec, "专注热力图", "time", state, visibleDays, renderers);
    }
    spec.onViewChange?.({ ...state, period, visibleDays });
  };
  render();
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
  days: CalendarHeatmapDay[],
  renderers: UICoreCalendarRenderers
): void {
  const total = days.reduce((sum, day) => sum + uicoreCalendarSeriesValue(day, series), 0);
  const body = renderers.renderChartShell(container, {
    title,
    count: days.filter((day) => uicoreCalendarSeriesValue(day, series) !== 0).length,
    detail: `${uicoreCalendarScopeLabel(state.scope)} · ${uicoreCalendarGrainLabel(state.grain)} · 合计 ${formatUICoreCalendarValue(total, series)}`
  });
  const grain = effectiveUICoreCalendarGrain(state);
  if (grain === "day" && state.scope === "month") renderUICoreCalendarMonthGrid(body, spec, days, series, state.cursor, renderers);
  else if (grain === "day" && state.scope === "week") renderUICoreCalendarWeekGrid(body, spec, days, series, state.cursor, renderers);
  else if (grain === "day") renderUICoreCalendarYearGrid(body, spec, days, series, state.cursor.getFullYear(), renderers);
  else renderUICoreCalendarBars(body, days, series, state);
  renderUICoreCalendarLegend(body, days, series, renderers);
}

function renderUICoreCalendarMonthGrid(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  days: CalendarHeatmapDay[],
  series: UICoreCalendarDisplaySeries,
  cursor: Date,
  renderers: UICoreCalendarRenderers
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
    renderUICoreCalendarDayCell(grid, spec, key, dayMap.get(key), series, maxAbs, String(date), renderers);
  }
}

function renderUICoreCalendarWeekGrid(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  days: CalendarHeatmapDay[],
  series: UICoreCalendarDisplaySeries,
  cursor: Date,
  renderers: UICoreCalendarRenderers
): void {
  const dayMap = new Map(days.map((day) => [day.day, day]));
  const maxAbs = maxUICoreCalendarAbs(days, series);
  const grid = container.createDiv({ cls: "atom-calendar-week-grid" });
  const start = startOfIsoWeek(cursor);
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(start, offset);
    const key = formatDateKey(date);
    const label = `${["周一", "周二", "周三", "周四", "周五", "周六", "周日"][offset]}\n${date.getMonth() + 1}/${date.getDate()}`;
    renderUICoreCalendarDayCell(grid, spec, key, dayMap.get(key), series, maxAbs, label, renderers);
  }
}

function renderUICoreCalendarYearGrid(
  container: HTMLElement,
  spec: CalendarHeatmapSpec,
  days: CalendarHeatmapDay[],
  series: UICoreCalendarDisplaySeries,
  year: number,
  renderers: UICoreCalendarRenderers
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
      renderUICoreCalendarDayCell(column, spec, key, dayMap.get(key), series, maxAbs, String(date.getDate()), renderers, "atom-calendar-year-cell");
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
  renderers: UICoreCalendarRenderers,
  cellClass = "atom-calendar-cell"
): void {
  const value = bucket ? uicoreCalendarSeriesValue(bucket, series) : 0;
  const source = bucket
    ? (typeof series === "string" ? spec.sourceForDay?.(bucket, series) : undefined) ?? defaultUICoreCalendarSource(bucket, series)
    : undefined;
  renderers.renderHeatmapCell(container, {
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

function renderUICoreCalendarLegend(container: HTMLElement, days: CalendarHeatmapDay[], series: UICoreCalendarDisplaySeries, renderers: UICoreCalendarRenderers): void {
  if (typeof series !== "string") {
    if (series.tone === "diverging") {
      const maxPositive = Math.max(0, ...days.map((day) => uicoreCalendarSeriesValue(day, series)));
      const maxNegative = Math.max(0, ...days.map((day) => Math.abs(Math.min(0, uicoreCalendarSeriesValue(day, series)))));
      renderers.renderGradientLegend(container, [
        { label: `${series.label} -`, maxValue: series.valueLabel(-maxNegative), gradientClassName: "atom-calendar-gradient-expense atom-uicore-gradient-expense", className: "atom-calendar-legend-item" },
        { label: `${series.label} +`, maxValue: series.valueLabel(maxPositive), gradientClassName: "atom-calendar-gradient-income atom-uicore-gradient-income", className: "atom-calendar-legend-item" }
      ], "atom-calendar-legend");
      return;
    }
    renderers.renderGradientLegend(container, [
      { label: series.label, maxValue: series.valueLabel(Math.max(0, ...days.map((day) => uicoreCalendarSeriesValue(day, series)))), gradientClassName: "atom-calendar-gradient-time atom-uicore-gradient-time", className: "atom-calendar-legend-item" }
    ], "atom-calendar-legend");
    return;
  }
  if (series === "net") {
    const maxIncome = Math.max(0, ...days.map((day) => day.net));
    const maxExpense = Math.max(0, ...days.map((day) => Math.abs(Math.min(0, day.net))));
    renderers.renderGradientLegend(container, [
      { label: "支出", maxValue: formatUICoreCalendarValue(-maxExpense, "net"), gradientClassName: "atom-calendar-gradient-expense atom-uicore-gradient-expense", className: "atom-calendar-legend-item" },
      { label: "收入", maxValue: formatUICoreCalendarValue(maxIncome, "net"), gradientClassName: "atom-calendar-gradient-income atom-uicore-gradient-income", className: "atom-calendar-legend-item" }
    ], "atom-calendar-legend");
    return;
  }
  renderers.renderGradientLegend(container, [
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

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
