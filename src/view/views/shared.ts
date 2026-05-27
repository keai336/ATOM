import type { App } from "obsidian";
import type { AtomRecord, DiagnosticsSnapshot, LifeOSDataset, ObjectRecord } from "../../types";
import type { ObjectSelector } from "../../consumer/consumers";
import { formatMoney, formatSignedNumber, formatTimestamp, ViewKit } from "../view-kit";
import type { FilterSortOption, RankListRow } from "../view-kit";
import { LifeOSUICore } from "../uicore";
import {
  atomsToViewItems,
  financeCategoryToViewItem,
  financeDailyToViewItem,
  livingCostToViewItem,
  objectToViewItem,
  type ActivityViewItem
} from "../view-items";

export { formatMoney, formatSignedNumber, formatTimestamp, ViewKit } from "../view-kit";
export type { FilterSortOption, RankListRow } from "../view-kit";
export { LifeOSUICore } from "../uicore";
export {
  atomsToViewItems,
  financeCategoryToViewItem,
  financeDailyToViewItem,
  livingCostToViewItem,
  objectToViewItem
} from "../view-items";
export type { ActivityViewItem } from "../view-items";
export type { AtomRecord, DiagnosticsSnapshot, LifeOSDataset, ObjectRecord } from "../../types";

export type ActivityAtom = ActivityViewItem;

export type ActivityFilterAtom = ActivityViewItem;

export interface WalletProfileModel {
  object?: Pick<ObjectRecord, "name" | "sourcePath">;
  upcomingBills?: WalletBill[];
  transactions?: ActivityFilterAtom[];
  relatedEvents?: ActivityFilterAtom[];
}

export interface WalletBill {
  date?: string;
  value?: number;
  wallet?: string;
  walletPath?: string;
  displayParts?: AtomRecord["displayParts"];
  displayText?: string;
  description?: string;
  sourcePath?: string;
  line?: number;
  type?: string;
}

export interface ProfileActivityModel {
  object?: Pick<ObjectRecord, "name" | "sourcePath" | "objectType" | "supertag">;
  config?: Record<string, unknown>;
  timeline?: ActivityAtom[];
  events?: ActivityAtom[];
  transactions?: ActivityAtom[];
}

export function renderObjectIdentityModule(container: HTMLElement, context: { app: App }, profile: ProfileActivityModel, title: string): void {
  const object = profile.object;
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: profile.timeline?.length ?? 0,
    detail: object ? `${objectTypeLabel(object.objectType)} · ${object.supertag || "未标记"}` : "按选择器匹配"
  });
  const head = body.createDiv({ cls: "atom-object-profile-head" });
  const main = head.createDiv({ cls: "atom-object-profile-main" });
  main.createDiv({ cls: "atom-object-profile-title", text: object?.name ?? "未命名对象" });
  main.createDiv({ cls: "atom-object-profile-meta", text: object?.sourcePath ?? "无对象源文件" });
  if (object?.sourcePath) {
    const source = head.createDiv({ cls: "atom-object-profile-source" });
    ViewKit.renderSourceRef(context.app, source, {
      sourcePath: object.sourcePath,
      occurredAt: profile.timeline?.[0]?.occurredAt
    });
  }
}

export function renderConfigModule(container: HTMLElement, profile: ProfileActivityModel, title: string): void {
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
  const grid = body.createDiv({ cls: "atom-property-grid" });
  for (const [key, value] of entries) {
    const row = grid.createDiv({ cls: "atom-property-row" });
    row.createDiv({ cls: "atom-property-key", text: key });
    row.createDiv({ cls: "atom-property-value", text: value });
  }
}

