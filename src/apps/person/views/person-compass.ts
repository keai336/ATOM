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

export function registerPersonCompassView(
  registry: ViewRegistry
): void {
  registry.register("person-compass", async (container, context) => {
      const dataset = await context.consumers.person.collection();
      const items = dataset.items as Array<Record<string, unknown>>;
      await LifeOSUICore.renderPageStack(container, {
        modules: [
          {
            key: "person-metrics",
            priority: "primary",
            render: (host) => {
              ViewKit.renderMetricCards(host, {
                人物数: items.length,
                互动原子: sum(items, "atomCount"),
                总时长: formatSignedNumber(sum(items, "totalTime"))
              });
            }
          },
          {
            key: "person-birthday",
            priority: "secondary",
            render: (host) => {
              renderBirthdayRadar(host, context, items);
            }
          },
          {
            key: "person-ranks",
            priority: "secondary",
            render: (host) => {
              renderPersonRankLists(host, context, items);
            }
          },
          {
            key: "person-roster",
            priority: "secondary",
            render: (host) => {
              const rosterItems = items.map(objectSummaryFilterItem);
              LifeOSUICore.renderRoster(host, {
                title: "人物详情",
                items: rosterItems,
                columns: personRosterColumns(),
                app: context.app,
                sourcePath: (item) => String(item.sourcePath ?? ""),
                sourceLine: (item) => Number.isFinite(Number(item.line)) ? Number(item.line) : undefined,
                mobileCard: {
                  title: (item) => String(item.name ?? "未命名人物"),
                  subtitle: (item) => personRosterSubtitle(item),
                  stats: [
                    { label: "互动", value: (item) => String(item.atomCount ?? 0) },
                    { label: "时长", value: (item) => formatSignedNumber(item.totalTime) },
                    { label: "情感", value: (item) => formatSignedNumber(item.averageEmotion) },
                    { label: "最近", value: (item) => formatTimestamp(item.lastActivityAt) }
                  ]
                },
                filters: { links: false, tags: { maxVisible: 8, excludePathLike: true } },
                sort: objectSummarySortFields(),
                pageSize: 20,
                storageKey: "person-compass",
                placeholder: "筛选人物或业务标签"
              });
            }
          }
        ]
      });
    });
}

function renderPersonRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "atom-rank-grid" });
  renderRankModule(grid, context, "互动时长排行", rankRows(items, "totalTime", {
    valueAsTime: true,
    meta: (item) => `${Number(item.atomCount ?? 0)} 条互动`
  }));
  renderRankModule(grid, context, "情绪排行", rankRows(items, "averageEmotion", {
    absolute: true,
    meta: (item) => `最近 ${formatTimestamp(item.lastActivityAt)}`
  }));
}

function personRosterColumns() {
  return [
    { key: "name", label: "人物" },
    { key: "atomCount", label: "互动" },
    { key: "totalTime", label: "时长", format: formatSignedNumber, numeric: true },
    { key: "averageEmotion", label: "情感", format: formatSignedNumber, numeric: true },
    { key: "lastActivityAt", label: "最近", format: formatTimestamp },
    { key: "birthday", label: "生日", format: formatBirthday }
  ];
}

function personRosterSubtitle(item: Record<string, unknown>): string {
  const birthday = formatBirthday(item.birthday);
  if (birthday !== "未设置") return `生日 ${birthday}`;
  const interactionCount = Number(item.atomCount ?? 0);
  return interactionCount > 0 ? `${interactionCount} 次互动` : String(item.objectType ?? "person");
}

function renderBirthdayRadar(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>, limit = 30): void {
  const upcoming = items
    .map((item) => {
      const birthday = item.birthday && typeof item.birthday === "object" ? item.birthday as Record<string, unknown> : null;
      const days = Number(birthday?.days);
      return birthday && !birthday.error && Number.isFinite(days)
        ? { item, birthday, days }
        : null;
    })
    .filter((entry): entry is { item: Record<string, unknown>; birthday: Record<string, unknown>; days: number } => !!entry && entry.days <= limit)
    .sort((left, right) => left.days - right.days);

  const top = upcoming.slice(0, Math.max(1, limit));
  const body = ViewKit.renderModuleShell(container, {
    title: `未来${limit}天生日`,
    count: top.length,
    detail: upcoming.length ? `${top.length}/${upcoming.length}` : "近期生日"
  });
  if (!upcoming.length) {
    ViewKit.renderEmptyState(body, `未来${limit}天没有生日记录`, "人物对象缺少生日字段，或生日不在当前窗口内。");
    return;
  }

  const list = body.createDiv({ cls: "atom-birthday-list" });
  for (const entry of top) {
    const { item, birthday, days } = entry;
    const urgency = birthdayUrgency(days);
    const targetDate = String(birthday.targetDate ?? "");
    const original = String(birthday.original ?? "");
    const targetLabel = targetDate.match(/\d{4}-\d{2}-\d{2}/) ? targetDate.slice(5) : targetDate;
    const progress = Math.max(0, Math.min(100, ((90 - days) / 90) * 100));
    const card = list.createDiv({ cls: `atom-birthday-card is-${urgency}` });
    card.createDiv({ cls: "atom-birthday-countdown", text: days <= 0 ? "今天" : `D-${days}` });
    const main = card.createDiv({ cls: "atom-birthday-main" });
    const title = main.createDiv({ cls: "atom-birthday-title" });
    const sourcePath = String(item.sourcePath ?? "");
    const link = title.createEl("a", {
      cls: "internal-link atom-birthday-name",
      text: String(item.name ?? (sourcePath || "未命名人物")),
      attr: { "data-href": sourcePath, href: sourcePath }
    });
    link.addEventListener("click", () => {
      if (sourcePath) void context.app.workspace.openLinkText(sourcePath, sourcePath, false);
    });
    if (birthday.isLunar) title.createDiv({ cls: "atom-birthday-badge", text: "农" });
    main.createDiv({
      cls: "atom-birthday-meta",
      text: birthday.isLunar ? `农历 ${original} -> ${targetLabel} · 还有 ${days} 天` : `${original || targetLabel} · 还有 ${days} 天`
    });
    const progressTrack = main.createDiv({ cls: "atom-birthday-progress" });
    progressTrack.createDiv({
      cls: "atom-birthday-progress-bar",
      attr: { style: `width:${progress.toFixed(1)}%` }
    });
  }
}

function birthdayUrgency(days: number): string {
  if (days <= 3) return "critical";
  if (days <= 7) return "urgent";
  if (days <= 30) return "soon";
  if (days <= 90) return "normal";
  return "distant";
}

