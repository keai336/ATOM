import type { App } from "obsidian";
import type { AtomRecord, DiagnosticsSnapshot, LifeOSDataset, ObjectRecord } from "../types";
import type { ObjectSelector } from "../consumer/consumers";
import { formatMoney, formatSignedNumber, formatTimestamp, ViewKit } from "./view-kit";
import type { FilterSortOption, RankListRow } from "./view-kit";
import { LifeOSUICore } from "./uicore";
import {
  atomsToViewItems,
  financeCategoryToViewItem,
  financeDailyToViewItem,
  livingCostToViewItem,
  objectToViewItem,
  type ActivityViewItem
} from "./view-items";
import type { ViewRegistry } from "./view-registry";

export function registerDefaultViews(
  registry: ViewRegistry,
  diagnostics: () => Promise<DiagnosticsSnapshot>,
  actions: { rebuild?: () => Promise<void>; clear?: () => Promise<void> } = {}
): void {
  registry.register("diagnostics", async (container) => {
    const snapshot = await diagnostics();
    container.addClass("lifeos-diagnostics");
    ViewKit.renderMetricCards(container, {
      schema: snapshot.schemaVersion,
      sources: snapshot.sourceFiles,
      atoms: snapshot.atoms,
      objects: snapshot.objects,
      extensions: snapshot.extensions,
      projections: snapshot.projections,
      dirty: snapshot.dirtyProjections,
      queue: snapshot.queuePending,
      failed: snapshot.queueFailed ?? 0
    });
    const panel = container.createDiv({ cls: "lifeos-panel" });
    panel.createEl("div", { text: `backend ${snapshot.storeBackend ?? "unknown"}` });
    panel.createEl("div", { text: `queue ${snapshot.queueRunning ? "running" : "idle"}${snapshot.queuePaused ? " paused" : ""}` });
    panel.createEl("div", { text: `parser ${snapshot.parserVersion}` });
    panel.createEl("div", { text: snapshot.contractFingerprint });
    panel.createEl("div", { text: `last index ${snapshot.lastIndexDuration}ms` });
    for (const warning of snapshot.warnings) panel.createEl("div", { text: warning });
    for (const error of snapshot.errors) panel.createEl("div", { text: error });
    const buttons = container.createDiv({ cls: "lifeos-filterbar" });
    buttons.createEl("button", { text: "Rebuild index" }).addEventListener("click", async () => {
      await actions.rebuild?.();
    });
    buttons.createEl("button", { text: "Clear index" }).addEventListener("click", async () => {
      await actions.clear?.();
    });
  });

  registry.register("legacy-compare", async (container, context) => {
    const [wallets, persons, projects, tasks] = await Promise.all([
      context.consumers.wallet.collection(),
      context.consumers.person.collection(),
      context.consumers.project.collection(),
      context.consumers.task.compass()
    ]);
    ViewKit.renderMetricCards(container, {
      钱包: wallets.items.length,
      人物: persons.items.length,
      项目: projects.items.length,
      任务: tasks.items.length
    });
    container.createDiv({
      cls: "lifeos-panel",
      text: "当前页显示 IndexedDB consumer 结果。旧 JS ViewCore 对照请看 reports 下的 viewcore parity 报告。"
    });
  });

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

  registry.register("wallet-profile", async (container, context, params) => {
    const dataset = await context.consumers.wallet.profile(selectorFromParams(params, currentFilePath(context)));
    const profile = dataset.items[0] as {
      object?: { name?: string };
      atoms?: unknown[];
      transactions?: unknown[];
      relatedEvents?: unknown[];
      projection?: { payload?: Record<string, unknown> };
      kpis?: Record<string, unknown>;
      summary?: Record<string, unknown>;
      upcomingBills?: Array<Record<string, unknown>>;
    };
    const transactions = Array.isArray(profile.transactions) ? profile.transactions : Array.isArray(profile.atoms) ? profile.atoms : [];
    if (!profile.object && transactions.length === 0) {
      ViewKit.renderEmptyState(container, "未匹配到钱包对象", "请在钱包对象页使用该视图，或在 lifeos-view 中显式提供 path/name。");
      return;
    }
    const summary = profile.summary ?? profile.projection?.payload ?? {};
    ViewKit.renderMetricCards(container, {
      当前余额: formatMoney(summary.currentBalance ?? summary.balance ?? profile.kpis?.net ?? 0),
      负债: formatMoney(summary.debt ?? -Number(summary.liabilities ?? 0)),
      信用额度: formatMoney(summary.creditLimit ?? 0),
      可用额度: formatMoney(summary.availableCredit ?? 0),
      未来流入: formatMoney(summary.futureInflow ?? 0),
      未来流出: formatMoney(summary.futureOutflow ?? 0),
      交易数: transactions.length
    });
    renderWalletProfileSections(container, context, profile as WalletProfileModel);
    renderDebugPanelIfRequested(container, params, dataset, "WalletProfile Debug");
  });

  registry.register("project-compass", async (container, context) => {
    const dataset = await context.consumers.project.collection();
    const items = dataset.items as Array<Record<string, unknown>>;
    ViewKit.renderMetricCards(container, {
      项目数: items.length,
      关联原子: sum(items, "atomCount"),
      项目收支: formatMoney(sum(items, "totalAmount"))
    });
    renderProjectDistributions(container, items);
    renderProjectRankLists(container, context, items);
    const rosterItems = items.map(objectSummaryFilterItem);
    LifeOSUICore.renderRoster(container, {
      title: "项目详情",
      items: rosterItems,
      columns: projectRosterColumns(),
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
  });

  registry.register("person-compass", async (container, context) => {
    const dataset = await context.consumers.person.collection();
    const items = dataset.items as Array<Record<string, unknown>>;
    ViewKit.renderMetricCards(container, {
      人物数: items.length,
      互动原子: sum(items, "atomCount"),
      总时长: formatSignedNumber(sum(items, "totalTime"))
    });
    renderBirthdayRadar(container, context, items);
    renderPersonRankLists(container, context, items);
    const rosterItems = items.map(objectSummaryFilterItem);
    LifeOSUICore.renderRoster(container, {
      title: "人物详情",
      items: rosterItems,
      columns: personRosterColumns(),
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
  });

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

  registry.register("task-profile", async (container, context, params) => {
    const dataset = await context.consumers.task.profile(selectorFromParams(params, currentFilePath(context)));
    const profile = dataset.items[0] as ProfileActivityModel;
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit.renderEmptyState(container, "未匹配到任务对象", "请在任务对象页使用该视图，或在 lifeos-view 中显式提供 path/name。");
      return;
    }
    ViewKit.renderMetricCards(container, {
      事件: profile.events?.length ?? 0,
      交易: profile.transactions?.length ?? 0,
      总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
      净额: formatMoney(dataset.metrics?.net ?? 0),
      状态: String(profile.config?.status ?? "未设置"),
      截止: String(profile.config?.dueDate ?? "未设置"),
      优先级: String(profile.config?.priority ?? "未设置")
    });
    renderObjectIdentityModule(container, context, profile, "任务画像");
    renderConfigModule(container, profile, "任务属性");
    renderProfileActivitySections(container, context, profile, {
      kind: "task-profile",
      title: "任务活动",
      emptyTitle: "暂无任务活动",
      filterPlaceholder: "筛选任务事件或交易"
    });
    renderDebugPanelIfRequested(container, params, dataset, "TaskProfile Debug");
  });

  registry.register("person-profile", async (container, context, params) => {
    const dataset = await context.consumers.person.profile(selectorFromParams(params, currentFilePath(context)));
    const profile = dataset.items[0] as {
      object?: { name?: string };
      timeline?: unknown[];
      transactions?: unknown[];
      events?: unknown[];
      birthday?: Record<string, unknown> | null;
    };
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit.renderEmptyState(container, "未匹配到人物对象", "请在人物对象页使用该视图，或在 lifeos-view 中显式提供 path/name。");
      return;
    }
    ViewKit.renderMetricCards(container, {
      事件: profile.events?.length ?? 0,
      交易: profile.transactions?.length ?? 0,
      总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
      情感均值: formatSignedNumber(dataset.metrics?.averageEmotion ?? 0),
      生日倒数: formatBirthday(profile.birthday)
    });
    renderProfileActivitySections(container, context, profile as ProfileActivityModel, {
      kind: "person-profile",
      title: "往来活动",
      emptyTitle: "暂无往来记录",
      filterPlaceholder: "筛选人物事件或交易"
    });
    renderDebugPanelIfRequested(container, params, dataset, "PersonProfile Debug");
  });

  registry.register("project-profile", async (container, context, params) => {
    const dataset = await context.consumers.project.profile(selectorFromParams(params, currentFilePath(context)));
    const profile = dataset.items[0] as { object?: { name?: string }; timeline?: unknown[]; events?: unknown[]; transactions?: unknown[]; config?: Record<string, unknown> };
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit.renderEmptyState(container, "未匹配到项目对象", "请在项目对象页使用该视图，或在 lifeos-view 中显式提供 path/name。");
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
    renderProfileActivitySections(container, context, profile as ProfileActivityModel, {
      kind: "project-profile",
      title: "项目活动",
      emptyTitle: "暂无项目活动",
      filterPlaceholder: "筛选项目事件或交易"
    });
    renderDebugPanelIfRequested(container, params, dataset, "ProjectProfile Debug");
  });

  registry.register("object-profile", async (container, context, params) => {
    const dataset = await context.consumers.object.profile(selectorFromParams(params, currentFilePath(context)));
    const profile = dataset.items[0] as ProfileActivityModel;
    if (!profile.object && !(profile.timeline ?? []).length) {
      ViewKit.renderEmptyState(container, "未匹配到对象", "请在对象页使用该视图，或在 lifeos-view 中显式提供 path/name。");
      return;
    }
    ViewKit.renderMetricCards(container, {
      类型: objectTypeLabel(profile.object?.objectType),
      原子: dataset.metrics?.atoms ?? profile.timeline?.length ?? 0,
      事件: profile.events?.length ?? 0,
      交易: profile.transactions?.length ?? 0,
      总时长: formatSignedNumber(dataset.metrics?.totalTime ?? 0),
      净额: formatMoney(dataset.metrics?.net ?? 0)
    });
    renderObjectIdentityModule(container, context, profile, "对象画像");
    renderConfigModule(container, profile, "对象属性");
    renderProfileActivitySections(container, context, profile, {
      kind: "object-profile",
      title: "对象活动",
      emptyTitle: "暂无对象活动",
      filterPlaceholder: "筛选对象事件或交易"
    });
    renderDebugPanelIfRequested(container, params, dataset, "ObjectProfile Debug");
  });

  registry.register("living-cost", async (container, context) => {
    const dataset = await context.consumers.livingCost.summary();
    const item = (dataset.items[0] ?? {}) as Record<string, unknown>;
    const items = await context.consumers.livingCost.items();
    const livingItems = items.items as Array<Record<string, unknown>>;
    await LifeOSUICore.renderPageStack(container, {
      modules: [
        {
          key: "living-metrics",
          priority: "primary",
          render: (host) => {
            ViewKit.renderMetricCards(host, {
              项目数: String(item.count ?? 0),
              覆盖天数: String(item.totalDays ?? 0),
              总金额: formatMoney(item.totalAmount ?? 0),
              日均: formatMoney(item.dailyAverage ?? 0),
              在役日均: `${formatMoney(items.metrics?.activeDailyCost ?? 0)}/天`
            });
            renderLivingCostLifecycleDistribution(host, livingItems);
          }
        },
        { key: "living-trends", priority: "primary", render: (host) => renderLivingCostTrendOnly(host, livingItems) },
        { key: "living-details", priority: "secondary", render: (host) => renderLivingCostDetailSection(host, context, livingItems) }
      ]
    });
  });

  registry.register("finance-analysis", async (container, context) => {
    const window = defaultFinanceWindow();
    const analysis = await context.consumers.finance.analysisWindow(window);
    const overview = analysis.overview;
    await LifeOSUICore.renderPageStack(container, {
      modules: [
        {
          key: "finance-metrics",
          priority: "primary",
          render: (host) => {
            host.createDiv({ cls: "lifeos-view-meta", text: `统计窗口 ${window.startDate} ~ ${window.endDate}` });
            ViewKit.renderMetricCards(host, {
              收入: formatMoney(overview.metrics?.income ?? 0),
              支出: formatMoney(overview.metrics?.expense ?? 0),
              净流量: formatMoney(overview.metrics?.net ?? 0),
              交易数: String(overview.metrics?.count ?? 0)
            });
          }
        },
        { key: "finance-dashboard", priority: "primary", render: (host) => renderFinanceDashboard(host, context, analysis) },
        { key: "finance-category", priority: "secondary", render: (host) => renderFinanceCategoryBreakdown(host, context, analysis.category, window) },
        { key: "finance-daily", priority: "secondary", render: (host) => renderFinanceDailySummary(host, analysis.daily, window) }
      ]
    });
  });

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

  registry.register("event-stream", async (container, context) => {
    const dataset = await context.consumers.activity.events();
    const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>);
    ViewKit.renderMetricCards(container, {
      事件: items.length,
      总时长: formatSignedNumber(sum(items, "time")),
      情绪均值: formatSignedNumber(averageNonZero(items, "emotion")),
      来源文件: new Set(items.map((atom) => atom.sourcePath)).size
    });
    renderFilterableTimelineSection(container, context, {
      title: "事件流",
      emptyTitle: "暂无事件",
      items,
      storageKey: "event-stream:events",
      placeholder: "筛选事件"
    });
  });

  registry.register("calendar-heatmap", async (container, context) => {
    const dataset = await context.consumers.activity.all();
    const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>);
    renderFilterableAggregate(container, items, "calendar-heatmap", "筛选日历原子", (body, visible) => {
      renderCalendarHeatmap(body, context, visible);
    });
  });

  registry.register("emotion-chart", async (container, context) => {
    const dataset = await context.consumers.activity.events();
    const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>)
      .filter((atom) => Number(atom.emotion ?? 0) !== 0);
    renderFilterableAggregate(container, items, "emotion-chart", "筛选情绪记录", (body, visible) => {
      renderEmotionTrend(body, context, visible);
    });
  });
}