export function renderProfileExplanationModule(
  container: HTMLElement,
  context: { app: App },
  dataset: Pick<LifeOSDataset, "debugTrace" | "source">,
  title = "解释 / 排查"
): void {
  const trace = dataset.debugTrace;
  if (!trace) return;
  const objectLabel = trace.object
    ? `${objectTypeLabel(trace.object.objectType)} · ${trace.object.name}`
    : "按选择器匹配";
  const details = container.createEl("details", {
    cls: "atom-profile-explanation",
    attr: { "data-profile-explanation": "collapsed" }
  });
  const toggle = details.createEl("summary", { cls: "atom-profile-explanation-toggle" });
  toggle.createEl("span", { cls: "atom-profile-explanation-toggle-title", text: title });
  toggle.createEl("span", {
    cls: "atom-profile-explanation-toggle-meta",
    text: `${trace.records.length} 条 · ${objectLabel} · ${profileSourceLabel(trace.source ?? dataset.source)}`
  });
  const body = details.createDiv({ cls: "atom-profile-explanation-body" });
  const summary = body.createDiv({ cls: "atom-profile-explanation-summary" });
  for (const step of trace.steps.filter(isProfileExplanationStep).slice(0, 6)) {
    renderProfileExplanationStep(summary, step);
  }
  const records = trace.records.filter((record) => record.included).slice(0, 5);
  if (!records.length) return;
  const sample = body.createEl("details", { cls: "atom-profile-explanation-records" });
  sample.createEl("summary", { text: `纳入样本 ${records.length}/${trace.records.length}` });
  const list = sample.createDiv({ cls: "atom-profile-explanation-record-list" });
  for (const record of records) renderProfileExplanationRecord(list, context, record);
}

function renderProfileExplanationStep(container: HTMLElement, step: NonNullable<LifeOSDataset["debugTrace"]>["steps"][number]): void {
  const item = container.createDiv({ cls: `atom-profile-explanation-step is-${step.stage}` });
  item.createDiv({ cls: "atom-profile-explanation-stage", text: profileStageLabel(step.stage) });
  item.createDiv({ cls: "atom-profile-explanation-label", text: step.label });
  if (step.detail) item.createDiv({ cls: "atom-profile-explanation-detail", text: step.detail });
  if (typeof step.count === "number") item.createDiv({ cls: "atom-profile-explanation-count", text: String(step.count) });
}

function renderProfileExplanationRecord(
  container: HTMLElement,
  context: { app: App },
  record: NonNullable<LifeOSDataset["debugTrace"]>["records"][number]
): void {
  const item = container.createDiv({ cls: "atom-profile-explanation-record" });
  const head = item.createDiv({ cls: "atom-profile-explanation-record-head" });
  head.createEl("span", { cls: "atom-profile-explanation-record-status", text: "纳入" });
  head.createEl("span", { cls: "atom-profile-explanation-record-title", text: record.displayText || record.atomId });
  if (record.sourcePath) {
    const source = head.createEl("span", { cls: "atom-profile-explanation-record-source" });
    ViewKit.renderSourceRef(context.app, source, {
      sourcePath: record.sourcePath,
      line: record.line
    });
  }
  const reasons = item.createDiv({ cls: "atom-profile-explanation-reasons" });
  for (const reason of record.reasons.filter(isRecordExplanationReason).slice(0, 4)) {
    const row = reasons.createDiv({ cls: `atom-profile-explanation-reason is-${reason.stage}` });
    row.createEl("span", { cls: "atom-profile-explanation-reason-stage", text: profileStageLabel(reason.stage) });
    row.createEl("span", { cls: "atom-profile-explanation-reason-text", text: reason.detail ? `${reason.label} · ${reason.detail}` : reason.label });
  }
}

export function renderProfileActivitySections(
  container: HTMLElement,
  context: { app: App },
  profile: ProfileActivityModel,
  options: { kind: string; title: string; emptyTitle: string; filterPlaceholder: string }
): void {
  const activity = atomsToViewItems(profile.timeline ?? [], {
    hideSelfLinks: [profile.object?.sourcePath, profile.object?.name],
    objectType: profile.object?.objectType,
    supertag: profile.object?.supertag
  });
  const host = container.createDiv({ cls: "atom-profile-activity" });
  host.createDiv({ cls: "atom-section-title", text: options.title });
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

export function activityFilterAtoms(items: Array<ActivityAtom & Record<string, unknown>>): ActivityFilterAtom[] {
  return atomsToViewItems(items);
}

export function pathBaseName(path: string): string {
  return String(path).replace(/\\/g, "/").split("/").pop()?.replace(/\.md$/i, "") ?? path;
}

export function startOfLocalDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function configEntries(config: Record<string, unknown> | undefined): Array<[string, string]> {
  const hidden = new Set(["props"]);
  return Object.entries(config ?? {})
    .filter(([key, value]) => !hidden.has(key) && value !== null && value !== undefined && value !== "")
    .map(([key, value]): [string, string] => [key, formatConfigValue(value)])
    .filter(([, value]) => value !== "");
}

export function formatConfigValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatConfigValue).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "object" && value !== null) return JSON.stringify(value);
  return String(value ?? "");
}

