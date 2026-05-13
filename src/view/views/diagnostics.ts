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

export function registerDiagnosticsViews(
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
}


