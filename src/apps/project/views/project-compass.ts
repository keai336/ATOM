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

export function registerProjectCompassView(
  registry: ViewRegistry
): void {
  registry.register("project-compass", async (container, context) => {
      const dataset = await context.consumers.project.collection();
      const items = dataset.items as Array<Record<string, unknown>>;
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            key: "project-metrics",
            priority: "primary",
            render: (host) => {
              ViewKit.renderMetricCards(host, {
                项目数: items.length,
                关联原子: sum(items, "atomCount"),
                项目收支: formatMoney(sum(items, "totalAmount"))
              });
            }
          },
          {
            key: "project-distributions",
            priority: "secondary",
            render: (host) => {
              renderProjectDistributions(host, items);
            }
          },
          {
            key: "project-ranks",
            priority: "secondary",
            render: (host) => {
              renderProjectRankLists(host, context, items);
            }
          },
          {
            key: "project-roster",
            priority: "secondary",
            render: (host) => {
              const rosterItems = items.map(objectSummaryFilterItem);
              LifeOSUICore.renderRoster(host, {
                title: "项目详情",
                items: rosterItems,
                columns: projectRosterColumns(),
                app: context.app,
                sourcePath: (item) => String(item.sourcePath ?? ""),
                sourceLine: (item) => Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
                mobileCard: {
                  title: (item) => String(item.name ?? "未命名项目"),
                  subtitle: (item) => projectRosterSubtitle(item),
                  stats: [
                    { label: "状态", value: (item) => String(item.status ?? "未设置") },
                    { label: "进度", value: (item) => formatProjectProgress(item.progress) },
                    { label: "关联原子", value: (item) => String(item.atomCount ?? 0) },
                    { label: "收支", value: (item) => formatMoney(item.totalAmount) }
                  ]
                },
                filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
                sort: objectSummarySortFields(),
                pageSize: 20,
                storageKey: "project-compass",
                placeholder: "筛选项目、状态或业务标签"
              });
            }
          }
        ]
      });
    });
}

function renderProjectDistributions(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "atom-distribution-grid" });
  renderStatusDistribution(grid, items);
  renderProgressDistribution(grid, items);
}

function renderStatusDistribution(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "状态分布",
    count: items.length,
    detail: "按项目状态汇总"
  });
  const counts = new Map<string, number>();
  for (const item of items) {
    const status = String(item.status ?? "未设置").trim() || "未设置";
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  renderDistributionRows(body, [...counts.entries()].sort((left, right) => right[1] - left[1]), items.length, statusClassName);
}

function renderProgressDistribution(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "进度分布",
    count: items.length,
    detail: "按项目进度分段"
  });
  const buckets = new Map<string, number>([
    ["100%+", 0],
    ["80-99%", 0],
    ["50-79%", 0],
    ["1-49%", 0],
    ["未设置", 0]
  ]);
  for (const item of items) {
    const progress = projectProgressValue(item.progress);
    const bucket = progress === null ? "未设置"
      : progress >= 100 ? "100%+"
        : progress >= 80 ? "80-99%"
          : progress >= 50 ? "50-79%"
            : progress > 0 ? "1-49%"
              : "未设置";
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  renderDistributionRows(body, [...buckets.entries()].filter(([, count]) => count > 0), items.length, progressClassName);
}

function renderDistributionRows(
  container: HTMLElement,
  entries: Array<[string, number]>,
  total: number,
  className: (label: string) => string
): void {
  if (!entries.length) {
    ViewKit.renderEmptyState(container, "暂无分布数据", "当前集合还没有可统计的状态或进度。");
    return;
  }
  ViewKit.renderHorizontalBarSummary(container, {
    rows: entries.map(([label, count]) => ({
      label,
      value: count,
      meta: `${total > 0 ? (count / total * 100).toFixed(0) : "0"}%`,
      className: `atom-distribution-row ${className(label)}`
    })),
    className: "atom-distribution-list",
    chartClassName: "atom-distribution-chart",
    height: Math.max(120, Math.min(240, entries.length * 28 + 36)),
    valueLabel: (value, row) => `${value} · ${row.meta ?? "0%"}`
  });
}

function statusClassName(status: string): string {
  if (/完成|done/i.test(status)) return "is-done";
  if (/搁置|暂停|归档|paused/i.test(status)) return "is-paused";
  if (/规划|计划|planned/i.test(status)) return "is-planned";
  return "is-active";
}

function progressClassName(label: string): string {
  if (label === "100%+") return "is-done";
  if (label === "80-99%") return "is-warning";
  if (label === "未设置") return "is-muted";
  return "is-active";
}

function formatProjectProgress(value: unknown): string {
  const progress = projectProgressValue(value);
  return progress === null ? "未设置" : `${formatSignedNumber(progress)}%`;
}

function projectProgressValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function projectRosterColumns() {
  return [
    { key: "name", label: "项目" },
    { key: "status", label: "状态" },
    { key: "progress", label: "进度", format: formatProjectProgress },
    { key: "atomCount", label: "关联原子" },
    { key: "eventCount", label: "事件" },
    { key: "transactionCount", label: "交易" },
    { key: "totalAmount", label: "收支", format: formatMoney, numeric: true },
    { key: "lastActivityAt", label: "最近活动", format: formatTimestamp }
  ];
}

function projectRosterSubtitle(item: Record<string, unknown>): string {
  const status = String(item.status ?? "").trim();
  const progress = formatProjectProgress(item.progress);
  return compactSubtitle([status || "未设置状态", progress]);
}


