import type { DiagnosticsSnapshot } from "../types";
import { ViewKit } from "./view-kit";
import type { ViewRegistry } from "./view-registry";

export function registerDefaultViews(
  registry: ViewRegistry,
  diagnostics: () => Promise<DiagnosticsSnapshot>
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
      queue: snapshot.queuePending
    });
    const panel = container.createDiv({ cls: "lifeos-panel" });
    panel.createEl("div", { text: `parser ${snapshot.parserVersion}` });
    panel.createEl("div", { text: snapshot.contractFingerprint });
    panel.createEl("div", { text: `last index ${snapshot.lastIndexDuration}ms` });
    for (const warning of snapshot.warnings) panel.createEl("div", { text: warning });
    for (const error of snapshot.errors) panel.createEl("div", { text: error });
  });

  registry.register("wallet-collection", async (container, context) => {
    const dataset = await context.consumers.wallet.collection();
    ViewKit.renderFilterBar(container, (value) => {
      const filtered = {
        ...dataset,
        items: dataset.items.filter((item) => JSON.stringify(item).toLowerCase().includes(value.toLowerCase()))
      };
      table.empty();
      ViewKit.renderDataTable(table, filtered, ["name", "totalAmount", "atomCount", "sourcePath"]);
    });
    const table = container.createDiv();
    ViewKit.renderDataTable(table, dataset, ["name", "totalAmount", "atomCount", "sourcePath"]);
  });

  registry.register("wallet-profile", async (container, context, params) => {
    const walletId = params.id ?? "";
    const dataset = await context.consumers.wallet.profile(walletId);
    const profile = dataset.items[0] as { atoms?: unknown[]; projection?: { payload?: Record<string, unknown> } };
    ViewKit.renderMetricCards(container, {
      atoms: profile.atoms?.length ?? 0,
      source: dataset.source
    });
    const atoms = Array.isArray(profile.atoms) ? profile.atoms : [];
    ViewKit.renderTransactionList(context.app, container, atoms as never);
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
}
