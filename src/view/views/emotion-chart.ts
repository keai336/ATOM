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

export function registerEmotionChartView(
  registry: ViewRegistry
): void {
  registry.register("emotion-chart", async (container, context) => {
      const dataset = await context.consumers.activity.events();
      const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>)
        .filter((atom) => Number(atom.emotion ?? 0) !== 0);
      renderFilterableAggregate(container, items, "emotion-chart", "筛选情绪记录", (body, visible) => {
        renderEmotionTrend(body, context, visible);
      });
    });
}

function renderEmotionTrend(container: HTMLElement, context: { app: App }, items: ActivityFilterAtom[]): void {
  const byDay = groupActivityByDay(items);
  const series = buildEmotionSeries(byDay);
  ViewKit.renderMetricCards(container, {
    记录: items.length,
    天数: byDay.length,
    情绪均值: formatSignedNumber(averageNonZero(items, "emotion")),
    总时长: formatSignedNumber(sum(items, "time"))
  });
  if (!byDay.length) {
    LifeOSUICore.renderDualAxisLineChart(container, {
      title: "情绪趋势",
      count: 0,
      detail: "当日情绪与 E-I 累积",
      points: [],
      leftAxis: { label: "当日情绪", valueLabel: formatSignedNumber },
      rightAxis: { label: "E-I 累积评分", valueLabel: formatSignedNumber },
      emptyTitle: "暂无情绪记录",
      emptyDetail: "当前筛选范围内没有非零情绪值。"
    });
    return;
  }
  const body = LifeOSUICore.renderDualAxisLineChart(container, {
    title: "情绪趋势",
    count: byDay.length,
    detail: "当日情绪与 E-I 累积",
    className: "lifeos-emotion-chart",
    svgClassName: "lifeos-emotion-svg",
    points: series.map((point) => ({
      key: point.day,
      label: point.day,
      leftValue: point.average,
      rightValue: point.cumulative,
      meta: { count: point.count }
    })),
    leftAxis: {
      label: "当日情绪",
      valueLabel: formatSignedNumber,
      domain: { min: -3, max: 3 },
      ticks: [-3, -2, -1, 0, 1, 2, 3],
      lineClassName: "lifeos-emotion-line is-daily",
      pointClassName: "lifeos-emotion-point is-daily",
      axisLabelClassName: "lifeos-emotion-axis is-daily",
      radius: 5
    },
    rightAxis: {
      label: "E-I 累积评分",
      valueLabel: formatSignedNumber,
      lineClassName: "lifeos-emotion-line is-ei",
      pointClassName: "lifeos-emotion-point is-ei",
      axisLabelClassName: "lifeos-emotion-axis is-ei",
      radius: 4
    },
    gridLineClassName: (value) => value === 0 ? "lifeos-emotion-gridline is-zero" : "lifeos-emotion-gridline",
    pointLabel: (point, axis) => axis === "left"
      ? `${point.label ?? point.key} 当日情绪 ${formatSignedNumber(point.leftValue)} (${Number(point.meta?.count ?? 0)} 条)`
      : `${point.label ?? point.key} E-I 累积评分 ${formatSignedNumber(point.rightValue)}`
  });
  renderEmotionSummary(container, series);
  renderTimelineModule(context, container, "情绪来源", items.slice(0, 20) as never);
}

interface EmotionPoint {
  day: string;
  average: number;
  count: number;
  cumulative: number;
  items: ActivityFilterAtom[];
}

function buildEmotionSeries(days: ActivityDayBucket[]): EmotionPoint[] {
  let cumulative = 0;
  return [...days]
    .sort((left, right) => left.day.localeCompare(right.day))
    .map((day) => {
      cumulative += sum(day.items, "emotion");
      return {
        day: day.day,
        average: day.averageEmotion,
        count: day.count,
        cumulative,
        items: day.items
      };
    });
}

function renderEmotionSummary(container: HTMLElement, points: EmotionPoint[]): void {
  const averages = points.map((point) => point.average);
  const current = points.at(-1)?.cumulative ?? 0;
  const summary = container.createDiv({ cls: "lifeos-emotion-summary" });
  renderEmotionStat(summary, "情绪记录数", String(points.reduce((total, point) => total + point.count, 0)), "");
  renderEmotionStat(summary, "当前 E-I", formatSignedNumber(current), current >= 0 ? "is-positive" : "is-negative");
  renderEmotionStat(summary, "最高情绪", formatSignedNumber(Math.max(...averages)), "is-positive");
  renderEmotionStat(summary, "最低情绪", formatSignedNumber(Math.min(...averages)), "is-negative");
}

function renderEmotionStat(container: HTMLElement, label: string, value: string, cls: string): void {
  const stat = container.createDiv({ cls: `lifeos-emotion-stat ${cls}`.trim() });
  stat.createDiv({ cls: "lifeos-emotion-stat-value", text: value });
  stat.createDiv({ cls: "lifeos-emotion-stat-label", text: label });
}