type ActivityAtom = ActivityViewItem;
type ActivityFilterAtom = ActivityViewItem;

interface WalletProfileModel {
  object?: Pick<ObjectRecord, "name" | "sourcePath">;
  upcomingBills?: WalletBill[];
  transactions?: ActivityFilterAtom[];
  relatedEvents?: ActivityFilterAtom[];
}

interface WalletBill {
  date?: string;
  value?: number;
  wallet?: string;
  walletPath?: string;
  displayText?: string;
  description?: string;
  sourcePath?: string;
  line?: number;
  type?: string;
}

interface ProfileActivityModel {
  object?: Pick<ObjectRecord, "name" | "sourcePath" | "objectType" | "supertag">;
  config?: Record<string, unknown>;
  timeline?: ActivityAtom[];
  events?: ActivityAtom[];
  transactions?: ActivityAtom[];
}

function renderObjectIdentityModule(container: HTMLElement, context: { app: App }, profile: ProfileActivityModel, title: string): void {
  const object = profile.object;
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: profile.timeline?.length ?? 0,
    detail: object ? `${objectTypeLabel(object.objectType)} · ${object.supertag || "未标记"}` : "按选择器匹配"
  });
  const head = body.createDiv({ cls: "lifeos-object-profile-head" });
  const main = head.createDiv({ cls: "lifeos-object-profile-main" });
  main.createDiv({ cls: "lifeos-object-profile-title", text: object?.name ?? "未命名对象" });
  main.createDiv({ cls: "lifeos-object-profile-meta", text: object?.sourcePath ?? "无对象源文件" });
  if (object?.sourcePath) {
    const source = head.createDiv({ cls: "lifeos-object-profile-source" });
    ViewKit.renderSourceRef(context.app, source, {
      sourcePath: object.sourcePath,
      occurredAt: profile.timeline?.[0]?.occurredAt
    });
  }
}