export function objectTypeLabel(type: unknown): string {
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

function profileSourceLabel(source: string): string {
  return source === "projection" ? "projection + profile trace" : "live query + profile trace";
}

function profileStageLabel(stage: string): string {
  switch (stage) {
    case "selector":
      return "对象解析";
    case "target-candidates":
      return "链接候选";
    case "projection":
      return "数据来源";
    case "link-scope":
      return "纳入范围";
    case "facets":
      return "标签/链接";
    case "protocol":
      return "协议归属";
    case "extensions":
      return "扩展";
    case "config":
      return "对象属性";
    case "atom":
      return "记录";
    default:
      return stage;
  }
}

function isProfileExplanationStep(step: NonNullable<LifeOSDataset["debugTrace"]>["steps"][number]): boolean {
  return ["selector", "projection", "link-scope", "protocol", "facets", "config"].includes(step.stage);
}

function isRecordExplanationReason(step: NonNullable<LifeOSDataset["debugTrace"]>["steps"][number]): boolean {
  return ["link-scope", "protocol", "atom", "facets"].includes(step.stage) && (Boolean(step.detail) || Number(step.count ?? 0) > 0);
}

export function renderFilterableAggregate(
  container: HTMLElement,
  items: ActivityFilterAtom[],
  storageKey: string,
  placeholder: string,
  render: (body: HTMLElement, visible: ActivityFilterAtom[]) => void
): void {
  const filterHost = container.createDiv();
  const body = container.createDiv({ cls: "atom-aggregate-body" });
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

export interface ActivityDayBucket {
  day: string;
  count: number;
  totalTime: number;
  net: number;
  averageEmotion: number;
  items: ActivityFilterAtom[];
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function parseDayKey(day: string): Date | null {
  const parsed = new Date(`${day}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface ChartRow {
  label: string;
  value: number;
  meta?: string;
  target?: string;
  line?: number;
  occurredAt?: number;
}

export function renderBarChartModule(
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

export function renderProjectRankLists(container: HTMLElement, context: { app: App }, items: Array<Record<string, unknown>>): void {
  const grid = container.createDiv({ cls: "atom-rank-grid" });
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

export function renderRankModule(container: HTMLElement, context: { app: App }, title: string, rows: RankListRow[]): void {
  const body = ViewKit.renderModuleShell(container, {
    title,
    count: rows.length,
    detail: "按当前索引聚合"
  });
  ViewKit.renderRankList(body, { app: context.app, rows });
}

export function rankRows(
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

export function renderFilterableTimelineSection(
  container: HTMLElement,
  context: { app: App },
  options: { title: string; emptyTitle: string; items: ActivityFilterAtom[]; storageKey: string; placeholder: string }
): void {
  const shell = container.createDiv({ cls: "atom-filtered-module" });
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "atom-activity-body" });
  const sourceItems = sortActivityByRecent(options.items);
  let visible = sourceItems;

  const renderBody = () => {
    body.empty();
    LifeOSUICore.renderTimeline(body, {
      app: context.app,
      title: options.title,
      items: visible,
      detail: "独立筛选状态",
      listClass: "atom-profile-timeline-list",
      pageSize: 50,
      emptyTitle: options.emptyTitle,
      emptyDetail: "当前事件筛选条件下没有匹配记录。",
      item: timelineItem
    });
  };

  ViewKit.renderFilterBar(filterHost, sourceItems, (items, state) => {
    visible = state.sort ? items : sortActivityByRecent(items);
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

export function renderFilterableTransactionSection(
  container: HTMLElement,
  context: { app: App },
  options: { title: string; items: ActivityFilterAtom[]; storageKey: string; placeholder: string }
): void {
  const shell = container.createDiv({ cls: "atom-filtered-module" });
  const segmentHost = shell.createDiv();
  const filterHost = shell.createDiv();
  const body = shell.createDiv({ cls: "atom-activity-body" });
  let segment = "all";
  const sourceItems = sortActivityByRecent(options.items);
  let visible = sourceItems;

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

  ViewKit.renderFilterBar(filterHost, sourceItems, (items, state) => {
    visible = state.sort ? items : sortActivityByRecent(items);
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

export function renderTimelineModule(
  context: { app: App },
  container: HTMLElement,
  title: string,
  atoms: ActivityAtom[]
): void {
  const ordered = sortActivityByRecent(atoms);
  LifeOSUICore.renderTimeline(container, {
    app: context.app,
    title,
    items: ordered,
    detail: "按最近活动排序",
    actionLabel: "导出 CSV",
    onAction: () => ViewKit.exportAtomsToCsv(ordered as AtomRecord[], exportFileName(title)),
    listClass: "atom-profile-timeline-list",
    pageSize: 50,
    emptyTitle: "暂无事件",
    emptyDetail: "当前对象还没有关联事件。",
    item: timelineItem
  });
}

function timelineItem(atom: ActivityAtom): {
  title: string;
  displayParts: AtomRecord["displayParts"];
  occurredAt?: number;
  amount: number;
  time: number;
  emotion: number;
  sourcePath: string;
  line?: number;
} {
  return {
    title: atom.displayText || atom.cleanText || atom.text,
    displayParts: atom.displayParts,
    occurredAt: atom.occurredAt,
    amount: Number(atom.value?.amount ?? atom.amount ?? 0),
    time: Number(atom.value?.time ?? atom.time ?? 0),
    emotion: Number(atom.value?.emotion ?? atom.emotion ?? 0),
    sourcePath: atom.sourcePath,
    line: atom.line
  };
}

export function renderTransactionModule(
  context: { app: App },
  container: HTMLElement,
  title: string,
  atoms: ActivityAtom[]
): void {
  const ordered = sortActivityByRecent(atoms);
  const total = ordered.reduce((sum, atom) => sum + Number(atom.value.amount ?? 0), 0);
  LifeOSUICore.renderRecordList(container, {
    title,
    items: ordered,
    detail: `合计 ${formatMoney(total)}`,
    actionLabel: "导出 CSV",
    onAction: () => ViewKit.exportAtomsToCsv(ordered as AtomRecord[], exportFileName(title)),
    listClass: "atom-profile-transaction-list",
    pageSize: 50,
    emptyTitle: "暂无交易",
    emptyDetail: "当前对象还没有关联交易。",
    app: context.app,
    displayParts: (item) => item.displayParts,
    displayText: (item) => item.displayText || item.cleanText || item.text,
    date: (item) => formatTimestamp(item.occurredAt),
    tags: billDisplayTags,
    amount: (item) => Number(item.value?.amount ?? item.amount ?? 0),
    amountLabel: (value) => formatMoney(value),
    source: (item) => ({
      sourcePath: item.sourcePath,
      line: item.line,
      occurredAt: item.occurredAt
    })
  });
}

function billDisplayTags(atom: AtomRecord): string[] {
  const tags = Array.isArray((atom as AtomRecord & { tags?: string[] }).tags)
    ? (atom as AtomRecord & { tags?: string[] }).tags ?? []
    : [];
  const amount = Number(atom.value?.amount ?? (atom as AtomRecord & { amount?: unknown }).amount ?? 0);
  const direction = amount > 0 ? "收入" : amount < 0 ? "支出" : "";
  const wallet = String((atom as AtomRecord & { wallet?: unknown }).wallet ?? "").trim();
  const walletPath = String((atom as AtomRecord & { walletPath?: unknown }).walletPath ?? "").trim();
  const walletTag = wallet && walletPath ? `[[${walletPath}|${wallet}]]` : wallet;
  return [...new Set([direction, ...tags, walletTag]
    .map((tag) => String(tag).replace(/^#/, "").trim())
    .filter((tag) => tag && tag !== "转账"))];
}

function sortActivityByRecent<T extends { occurredAt?: number; date?: unknown; sourcePath?: string; line?: number }>(items: T[]): T[] {
  return [...items].sort((left, right) => activityTime(right) - activityTime(left) || Number(right.line ?? 0) - Number(left.line ?? 0));
}

function activityTime(item: { occurredAt?: number; date?: unknown; sourcePath?: string }): number {
  const occurredAt = Number(item.occurredAt ?? 0);
  if (Number.isFinite(occurredAt) && occurredAt > 0) return occurredAt;
  if (item.date instanceof Date) return item.date.getTime();
  if (typeof item.date === "number" && Number.isFinite(item.date)) return item.date;
  if (typeof item.date === "string") {
    const parsed = Date.parse(item.date);
    if (Number.isFinite(parsed)) return parsed;
  }
  const pathDate = String(item.sourcePath ?? "").match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const parsedPath = pathDate ? Date.parse(pathDate) : NaN;
  return Number.isFinite(parsedPath) ? parsedPath : 0;
}

export function renderDistributionRows(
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

export function formatShortDate(value: string | undefined): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${String(parsed.getMonth() + 1).padStart(2, "0")}/${String(parsed.getDate()).padStart(2, "0")}`;
}

export function dateToTime(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function selectorFromParams(params: Record<string, string>, fallbackPath?: string): ObjectSelector {
  return {
    id: params.id,
    path: params.path ?? params.sourcePath ?? fallbackPath,
    name: params.name
  };
}

export function currentFilePath(context: { app: { workspace?: { getActiveFile?: () => { path?: string } | null } } }): string | undefined {
  return context.app.workspace?.getActiveFile?.()?.path;
}

export function renderDebugPanelIfRequested(container: HTMLElement, params: Record<string, string>, dataset: unknown, title: string): void {
  if (!isDebugEnabled(params.debug)) return;
  ViewKit.renderDebugPanel(container, {
    title,
    dataset: dataset as never,
    interaction: params
  });
}

export function renderProfileExplanationIfDebugRequested(
  container: HTMLElement,
  context: { app: App },
  params: Record<string, string>,
  dataset: Pick<LifeOSDataset, "debugTrace" | "source">,
  title?: string
): void {
  if (!isDebugEnabled(params.debug)) return;
  renderProfileExplanationModule(container, context, dataset, title);
}

export function isDebugEnabled(value: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test(String(value ?? "").trim());
}

export const objectSummaryFilterItem = objectToViewItem;

export function objectSummarySortFields(): FilterSortOption[] {
  return [
    { key: "lastActivityAt", label: "按最近活动", numeric: true, direction: "desc" },
    { key: "atomCount", label: "按关联原子", numeric: true, direction: "desc" },
    { key: "eventCount", label: "按事件", numeric: true, direction: "desc" },
    { key: "transactionCount", label: "按交易", numeric: true, direction: "desc" },
    { key: "totalAmount", label: "按收支", numeric: true, absolute: true, direction: "desc" }
  ];
}

export function compactSubtitle(values: string[]): string {
  return values.map((value) => value.trim()).filter(Boolean).join(" · ");
}

export function formatBirthday(value: unknown): string {
  if (!value || typeof value !== "object") return "未设置";
  const info = value as Record<string, unknown>;
  if (info.error) return String(info.error);
  if (info.days === undefined) return "未设置";
  const suffix = info.isLunar ? " 农历" : "";
  return `${info.days} 天 (${String(info.targetDate ?? "")}${suffix})`;
}

export function sum(items: Array<Record<string, unknown>>, key: string): number {
  return items.reduce((total, item) => total + Number(item[key] ?? 0), 0);
}

export function averageNonZero(items: Array<Record<string, unknown>>, key: string): number {
  const values = items.map((item) => Number(item[key] ?? 0)).filter((value) => value !== 0);
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}

export function groupActivityByDay(items: ActivityFilterAtom[]): ActivityDayBucket[] {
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

export function dayKey(value: unknown): string | null {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const date = new Date(number);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function exportFileName(title: string): string {
  return `atom-${title}-${new Date().toISOString().slice(0, 10)}.csv`;
}
