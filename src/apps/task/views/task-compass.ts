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

export function registerTaskCompassView(
  registry: ViewRegistry
): void {
  registry.register("task-compass", async (container, context) => {
      const dataset = await context.consumers.task.compass();
      const items = dataset.items as Array<Record<string, unknown>>;
      ViewKit.renderMetricCards(container, {
        任务数: items.length,
        关联原子: sum(items, "atomCount"),
        最近活动: formatTimestamp(Math.max(0, ...items.map((item) => Number(item.lastActivityAt ?? 0))))
      });
      renderTaskRankLists(container, context, items);
      const rosterItems = items.map(objectSummaryFilterItem);
      LifeOSUICore.renderRoster(container, {
        title: "任务详情",
        items: rosterItems,
        columns: taskRosterColumns(),
        app: context.app,
        sourcePath: (item) => String(item.sourcePath ?? ""),
        sourceLine: (item) => Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
        mobileCard: {
          title: (item) => String(item.name ?? "未命名任务"),
          subtitle: (item) => taskRosterSubtitle(item),
          stats: [
            { label: "关联原子", value: (item) => String(item.atomCount ?? 0) },
            { label: "事件", value: (item) => String(item.eventCount ?? 0) },
            { label: "交易", value: (item) => String(item.transactionCount ?? 0) },
            { label: "最近", value: (item) => formatTimestamp(item.lastActivityAt) }
          ]
        },
        filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
        sort: objectSummarySortFields(),
        pageSize: 20,
        storageKey: "task-compass",
        placeholder: "筛选任务、状态或业务标签"
      });
    });
}

function renderTaskRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule(grid, context, "任务活动排行", rankRows(items, "atomCount", {
    meta: (item) => `最近 ${formatTimestamp(item.lastActivityAt)}`
  }));
}

function taskRosterColumns() {
  return [
    { key: "name", label: "名称" },
    { key: "status", label: "状态" },
    { key: "atomCount", label: "关联原子" },
    { key: "eventCount", label: "事件" },
    { key: "transactionCount", label: "交易" },
    { key: "lastActivityAt", label: "最近活动", format: formatTimestamp }
  ];
}

function taskRosterSubtitle(item: Record<string, unknown>): string {
  const status = String(item.status ?? "").trim();
  const dueDate = String(item.dueDate ?? item.deadline ?? "").trim();
  return compactSubtitle([status || "未设置状态", dueDate ? `截止 ${dueDate}` : ""]);
}