function renderConfigModule(container: HTMLElement, profile: ProfileActivityModel, title: string): void {
  const entries = configEntries(profile.config);
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: entries.length,
    detail: "对象 Frontmatter 与契约字段"
  });
  if (!entries.length) {
    ViewKit.renderEmptyState(body, "暂无对象属性", "当前对象没有可展示的契约字段。");
    return;
  }
  const grid = body.createDiv({ cls: "lifeos-property-grid" });
  for (const [key, value] of entries) {
    const row = grid.createDiv({ cls: "lifeos-property-row" });
    row.createDiv({ cls: "lifeos-property-key", text: key });
    row.createDiv({ cls: "lifeos-property-value", text: value });
  }
}

function renderProfileActivitySections(
  container: HTMLElement,
  context: { app: App },
  profile: ProfileActivityModel,
  options: { kind: string; title: string; emptyTitle: string; filterPlaceholder: string }
): void {
  const activity = atomsToViewItems(profile.timeline ?? [], {
    hideSelfLinks: [profile.object?.sourcePath, profile.object?.name]
  });
  const host = container.createDiv({ cls: "lifeos-profile-activity" });
  host.createDiv({ cls: "lifeos-section-title", text: options.title });
  const identity = profile.object?.sourcePath ?? profile.object?.name ?? "unknown";
  const events = activity.filter((atom) => atom.atomType === "event");
  const transactions = activity.filter((atom) => atom.atomType === "bill");

  renderFilterableTimelineSection(host, context, {
    title: "事件时间线",
    emptyTitle: options.emptyTitle,
    items: events,
    storageKey: `${options.kind}:${identity}:events`,
    placeholder: `${options.filterPlaceholder} · 事件`
  });
  renderFilterableTransactionSection(host, context, {
    title: "交易列表",
    items: transactions,
    storageKey: `${options.kind}:${identity}:transactions`,
    placeholder: `${options.filterPlaceholder} · 交易`
  });
}

function activityFilterAtoms(items: Array<ActivityAtom & Record<string, unknown>>): ActivityFilterAtom[] {
  return atomsToViewItems(items);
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

function pathBaseName(path: string): string {
  return String(path).replace(/\\/g, "/").split("/").pop()?.replace(/\.md$/i, "") ?? path;
}

function startOfLocalDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function configEntries(config: Record<string, unknown> | undefined): Array<[string, string]> {
  const hidden = new Set(["props"]);
  return Object.entries(config ?? {})
    .filter(([key, value]) => !hidden.has(key) && value !== null && value !== undefined && value !== "")
    .map(([key, value]): [string, string] => [key, formatConfigValue(value)])
    .filter(([, value]) => value !== "");
}

function formatConfigValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatConfigValue).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "object" && value !== null) return JSON.stringify(value);
  return String(value ?? "");
}

function objectTypeLabel(type: unknown): string {
  switch (type) {
    case "wallet":
      return "钱包";
    case "person":
      return "人物";
    case "project":
      return "项目";
    case "task":
      return "任务";
    default:
      return "对象";
  }
}

