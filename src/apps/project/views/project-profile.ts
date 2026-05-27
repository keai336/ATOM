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
  renderProfileExplanationIfDebugRequested,
  renderRankModule,
  renderTimelineModule,
  renderTransactionModule,
  selectorFromParams,
  startOfLocalDay,
  sum,
  renderProjectRankLists
} = Shared;

export function registerProjectProfileView(
  registry: ViewRegistry
): void {
  registry.register("project-profile", async (container, context, params) => {
      const dataset = await context.consumers.project.profile(selectorFromParams(params, currentFilePath(context)));
      const profile = dataset.items[0] as { object?: { name?: string }; timeline?: unknown[]; events?: unknown[]; transactions?: unknown[]; config?: Record<string, unknown> };
      if (!profile.object && !(profile.timeline ?? []).length) {
        ViewKit.renderEmptyState(container, "未匹配到项目对象", "请在项目对象页使用该视图，或在 atom-view 中显式提供 path/name。");
        return;
      }
      ViewKit.renderMetricCards(container, {
        事件: profile.events?.length ?? 0,
        交易: profile.transactions?.length ?? 0,
        总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
        净额: formatMoney(dataset.metrics?.net ?? 0),
        状态: String(profile.config?.status ?? profile.config?.["状态"] ?? "未设置"),
        预算: formatMoney(profile.config?.budget ?? profile.config?.["预算"] ?? 0),
        进度: `${formatSignedNumber(profile.config?.progress ?? profile.config?.["进度"] ?? 0)}%`
      });
      renderProfileExplanationIfDebugRequested(container, context, params, dataset);
      renderProfileActivitySections(container, context, profile as ProfileActivityModel, {
        kind: "project-profile",
        title: "项目活动",
        emptyTitle: "暂无项目活动",
        filterPlaceholder: "筛选项目事件或交易"
      });
      renderDebugPanelIfRequested(container, params, dataset, "ProjectProfile Debug");
    });
}


