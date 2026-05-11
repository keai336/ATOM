import type { DiagnosticsSnapshot } from "../types";
import type { ObjectSelector } from "../consumer/consumers";
import { ViewKit } from "./view-kit";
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
      wallets: wallets.items.length,
      persons: persons.items.length,
      projects: projects.items.length,
      tasks: tasks.items.length
    });
    container.createDiv({
      cls: "lifeos-panel",
      text: "Legacy DataviewJS comparison is manual in this alpha; indexed consumer counts are shown here without invoking 11 scripts."
    });
  });

  registry.register("wallet-collection", async (container, context) => {
    const dataset = await context.consumers.wallet.collection();
    ViewKit.renderFilterBar(container, dataset.items as never, (items) => {
      const filtered = { ...dataset, items };
      table.empty();
      ViewKit.renderDataTable(table, filtered, ["name", "totalAmount", "atomCount", "sourcePath"]);
    });
    const table = container.createDiv();
    ViewKit.renderDataTable(table, dataset, ["name", "totalAmount", "atomCount", "sourcePath"]);
  });

  registry.register("wallet-profile", async (container, context, params) => {
    const dataset = await context.consumers.wallet.profile(selectorFromParams(params));
    const profile = dataset.items[0] as { atoms?: unknown[]; transactions?: unknown[]; projection?: { payload?: Record<string, unknown> } };
    const transactions = Array.isArray(profile.transactions) ? profile.transactions : Array.isArray(profile.atoms) ? profile.atoms : [];
    ViewKit.renderMetricCards(container, {
      transactions: transactions.length,
      source: dataset.source
    });
    ViewKit.renderTransactionList(context.app, container, transactions as never);
  });

  registry.register("project-compass", async (container, context) => {
    const dataset = await context.consumers.project.collection();
    ViewKit.renderDataTable(container, dataset, ["name", "totalAmount", "atomCount", "sourcePath"]);
  });

  registry.register("person-compass", async (container, context) => {
    const dataset = await context.consumers.person.collection();
    ViewKit.renderDataTable(container, dataset, ["name", "atomCount", "lastActivityAt", "sourcePath"]);
  });

  registry.register("task-compass", async (container, context) => {
    const dataset = await context.consumers.task.compass();
    ViewKit.renderDataTable(container, dataset, ["name", "atomCount", "lastActivityAt", "sourcePath"]);
  });

  registry.register("person-profile", async (container, context, params) => {
    const dataset = await context.consumers.person.timeline(selectorFromParams(params));
    ViewKit.renderTimeline(context.app, container, dataset.items as never);
  });

  registry.register("project-profile", async (container, context, params) => {
    const dataset = await context.consumers.project.profile(selectorFromParams(params));
    const profile = dataset.items[0] as { timeline?: unknown[]; events?: unknown[]; transactions?: unknown[] };
    ViewKit.renderMetricCards(container, {
      events: profile.events?.length ?? 0,
      transactions: profile.transactions?.length ?? 0,
      source: dataset.source
    });
    ViewKit.renderTimeline(context.app, container, (profile.timeline ?? []) as never);
  });

  registry.register("living-cost", async (container, context) => {
    const dataset = await context.consumers.livingCost.summary();
    ViewKit.renderDataTable(container, dataset, ["count", "totalDays"]);
  });

  registry.register("finance-analysis", async (container, context) => {
    const dataset = await context.consumers.finance.dailySummary();
    ViewKit.renderDataTable(container, dataset, ["day", "amount"]);
    const category = await context.consumers.finance.categoryBreakdown();
    ViewKit.renderDataTable(container, category, ["category", "amount"]);
  });
}

function selectorFromParams(params: Record<string, string>): ObjectSelector {
  return {
    id: params.id,
    path: params.path ?? params.sourcePath,
    name: params.name
  };
}