function renderFilterableAggregate(
  container: HTMLElement,
  items: ActivityFilterAtom[],
  storageKey: string,
  placeholder: string,
  render: (body: HTMLElement, visible: ActivityFilterAtom[]) => void
): void {
  const filterHost = container.createDiv();
  const body = container.createDiv({ cls: "lifeos-aggregate-body" });
  ViewKit.renderFilterBar(filterHost, items, (visible) => {
    body.empty();
    render(body, visible);
  }, {}, {
    placeholder,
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
  renderEmotionSummary(body, series);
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

interface ActivityDayBucket {
  day: string;
  count: number;
  totalTime: number;
  net: number;
  averageEmotion: number;
  items: ActivityFilterAtom[];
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

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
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

function parseDayKey(day: string): Date | null {
  const parsed = new Date(`${day}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function renderWalletProfileSections(container: HTMLElement, context: { app: App }, profile: WalletProfileModel): void {
  renderUpcomingBillsModule(container, context, profile.upcomingBills ?? []);
  renderWalletTransactionSection(container, context, profile);
  const relatedEvents = profile.relatedEvents ?? [];
  if (relatedEvents.length) renderTimelineModule(context, container, "关联事件", relatedEvents);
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
  const billsByDay = new Map<string, number>();
  for (const bill of futureBills) {
    const day = String(bill.date ?? "").slice(0, 10);
    if (day) billsByDay.set(day, (billsByDay.get(day) ?? 0) + Number(bill.value ?? 0));
  }

  const points: Array<{ key: string; label: string; values: Record<string, number> }> = [];
  let balance = startBalance;
  let zeroDay: string | null = null;

  for (let offset = 0; offset <= predictionDays; offset += 1) {
    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    if (offset > 0) {
      balance -= estimatedDailyConsumption;
      const dayBill = billsByDay.get(key);
      if (dayBill !== undefined) balance += dayBill;
    }

    // Sample weekly to keep chart readable
    if (offset % 7 === 0 || offset === predictionDays || (zeroDay === null && balance <= 0)) {
      points.push({
        key,
        label: key,
        values: { balance: Math.round(balance * 100) / 100 }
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
    height: 340,
    className: "lifeos-finance-trend lifeos-cashflow-prediction",
    svgClassName: "lifeos-finance-trend-svg",
    scale: "diverging",
    points,
    series: [
      { key: "balance", label: "预测余额", radius: 3, className: "lifeos-finance-trend-line is-net", pointClassName: "lifeos-finance-trend-point is-net" }
    ],
    valueLabel: formatMoney,
    emptyTitle: "暂无预测数据",
    emptyDetail: "当前没有可用于预测的钱包余额数据。",
    pointLabel: (point, series) => `${point.label ?? point.key} ${series.label} ${formatMoney(point.values[series.key] ?? 0)}`
  });
}

function renderFinanceDashboard(
  container: HTMLElement,
  context: { app: App },
  analysis: { trend: LifeOSDataset; category: LifeOSDataset; account: LifeOSDataset; transactions: LifeOSDataset }
): void {
  const grid = container.createDiv({ cls: "lifeos-chart-grid lifeos-finance-dashboard" });
  renderFinanceTrendChart(grid, analysis.trend.items as Array<Record<string, unknown>>);
  renderBarChartModule(grid, context, {
    title: "分类收支图",
    detail: "按金额绝对值排序",
    rows: (analysis.category.items as Array<Record<string, unknown>>).map((item) => ({
      label: String(item.category ?? "未分类"),
      value: Number(item.amount ?? 0),
      meta: Number(item.amount ?? 0) >= 0 ? "收入分类" : "支出分类"
    })),
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-category"
  });
  renderBarChartModule(grid, context, {
    title: "账户现金流",
    detail: "点击账户打开钱包对象",
    rows: (analysis.account.items as Array<Record<string, unknown>>).map((item) => ({
      label: String(item.method ?? "未归属账户"),
      value: Number(item.net ?? 0),
      meta: `收入 ${formatMoney(item.income ?? 0)} · 支出 ${formatMoney(item.expense ?? 0)} · ${Number(item.count ?? 0)} 笔`,
      target: String(item.walletPath ?? "")
    })),
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-account"
  });
  const topRows = (analysis.transactions.items as Array<Record<string, unknown>>)
    .slice(0, 10)
    .map((item) => ({
      label: String(item.displayText ?? item.cleanText ?? item.day ?? "交易"),
      value: Number(item.amount ?? 0),
      meta: `${String(item.day ?? "")} · ${String(item.method ?? "")}`,
      target: String(item.sourcePath ?? ""),
      line: typeof item.line === "number" ? item.line : undefined,
      occurredAt: typeof item.occurredAt === "number" ? item.occurredAt : undefined
    }));
  renderBarChartModule(grid, context, {
    title: "TOP 交易",
    detail: "点击打开来源记录",
    rows: topRows,
    valueLabel: formatMoney,
    className: "lifeos-finance-chart is-top"
  });
}

interface ChartRow {
  label: string;
  value: number;
  meta?: string;
  target?: string;
  line?: number;
  occurredAt?: number;
}

function renderBarChartModule(
  container: HTMLElement,
  context: { app: App },
  options: {
    title: string;
    detail: string;
    rows: ChartRow[];
    valueLabel: (value: number) => string;
    className?: string;
  }
): void {
  LifeOSUICore.renderDivergingBarChart(container, {
    title: options.title,
    detail: options.detail,
    height: 260,
    className: options.className,
    rows: options.rows,
    valueLabel: options.valueLabel,
    onOpenTarget: (row) => {
      if (!row.target) return;
      void context.app.workspace.openLinkText(row.target, row.target, false, { eState: { line: row.line } });
    }
  });
}

function renderFinanceTrendChart(container: HTMLElement, rows: Array<Record<string, unknown>>): void {
  const points = rows
    .filter((row) => row.day && row.day !== "undated")
    .map((row) => ({
      key: String(row.day),
      label: String(row.day),
      values: {
        income: Number(row.income ?? 0),
        expense: Number(row.expense ?? 0),
        net: Number(row.net ?? 0)
      },
      meta: { count: Number(row.count ?? 0) }
    }));
  LifeOSUICore.renderLineChart(container, {
    title: "现金流趋势",
    count: points.length,
    detail: "收入/支出/净流量 · hover 查看每日值",
    height: 290,
    className: "lifeos-finance-trend",
    svgClassName: "lifeos-finance-trend-svg",
    points,
    series: [
      { key: "income", label: "收入" },
      { key: "expense", label: "支出" },
      { key: "net", label: "净流量", radius: 4 }
    ],
    valueLabel: formatMoney,
    emptyTitle: "暂无趋势数据",
    emptyDetail: "当前窗口内没有带日期的财务记录。",
    pointLabel: (point, series) => `${point.label ?? point.key} ${financeTrendLabel(series.key)} ${formatMoney(point.values[series.key] ?? 0)} · ${Number(point.meta?.count ?? 0)} 笔`
  });
}

function financeTrendLabel(key: string): string {
  if (key === "income") return "收入";
  if (key === "expense") return "支出";
  return "净流量";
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

function renderPersonRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule(grid, context, "互动时长排行", rankRows(items, "totalTime", {
    valueAsTime: true,
    meta: (item) => `${Number(item.atomCount ?? 0)} 条互动`
  }));
  renderRankModule(grid, context, "情绪排行", rankRows(items, "averageEmotion", {
    absolute: true,
    meta: (item) => `最近 ${formatTimestamp(item.lastActivityAt)}`
  }));
}

function renderProjectRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule(grid, context, "投入排行", rankRows(items, "totalTime", {
    valueAsTime: true,
    meta: (item) => `${Number(item.eventCount ?? 0)} 个事件`
  }));
  renderRankModule(grid, context, "资金排行", rankRows(items, "totalAmount", {
    valueAsMoney: true,
    absolute: true,
    meta: (item) => `${Number(item.transactionCount ?? 0)} 笔交易`
  }));
  renderRankModule(grid, context, "进度排行", rankRows(items, "progress", {
    meta: (item) => String(item.status ?? "未设置")
  }));
}

function renderTaskRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-rank-grid" });
  renderRankModule(grid, context, "任务活动排行", rankRows(items, "atomCount", {
    meta: (item) => `最近 ${formatTimestamp(item.lastActivityAt)}`
  }));
}

function renderRankModule(container: HTMLElement, context: { app: App }, title: string, rows: RankListRow[]): void {
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: rows.length,
    detail: "按当前索引聚合"
  });
  ViewKit.renderRankList(body, { app: context.app, rows });
}

function rankRows(
  items: Array<Record<string, unknown>>,
  key: string,
  options: { absolute?: boolean; valueAsMoney?: boolean; valueAsTime?: boolean; meta?: (item: Record<string, unknown>) => string } = {}
): RankListRow[] {
  return [...items]
    .map((item) => {
      const raw = Number(item[key] ?? 0);
      const value = Number.isFinite(raw) ? raw : 0;
      return {
        label: String(item.name ?? item.sourcePath ?? "未命名"),
        target: String(item.sourcePath ?? ""),
        value: options.absolute ? Math.abs(value) : value,
        money: options.valueAsMoney ? value : undefined,
        time: options.valueAsTime ? value : undefined,
        count: options.valueAsMoney || options.valueAsTime ? undefined : value,
        meta: options.meta?.(item),
        evidence: String(item.sourcePath ?? "") ? [String(item.sourcePath)] : []
      } satisfies RankListRow;
    })
    .sort((left, right) => Math.abs(Number(right.value ?? 0)) - Math.abs(Number(left.value ?? 0)))
    .slice(0, 10);
}

function renderUpcomingBillsModule(container: HTMLElement, context: { app: App }, bills: WalletBill[]): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "近期账单",
    count: bills.length,
    detail: "按还款日期排序"
  });
  if (!bills.length) {
    ViewKit.renderEmptyState(body, "近期无待办账单", "当前钱包没有未来账单或还款提醒。");
    return;
  }
  const list = body.createDiv({ cls: "lifeos-bill-list" });
  for (const bill of bills) {
    const amount = Number(bill.value ?? 0);
    const row = list.createDiv({ cls: "lifeos-bill-row" });
    if (bill.sourcePath) {
      ViewKit.bindSourceOpen(context.app, row, {
        sourcePath: bill.sourcePath,
        line: bill.line
      });
    }
    row.createDiv({ cls: "lifeos-bill-date", text: formatShortDate(bill.date) });
    const main = row.createDiv({ cls: "lifeos-bill-main" });
    main.createDiv({ cls: "lifeos-bill-title", text: String(bill.displayText ?? bill.description ?? "未命名账单") });
    main.createDiv({ cls: "lifeos-bill-meta", text: [bill.type, bill.date].filter(Boolean).join(" · ") });
    row.createDiv({
      cls: `lifeos-bill-amount ${amount >= 0 ? "is-income" : "is-expense"}`,
      text: formatMoney(amount)
    });
    if (bill.sourcePath) {
      const source = row.createDiv({ cls: "lifeos-bill-source" });
      ViewKit.renderSourceRef(context.app, source, {
        sourcePath: bill.sourcePath,
        line: bill.line,
        occurredAt: dateToTime(bill.date)
      });
    }
  }
}

function renderWalletTransactionSection(container: HTMLElement, context: { app: App }, profile: WalletProfileModel): void {
  const transactions = atomsToViewItems(profile.transactions ?? [], {
    hideSelfLinks: [profile.object?.sourcePath, profile.object?.name]
  });
  const host = container.createDiv({ cls: "lifeos-wallet-transactions" });
  host.createDiv({ cls: "lifeos-section-title", text: "交易明细" });
  const identity = profile.object?.sourcePath ?? profile.object?.name ?? "unknown";
  renderFilterableTransactionSection(host, context, {
    title: "全部交易",
    items: transactions,
    storageKey: `wallet-profile:${identity}:transactions`,
    placeholder: "筛选钱包交易"
  });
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
    .filter((entry): entry is { item: Record<string, unknown>; birthday: Record<string, unknown>; days: number } => !!entry)
    .sort((left, right) => left.days - right.days);

  const top = upcoming.slice(0, Math.max(1, limit));
  const body = ViewKit.renderModuleShell(container, {
    title: "生日雷达",
    count: top.length,
    detail: upcoming.length ? `Top ${top.length}/${upcoming.length}` : "近期生日"
  });
  if (!upcoming.length) {
    ViewKit.renderEmptyState(body, "近期没有生日记录", "人物对象缺少生日字段，或生日格式暂不可识别。");
    return;
  }

  const list = body.createDiv({ cls: "lifeos-birthday-list" });
  for (const entry of top) {
    const { item, birthday, days } = entry;
    const urgency = birthdayUrgency(days);
    const targetDate = String(birthday.targetDate ?? "");
    const original = String(birthday.original ?? "");
    const targetLabel = targetDate.match(/\d{4}-\d{2}-\d{2}/) ? targetDate.slice(5) : targetDate;
    const progress = Math.max(0, Math.min(100, ((90 - days) / 90) * 100));
    const card = list.createDiv({ cls: `lifeos-birthday-card is-${urgency}` });
    card.createDiv({ cls: "lifeos-birthday-countdown", text: days <= 0 ? "今天" : `D-${days}` });
    const main = card.createDiv({ cls: "lifeos-birthday-main" });
    const title = main.createDiv({ cls: "lifeos-birthday-title" });
    const sourcePath = String(item.sourcePath ?? "");
    const link = title.createEl("a", {
      cls: "internal-link lifeos-birthday-name",
      text: String(item.name ?? (sourcePath || "未命名人物")),
      attr: { "data-href": sourcePath, href: sourcePath }
    });
    link.addEventListener("click", () => {
      if (sourcePath) void context.app.workspace.openLinkText(sourcePath, sourcePath, false);
    });
    if (birthday.isLunar) title.createDiv({ cls: "lifeos-birthday-badge", text: "农" });
    main.createDiv({
      cls: "lifeos-birthday-meta",
      text: birthday.isLunar ? `农历 ${original} -> ${targetLabel} · 还有 ${days} 天` : `${original || targetLabel} · 还有 ${days} 天`
    });
    const progressTrack = main.createDiv({ cls: "lifeos-birthday-progress" });
    progressTrack.createDiv({
      cls: "lifeos-birthday-progress-bar",
      attr: { style: `width:${progress.toFixed(1)}%` }
    });
  }
}

function renderProjectDistributions(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-distribution-grid" });
  renderStatusDistribution(grid, items);
  renderProgressDistribution(grid, items);
}

type FinanceWindow = { startDate: string; endDate: string };

function defaultFinanceWindow(today = new Date()): FinanceWindow {
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  return { startDate: dateInputValue(start), endDate: dateInputValue(end) };
}

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderFinanceDailySummary(container: HTMLElement, dataset: LifeOSDataset, window?: FinanceWindow): void {
  const rows = (dataset.items as Array<Record<string, unknown>>).map((item) => financeDailyToViewItem(item, formatMoney));
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  const renderRows = (visible: Array<Record<string, unknown>>) => {
    body.empty();
    const total = visible.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit.renderModuleShell(body, {
      title: "日汇总",
      count: visible.length,
      detail: `${window ? `${window.startDate} ~ ${window.endDate} · ` : ""}筛选合计 ${formatMoney(total)}`
    });
    const tableHost = moduleBody.createDiv({ cls: "lifeos-table-scroll" });
    ViewKit.renderDataTable(tableHost, { ...dataset, items: visible }, [
      { key: "day", label: "日期" },
      { key: "amount", label: "金额", format: formatMoney, numeric: true }
    ]);
  };
  ViewKit.renderFilterBar(filterHost, rows as never, (visible) => renderRows(visible as never), {
    startDate: window?.startDate,
    endDate: window?.endDate
  }, {
    placeholder: "筛选日期或金额",
    storageKey: window ? `finance-analysis:daily:${window.startDate}:${window.endDate}` : "finance-analysis:daily",
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "day", label: "按日期", direction: "desc" },
      { key: "amount", label: "按金额", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

function renderFinanceCategoryBreakdown(container: HTMLElement, context: { app: App }, dataset: LifeOSDataset, window?: FinanceWindow): void {
  const rows = (dataset.items as Array<Record<string, unknown>>).map((item) => financeCategoryToViewItem(item, formatMoney));
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  const renderRows = (visible: Array<Record<string, unknown>>) => {
    body.empty();
    const total = visible.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
    const moduleBody = ViewKit.renderModuleShell(body, {
      title: "分类排行",
      count: visible.length,
      detail: `${window ? `${window.startDate} ~ ${window.endDate} · ` : ""}筛选合计 ${formatMoney(total)}`
    });
    const rankRows = visible
      .map((item) => ({
        label: String(item.category ?? "未分类"),
        value: Math.abs(Number(item.amount ?? 0)),
        money: Number(item.amount ?? 0),
        meta: Number(item.amount ?? 0) >= 0 ? "收入分类" : "支出分类"
      } satisfies RankListRow))
      .sort((left, right) => Math.abs(Number(right.money ?? 0)) - Math.abs(Number(left.money ?? 0)));
    ViewKit.renderRankList(moduleBody, { app: context.app, rows: rankRows });
    const tableHost = moduleBody.createDiv({ cls: "lifeos-table-scroll" });
    ViewKit.renderDataTable(tableHost, { ...dataset, items: visible }, [
      { key: "category", label: "分类" },
      { key: "amount", label: "金额", format: formatMoney, numeric: true }
    ]);
  };
  ViewKit.renderFilterBar(filterHost, rows as never, (visible) => renderRows(visible as never), {}, {
    placeholder: "筛选分类",
    storageKey: "finance-analysis:category",
    emitInitial: true,
    sortFields: [
      { key: "category", label: "按分类", direction: "asc" },
      { key: "amount", label: "按金额", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

function renderLivingCostSummaryModule(container: HTMLElement, dataset: LifeOSDataset): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "生活成本总览",
    count: dataset.items.length,
    detail: "由 LIFE 原子投影"
  });
  ViewKit.renderDataTable(body, dataset as never, [
    { key: "count", label: "项目数" },
    { key: "totalDays", label: "覆盖天数" },
    { key: "totalAmount", label: "总金额", format: formatMoney, numeric: true },
    { key: "dailyAverage", label: "日均", format: formatMoney, numeric: true }
  ]);
}

function renderLivingCostTrendOnly(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  renderLivingCostTrendModule(container, items);
}

function renderLivingCostLifecycleDistribution(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "lifeos-distribution-grid" });
  const lifecycleBody = ViewKit.renderModuleShell(grid, {
    title: "生命周期状态",
    count: items.length,
    detail: "在役/退役/未开始"
  });
  const counts = new Map<string, number>();
  for (const item of items) {
    const status = item.isActive ? "在役" : item.isRetired ? "已退役" : "未开始";
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  renderDistributionRows(lifecycleBody, [...counts.entries()], items.length, livingCostStatusClassName);
}

type LivingCostTrendMode = "week" | "month" | "year";

interface LivingCostTrendItem {
  start: Date;
  cost: number;
  days: number;
  actualDays: number | null;
  retiredDate: Date | null;
}

interface LivingCostTrendPoint {
  label: string;
  expected: number;
  actual: number;
}

function renderLivingCostTrendModule(container: HTMLElement, items: Array<Record<string, unknown>>): void {
  const host = container.createDiv();
  let mode: LivingCostTrendMode = "week";
  const render = () => {
    host.empty();
    const trend = buildLivingCostTrend(items, mode);
    const hasValue = trend.some((point) => point.expected !== 0 || point.actual !== 0);
    LifeOSUICore.renderLineChart(host, {
      title: "成本趋势",
      count: items.length,
      detail: "预期/实际日均 · 周/月/年",
      height: 310,
      className: "lifeos-living-cost-trend",
      svgClassName: "lifeos-cost-trend-svg",
      gridLineClassName: () => "lifeos-cost-trend-gridline",
      axisLabelClassName: "lifeos-cost-trend-axis",
      scale: "positive",
      legend: false,
      points: hasValue ? trend.map((point) => ({
        key: point.label,
        label: point.label,
        values: { expected: point.expected, actual: point.actual }
      })) : [],
      series: [
        { key: "expected", label: "预期", className: "lifeos-cost-trend-line is-expected", pointClassName: "lifeos-cost-trend-point is-expected", radius: 4 },
        { key: "actual", label: "实际", className: "lifeos-cost-trend-line is-actual", pointClassName: "lifeos-cost-trend-point is-actual", radius: 4 }
      ],
      valueLabel: formatMoney,
      emptyTitle: "暂无趋势数据",
      emptyDetail: "当前 LIFE 条目缺少可计算的开始日期、金额或服役天数。",
      pointLabel: (point, series) => `${point.label ?? point.key} ${series.label} ${formatMoney(point.values[series.key] ?? 0)}/天`,
      renderControls: (body) => {
        ViewKit.renderSegmentedControl(body.createDiv(), {
          value: mode,
          ariaLabel: "生活成本趋势周期",
          options: [
            { key: "week", label: "周" },
            { key: "month", label: "月" },
            { key: "year", label: "年" }
          ],
          onChange: (next) => {
            mode = next as LivingCostTrendMode;
            render();
          }
        });
        const legend = body.createDiv({ cls: "lifeos-cost-trend-legend" });
        legend.createDiv({ cls: "lifeos-cost-trend-legend-item is-expected", text: "预期" });
        legend.createDiv({ cls: "lifeos-cost-trend-legend-item is-actual", text: "实际" });
      }
    });
  };
  render();
}

function buildLivingCostTrend(items: Array<Record<string, unknown>>, mode: LivingCostTrendMode): LivingCostTrendPoint[] {
  const today = startOfLocalDay(new Date());
  const trendItems = items.map(normalizeLivingCostTrendItem).filter((item): item is LivingCostTrendItem => !!item);
  const ranges: Array<{ label: string; start: Date; end: Date }> = [];
  if (mode === "week") {
    for (let index = 11; index >= 0; index -= 1) {
      const end = addDays(today, -index * 7);
      const start = addDays(end, -6);
      ranges.push({ label: `${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`, start, end });
    }
  } else {
    const months = mode === "month" ? 6 : 12;
    for (let index = months - 1; index >= 0; index -= 1) {
      const cursor = new Date(today);
      cursor.setMonth(today.getMonth() - index);
      const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
      ranges.push({ label: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`, start, end });
    }
  }
  return ranges.map((range) => ({
    label: range.label,
    expected: trendItems.reduce((total, item) => total + livingCostPeriodAverage(item, range.start, range.end, false, today), 0),
    actual: trendItems.reduce((total, item) => total + livingCostPeriodAverage(item, range.start, range.end, true, today), 0)
  }));
}

function normalizeLivingCostTrendItem(item: Record<string, unknown>): LivingCostTrendItem | null {
  const startMs = Number(item.occurredAt ?? 0);
  const start = Number.isFinite(startMs) && startMs > 0 ? startOfLocalDay(new Date(startMs)) : null;
  const cost = Number(item.cost ?? Math.abs(Number(item.amount ?? 0)));
  const days = Number(item.days ?? 0);
  if (!start || !Number.isFinite(cost) || cost <= 0 || !Number.isFinite(days) || days <= 0) return null;
  const rawActualDays = item.actualDays === null || item.actualDays === undefined ? null : Number(item.actualDays);
  const actualDays = Number.isFinite(rawActualDays) && rawActualDays !== null && rawActualDays > 0 ? rawActualDays : null;
  const declaredRetiredDate = typeof item.retiredDate === "string" && item.retiredDate ? parseDayKey(item.retiredDate) : null;
  return {
    start,
    cost,
    days,
    actualDays,
    retiredDate: declaredRetiredDate ?? (actualDays ? addDays(start, actualDays) : null)
  };
}

function livingCostPeriodAverage(
  item: LivingCostTrendItem,
  periodStart: Date,
  periodEnd: Date,
  useActual: boolean,
  today: Date
): number {
  const activeStart = addDays(item.start, 1);
  const hasRetirementPlan = item.actualDays !== null || !!item.retiredDate;
  const activeEnd = hasRetirementPlan ? item.retiredDate ?? addDays(item.start, item.actualDays ?? item.days) : today;
  const expectedRate = item.cost / item.days;
  let rate = expectedRate;
  if (useActual) {
    if (hasRetirementPlan) {
      rate = item.actualDays && item.actualDays > 0 ? item.cost / item.actualDays : 0;
    } else {
      const reference = periodEnd < today ? periodEnd : today;
      const elapsedAtEnd = Math.max(0, Math.floor((startOfLocalDay(reference).getTime() - item.start.getTime()) / 86400000));
      rate = elapsedAtEnd > item.days && elapsedAtEnd > 0 ? item.cost / elapsedAtEnd : expectedRate;
    }
  }
  const overlapStart = Math.max(activeStart.getTime(), startOfLocalDay(periodStart).getTime());
  const overlapEnd = Math.min(startOfLocalDay(activeEnd).getTime(), startOfLocalDay(periodEnd).getTime());
  const overlapDays = Math.max(0, Math.floor((overlapEnd - overlapStart) / 86400000) + 1);
  if (overlapDays <= 0) return 0;
  const periodDays = Math.max(1, Math.floor((startOfLocalDay(periodEnd).getTime() - startOfLocalDay(periodStart).getTime()) / 86400000) + 1);
  return (overlapDays / periodDays) * rate;
}

function renderLivingCostDetailSection(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const normalized = items.map(livingCostToViewItem);
  const allTags = [...new Set(normalized.flatMap((item) => item.tags))]
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right, "zh-CN"))
    .slice(0, 8);
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const statusHost = shell.createDiv({ cls: "lifeos-living-status-switch" });
  const segmentHost = shell.createDiv();
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let status = "active";
  let tag = "all";
  let filterVisible = normalized;

  const statusMatches = (item: typeof normalized[number]) => {
    if (status === "active") return !!item.isActive;
    if (status === "retired") return !!item.isRetired;
    if (status === "pending") return !item.isActive && !item.isRetired;
    return true;
  };
  const tagMatches = (item: typeof normalized[number]) => tag === "all" || item.tags.includes(tag);
  const renderStatusSegments = () => {
    ViewKit.renderSegmentedControl(statusHost, {
      value: status,
      ariaLabel: "生活成本生命周期筛选",
      options: [
        { key: "all", label: "全部", count: filterVisible.length },
        { key: "active", label: "在役", count: filterVisible.filter((item) => item.isActive).length },
        { key: "retired", label: "已退役", count: filterVisible.filter((item) => item.isRetired).length },
        { key: "pending", label: "未开始", count: filterVisible.filter((item) => !item.isActive && !item.isRetired).length }
      ],
      onChange: (next) => {
        status = next;
        renderStatusSegments();
        renderSegments();
        renderBody();
      }
    });
  };
  const renderSegments = () => {
    const statusVisible = filterVisible.filter(statusMatches);
    ViewKit.renderSegmentedControl(segmentHost, {
      value: tag,
      ariaLabel: "生活成本标签筛选",
      options: [
        { key: "all", label: "全部标签", count: statusVisible.length },
        ...allTags.map((tagName) => ({
          key: tagName,
          label: tagName,
          count: statusVisible.filter((item) => item.tags.includes(tagName)).length
        }))
      ],
      onChange: (next) => {
        tag = next;
        renderSegments();
        renderBody();
      }
    });
  };
  const renderBody = () => {
    body.empty();
    const visible = filterVisible.filter(statusMatches).filter(tagMatches);
    const active = visible.filter((item) => item.isActive).length;
    const retired = visible.filter((item) => item.isRetired).length;
    const totalTodayCost = visible.reduce((sum, item) => sum + Number(item.todayCost ?? 0), 0);
    LifeOSUICore.renderBoundedList(body, {
      title: "成本项目明细",
      items: visible,
      detail: `${active} 项在役 · ${retired} 项退役 · ${formatMoney(totalTodayCost)}/天`,
      listClass: "lifeos-cost-list",
      pageSize: 20,
      emptyTitle: "暂无生活成本",
      emptyDetail: "当前筛选条件下没有匹配的 LIFE 成本条目。",
      renderItem: (list, item) => renderLivingCostRow(context, list, item)
    });
  };

  renderStatusSegments();
  renderSegments();
  ViewKit.renderFilterBar(filterHost, normalized as never, (visible) => {
    filterVisible = visible as never;
    renderStatusSegments();
    renderSegments();
    renderBody();
  }, {}, {
    placeholder: "筛选成本、来源或标签",
    storageKey: "living-cost:details",
    dateRange: true,
    emitInitial: true,
    facetPolicy: { links: false, tags: { maxVisible: 6, excludePathLike: true } },
    sortFields: [
      { key: "todayCost", label: "按日均", numeric: true, absolute: true, direction: "desc" },
      { key: "cost", label: "按总价", numeric: true, absolute: true, direction: "desc" },
      { key: "occurredAt", label: "按开始", numeric: true, direction: "desc" },
      { key: "progress", label: "按进度", numeric: true, direction: "desc" }
    ]
  });
}

