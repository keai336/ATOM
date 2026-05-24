import type { App } from "obsidian";
import type { ViewRegistry } from "../../../../../view/view-registry";
import * as Shared from "../../../../../view/views/shared";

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

const WALLET_PROFILE_BILL_PAGE_SIZE = 5;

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

export function registerWalletProfileView(
  registry: ViewRegistry
): void {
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
        ViewKit.renderEmptyState(container, "未匹配到钱包对象", "请在钱包对象页使用该视图，或在 atom-view 中显式提供 path/name。");
        return;
      }
      const summary = profile.summary ?? profile.projection?.payload ?? {};
      ViewKit.renderMetricCards(container, {
        当前余额: formatMoney(summary.currentBalance ?? summary.balance ?? profile.kpis?.net ?? 0),
        现金: formatMoney(summary.positiveBalance ?? 0),
        贷款: formatMoney(summary.debt ?? -Number(summary.liabilities ?? 0)),
        信用额度: formatMoney(summary.creditLimit ?? 0),
        可用额度: formatMoney(summary.availableCredit ?? 0),
        未来流入: formatMoney(summary.futureInflow ?? 0),
        未来流出: formatMoney(summary.futureOutflow ?? 0),
        交易数: transactions.length
      });
      renderWalletProfileSections(container, context, profile as WalletProfileModel);
      renderDebugPanelIfRequested(container, params, dataset, "WalletProfile Debug");
    });
}

function renderWalletProfileSections(container: HTMLElement, context: { app: App }, profile: WalletProfileModel): void {
  renderUpcomingBillsModule(container, context, profile.upcomingBills ?? []);
  renderWalletTransactionSection(container, context, profile);
  const relatedEvents = profile.relatedEvents ?? [];
  if (relatedEvents.length) renderTimelineModule(context, container, "关联事件", relatedEvents);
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
  body.addClass("atom-uicore-bounded-list");
  ViewKit.renderProgressiveList(body, {
    items: sortWalletBillsByDate(bills),
    pageSize: WALLET_PROFILE_BILL_PAGE_SIZE,
    label: "账单",
    autoLoad: true,
    listClass: "atom-bill-list",
    renderItem: (list, bill) => renderWalletBillRow(list, context, bill)
  });
}

function renderBillTitle(container: HTMLElement, context: { app: App }, bill: WalletBill): void {
  const title = container.createDiv({ cls: "atom-bill-title" });
  ViewKit.renderDisplayParts(context.app, title, bill.displayParts ?? [], String(bill.displayText ?? bill.description ?? "未命名账单"));
}

function renderWalletBillRow(container: HTMLElement, context: { app: App }, bill: WalletBill): void {
  const amount = Number(bill.value ?? 0);
  const row = container.createDiv({ cls: "atom-bill-row" });
  if (bill.sourcePath) {
    ViewKit.bindSourceOpen(context.app, row, {
      sourcePath: bill.sourcePath,
      line: bill.line
    });
  }
  row.createDiv({ cls: "atom-bill-date", text: formatShortDate(bill.date) });
  const main = row.createDiv({ cls: "atom-bill-main" });
  renderBillTitle(main, context, bill);
  main.createDiv({ cls: "atom-bill-meta", text: [bill.type, bill.date].filter(Boolean).join(" · ") });
  row.createDiv({
    cls: `atom-bill-amount ${amount >= 0 ? "is-income" : "is-expense"}`,
    text: formatMoney(amount)
  });
  if (bill.sourcePath) {
    const source = row.createDiv({ cls: "atom-bill-source" });
    ViewKit.renderSourceRef(context.app, source, {
      sourcePath: bill.sourcePath,
      line: bill.line,
      occurredAt: dateToTime(bill.date)
    });
  }
}

function sortWalletBillsByDate(bills: WalletBill[]): WalletBill[] {
  return [...bills].sort((left, right) => billDateTime(left) - billDateTime(right) || String(left.wallet ?? "").localeCompare(String(right.wallet ?? ""), "zh-CN"));
}

function billDateTime(bill: WalletBill): number {
  const parsed = Date.parse(String(bill.date ?? ""));
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
}

function renderWalletTransactionSection(container: HTMLElement, context: { app: App }, profile: WalletProfileModel): void {
  const transactions = atomsToViewItems(profile.transactions ?? [], {
    hideSelfLinks: [profile.object?.sourcePath, profile.object?.name]
  });
  const host = container.createDiv({ cls: "atom-wallet-transactions" });
  host.createDiv({ cls: "atom-section-title", text: "交易明细" });
  const identity = profile.object?.sourcePath ?? profile.object?.name ?? "unknown";
  renderFilterableTransactionSection(host, context, {
    title: "全部交易",
    items: transactions,
    storageKey: `wallet-profile:${identity}:transactions`,
    placeholder: "筛选钱包交易"
  });
}