function renderLivingCostRow(context: { app: App }, container: HTMLElement, item: Record<string, unknown>): void {
  const row = container.createDiv({ cls: "lifeos-cost-row" });
  const sourcePath = String(item.sourcePath ?? "");
  if (sourcePath) {
    ViewKit.bindSourceOpen(context.app, row, {
      sourcePath,
      line: typeof item.line === "number" ? item.line : undefined
    });
  }
  const main = row.createDiv({ cls: "lifeos-cost-main" });
  main.createDiv({ cls: "lifeos-cost-title", text: String(item.name ?? "未命名生活成本") });
  const elapsed = Number(item.elapsed ?? 0);
  const baseDays = Number(item.progressBaseDays ?? item.days ?? 0);
  const remaining = Number(item.remaining ?? 0);
  main.createDiv({
    cls: "lifeos-cost-meta",
    text: `${elapsed}/${baseDays} 天 · 剩余 ${Math.max(0, Math.ceil(remaining))} 天`
  });
  const progressTrack = main.createDiv({ cls: "lifeos-cost-progress" });
  progressTrack.createDiv({
    cls: "lifeos-cost-progress-bar",
    attr: { style: `width:${Math.max(4, Math.min(100, Number(item.progress ?? 0) * 100)).toFixed(1)}%` }
  });
  const side = row.createDiv({ cls: "lifeos-cost-side" });
  side.createDiv({ cls: "lifeos-cost-daily", text: `${formatMoney(item.todayCost ?? item.actualDailyCost ?? item.dailyCost ?? 0)}/天` });
  if (sourcePath) {
    ViewKit.renderSourceRef(context.app, side, {
      sourcePath,
      line: typeof item.line === "number" ? item.line : undefined,
      occurredAt: typeof item.occurredAt === "number" ? item.occurredAt : undefined
    });
  }
}

function livingCostStatusClassName(label: string): string {
  if (label === "在役") return "is-active";
  if (label === "已退役") return "is-paused";
  return "is-muted";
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
  const list = container.createDiv({ cls: "lifeos-distribution-list" });
  for (const [label, count] of entries) {
    const percent = total > 0 ? (count / total) * 100 : 0;
    const row = list.createDiv({ cls: `lifeos-distribution-row ${className(label)}` });
    row.createDiv({ cls: "lifeos-distribution-label", text: label });
    row.createDiv({ cls: "lifeos-distribution-count", text: `${count} · ${percent.toFixed(0)}%` });
    const track = row.createDiv({ cls: "lifeos-distribution-track" });
    track.createDiv({
      cls: "lifeos-distribution-bar",
      attr: { style: `width:${Math.max(4, percent).toFixed(1)}%` }
    });
  }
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

function birthdayUrgency(days: number): string {
  if (days <= 3) return "critical";
  if (days <= 7) return "urgent";
  if (days <= 30) return "soon";
  if (days <= 90) return "normal";
  return "distant";
}

function renderFilterableTimelineSection(
  container: HTMLElement,
  context: { app: App },
  options: { title: string; emptyTitle: string; items: ActivityFilterAtom[]; storageKey: string; placeholder: string }
): void {
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let visible = options.items;

  const renderBody = () => {
    body.empty();
    LifeOSUICore.renderBoundedList(body, {
      title: options.title,
      items: visible,
      detail: "独立筛选状态",
      listClass: "lifeos-profile-timeline-list",
      pageSize: 50,
      emptyTitle: options.emptyTitle,
      emptyDetail: "当前事件筛选条件下没有匹配记录。",
      renderItem: (list, atom) => ViewKit.renderTimeline(context.app, list, [atom] as never)
    });
  };

  ViewKit.renderFilterBar(filterHost, options.items, (items) => {
    visible = items;
    renderBody();
  }, {}, {
    placeholder: options.placeholder,
    storageKey: options.storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "按日期", numeric: true, direction: "desc" },
      { key: "time", label: "按时间", numeric: true, direction: "desc" },
      { key: "emotion", label: "按情绪", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

function renderFilterableTransactionSection(
  container: HTMLElement,
  context: { app: App },
  options: { title: string; items: ActivityFilterAtom[]; storageKey: string; placeholder: string }
): void {
  const shell = container.createDiv({ cls: "lifeos-filtered-module" });
  const segmentHost = shell.createDiv();
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "lifeos-activity-body" });
  let segment = "all";
  let visible = options.items;

  const renderBody = () => {
    segmentHost.empty();
    const income = visible.filter((atom) => Number(atom.value.amount ?? 0) > 0);
    const expense = visible.filter((atom) => Number(atom.value.amount ?? 0) < 0);
    ViewKit.renderSegmentedControl(segmentHost, {
      value: segment,
      ariaLabel: `${options.title}方向筛选`,
      options: [
        { key: "all", label: "全部", count: visible.length },
        { key: "income", label: "收入", count: income.length },
        { key: "expense", label: "支出", count: expense.length }
      ],
      onChange: (next) => {
        segment = next;
        renderBody();
      }
    });

    body.empty();
    if (segment === "income") {
      renderTransactionModule(context, body, "收入交易", income);
      return;
    }
    if (segment === "expense") {
      renderTransactionModule(context, body, "支出交易", expense);
      return;
    }
    renderTransactionModule(context, body, options.title, visible);
  };

  ViewKit.renderFilterBar(filterHost, options.items, (items) => {
    visible = items;
    renderBody();
  }, {}, {
    placeholder: options.placeholder,
    storageKey: options.storageKey,
    dateRange: true,
    emitInitial: true,
    sortFields: [
      { key: "occurredAt", label: "按日期", numeric: true, direction: "desc" },
      { key: "amount", label: "按金额", numeric: true, absolute: true, direction: "desc" }
    ]
  });
}

function renderTimelineModule(
  context: { app: App },
  container: HTMLElement,
  title: string,
  atoms: ActivityAtom[]
): void {
  LifeOSUICore.renderBoundedList(container, {
    title,
    items: atoms,
    detail: "按最近活动排序",
    actionLabel: "导出 CSV",
    onAction: () => ViewKit.exportAtomsToCsv(atoms as AtomRecord[], exportFileName(title)),
    listClass: "lifeos-profile-timeline-list",
    pageSize: 50,
    emptyTitle: "暂无事件",
    emptyDetail: "当前对象还没有关联事件。",
    renderItem: (list, atom) => ViewKit.renderTimeline(context.app, list, [atom] as never)
  });
}

function renderTransactionModule(
  context: { app: App },
  container: HTMLElement,
  title: string,
  atoms: ActivityAtom[]
): void {
  const total = atoms.reduce((sum, atom) => sum + Number(atom.value.amount ?? 0), 0);
  LifeOSUICore.renderBoundedList(container, {
    title,
    items: atoms,
    detail: `合计 ${formatMoney(total)}`,
    actionLabel: "导出 CSV",
    onAction: () => ViewKit.exportAtomsToCsv(atoms as AtomRecord[], exportFileName(title)),
    listClass: "lifeos-profile-transaction-list",
    pageSize: 50,
    emptyTitle: "暂无交易",
    emptyDetail: "当前对象还没有关联交易。",
    renderItem: (list, atom) => ViewKit.renderTransactionList(context.app, list, [atom] as never)
  });
}

function formatShortDate(value: string | undefined): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${String(parsed.getMonth() + 1).padStart(2, "0")}/${String(parsed.getDate()).padStart(2, "0")}`;
}

function dateToTime(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function selectorFromParams(params: Record<string, string>, fallbackPath?: string): ObjectSelector {
  return {
    id: params.id,
    path: params.path ?? params.sourcePath ?? fallbackPath,
    name: params.name
  };
}

function currentFilePath(context: { app: { workspace?: { getActiveFile?: () => { path?: string } | null } } }): string | undefined {
  return context.app.workspace?.getActiveFile?.()?.path;
}

function renderDebugPanelIfRequested(container: HTMLElement, params: Record<string, string>, dataset: unknown, title: string): void {
  if (!isDebugEnabled(params.debug)) return;
  ViewKit.renderDebugPanel(container, {
    title,
    dataset: dataset as never,
    interaction: params
  });
}

function isDebugEnabled(value: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test(String(value ?? "").trim());
}

const objectSummaryFilterItem = objectToViewItem;

function objectSummarySortFields(): FilterSortOption[] {
  return [
    { key: "lastActivityAt", label: "按最近活动", numeric: true, direction: "desc" },
    { key: "atomCount", label: "按关联原子", numeric: true, direction: "desc" },
    { key: "eventCount", label: "按事件", numeric: true, direction: "desc" },
    { key: "transactionCount", label: "按交易", numeric: true, direction: "desc" },
    { key: "totalAmount", label: "按收支", numeric: true, absolute: true, direction: "desc" }
  ];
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

function projectRosterSubtitle(item: Record<string, unknown>): string {
  const status = String(item.status ?? "").trim();
  const progress = formatProjectProgress(item.progress);
  return compactSubtitle([status || "未设置状态", progress]);
}

function personRosterSubtitle(item: Record<string, unknown>): string {
  const birthday = formatBirthday(item.birthday);
  if (birthday !== "未设置") return `生日 ${birthday}`;
  const interactionCount = Number(item.atomCount ?? 0);
  return interactionCount > 0 ? `${interactionCount} 次互动` : String(item.objectType ?? "person");
}

function taskRosterSubtitle(item: Record<string, unknown>): string {
  const status = String(item.status ?? "").trim();
  const dueDate = String(item.dueDate ?? item.deadline ?? "").trim();
  return compactSubtitle([status || "未设置状态", dueDate ? `截止 ${dueDate}` : ""]);
}

function compactSubtitle(values: string[]): string {
  return values.map((value) => value.trim()).filter(Boolean).join(" · ");
}

function formatBirthday(value: unknown): string {
  if (!value || typeof value !== "object") return "未设置";
  const info = value as Record<string, unknown>;
  if (info.error) return String(info.error);
  if (info.days === undefined) return "未设置";
  const suffix = info.isLunar ? " 农历" : "";
  return `${info.days} 天 (${String(info.targetDate ?? "")}${suffix})`;
}

function sum(items: Array<Record<string, unknown>>, key: string): number {
  return items.reduce((total, item) => total + Number(item[key] ?? 0), 0);
}

function averageNonZero(items: Array<Record<string, unknown>>, key: string): number {
  const values = items.map((item) => Number(item[key] ?? 0)).filter((value) => value !== 0);
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}

function groupActivityByDay(items: ActivityFilterAtom[]): ActivityDayBucket[] {
  const buckets = new Map<string, ActivityFilterAtom[]>();
  for (const item of items) {
    const day = dayKey(item.occurredAt);
    if (!day) continue;
    buckets.set(day, [...(buckets.get(day) ?? []), item]);
  }
  return [...buckets.entries()]
    .map(([day, rows]) => ({
      day,
      count: rows.length,
      totalTime: sum(rows, "time"),
      net: sum(rows, "amount"),
      averageEmotion: averageNonZero(rows, "emotion"),
      items: rows
    }))
    .sort((left, right) => right.day.localeCompare(left.day));
}

function dayKey(value: unknown): string | null {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const date = new Date(number);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function exportFileName(title: string): string {
  return `lifeos-${title}-${new Date().toISOString().slice(0, 10)}.csv`;
}
