import type { App } from "obsidian";
import { renderAppGraphExplorer, renderAppGraphOverview } from "../../apps/app-graph-renderer";
import type { ApplicationContractRegistry, ContractExplorerInventory, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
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
  actions: {
    rebuild?: () => Promise<void>;
    clear?: () => Promise<void>;
    contracts?: () => ApplicationContractRegistry;
    inventory?: () => ContractExplorerInventory;
  } = {}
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
      if (snapshot.telemetry) {
        panel.createEl("div", { text: `telemetry ${JSON.stringify(snapshot.telemetry)}` });
      }
      if (snapshot.debugTrace?.length) {
        renderRuntimeTrace(container, snapshot);
      }
      if (snapshot.applicationContracts) {
        panel.createEl("div", { text: `application contracts ${snapshot.applicationContracts.contractCount}; templates ${snapshot.applicationContracts.templateCount}; views ${snapshot.applicationContracts.viewCount}; warnings ${snapshot.applicationContracts.warningCount}` });
      }
      if (snapshot.applicationPackages) {
        panel.createEl("div", { text: `application packages ${snapshot.applicationPackages.appCount}; atom defs ${snapshot.applicationPackages.atomDefinitionCount}; object defs ${snapshot.applicationPackages.objectDefinitionCount}; query plans ${snapshot.applicationPackages.queryPlanCount}; warnings ${snapshot.applicationPackages.warningCount}` });
      }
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

  registry.register("contract-explorer", async (container, context) => {
      const contracts = actions.contracts?.();
      if (!contracts) {
        ViewKit.renderEmptyState(container, "Contract Explorer unavailable", "Runtime did not provide an application contract registry.");
        return;
      }
      renderContractExplorer(container, contracts, actions.inventory?.(), context.focusAppId);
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

function renderRuntimeTrace(container: HTMLElement, snapshot: DiagnosticsSnapshot): void {
  const trace = snapshot.debugTrace ?? [];
  const body = ViewKit.renderModuleShell(container, {
    title: "Runtime trace",
    count: trace.length,
    detail: "recent index, projection, cache, and vault events"
  });
  const table = body.createEl("table", { cls: "lifeos-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["Time", "Scope", "Event", "Path", "Duration", "Details"]) head.createEl("th", { text: label });
  const rows = table.createEl("tbody");
  for (const item of trace.slice(-40).reverse()) {
    const row = rows.createEl("tr");
    row.createEl("td", { text: formatTimestamp(item.time) });
    row.createEl("td", { text: item.scope });
    row.createEl("td", { text: item.event });
    row.createEl("td", { text: item.path ?? "-" });
    row.createEl("td", { text: item.durationMs === undefined ? "-" : `${item.durationMs}ms` });
    row.createEl("td", { text: item.details ? JSON.stringify(item.details) : "-" });
  }
}

function renderContractExplorer(container: HTMLElement, registry: ApplicationContractRegistry, inventory?: ContractExplorerInventory, focusAppId?: string): void {
  container.addClass("lifeos-contract-explorer");
  const diagnostics = registry.diagnostics();
  ViewKit.renderMetricCards(container, {
    contracts: diagnostics.contractCount,
    templates: diagnostics.templateCount,
    views: diagnostics.viewCount,
    resources: diagnostics.resourceCount,
    warnings: diagnostics.warningCount
  });

  const tabs = container.createDiv({ cls: "lifeos-contract-tabs" });
  const body = container.createDiv({ cls: "lifeos-contract-body" });
  const state = { tab: "overview", contractId: registry.list()[0]?.id ?? "" };
  const render = () => {
    body.empty();
    for (const button of Array.from(tabs.querySelectorAll("button"))) {
      button.toggleClass("is-active", button.getAttribute("data-tab") === state.tab);
    }
    if (state.tab === "overview") {
      renderContractOverview(body, registry, inventory, (id) => {
        state.contractId = id;
        state.tab = "contract";
        render();
      });
    } else if (state.tab === "graph") {
      renderContractGraph(body, registry);
      renderAppPackageGraphExplorer(body, inventory?.appPackages, focusAppId);
    } else if (state.tab === "apps") {
      renderAppPackageGraph(body, inventory);
    } else if (state.tab === "contract") {
      renderContractDetail(body, registry.get(state.contractId) ?? registry.list()[0] ?? null);
    } else if (state.tab === "templates") {
      renderTemplateCatalog(body, registry);
    } else {
      renderContractDiagnostics(body, registry);
    }
  };
  for (const tab of ["overview", "apps", "graph", "contract", "templates", "diagnostics"]) {
    tabs.createEl("button", {
      text: tab,
      attr: { type: "button", "data-tab": tab }
    }).addEventListener("click", () => {
      state.tab = tab;
      render();
    });
  }
  render();
}

function renderContractOverview(
  container: HTMLElement,
  registry: ApplicationContractRegistry,
  inventory: ContractExplorerInventory | undefined,
  openContract: (id: string) => void
): void {
  const shell = ViewKit.renderModuleShell(container, {
    title: "Application contracts",
    count: registry.list().length,
    detail: "registered metadata"
  });
  const search = shell.createEl("input", { type: "search", placeholder: "Search contract, binding, resource, or view" });
  const tableHost = shell.createDiv();
  const renderRows = () => {
    tableHost.empty();
    const query = search.value.trim().toLowerCase();
    const rows = registry.list().filter((contract) => contractSearchText(contract).includes(query));
    const table = tableHost.createEl("table", { cls: "lifeos-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const label of ["Contract", "Namespace", "Bindings", "Resources", "Views", "Templates"]) head.createEl("th", { text: label });
    const body = table.createEl("tbody");
    for (const contract of rows) {
      const row = body.createEl("tr");
      row.createEl("td").createEl("button", { text: contract.label, attr: { type: "button" } }).addEventListener("click", () => openContract(contract.id));
      row.createEl("td", { text: contract.namespace });
      row.createEl("td", { text: String(bindingCount(contract)) });
      row.createEl("td", { text: String(registry.resources(contract.id).length) });
      row.createEl("td", { text: String(contract.views.length) });
      row.createEl("td", { text: String(contract.templates.length) });
    }
  };
  search.addEventListener("input", renderRows);
  renderRows();

  if (inventory) {
    const inv = ViewKit.renderModuleShell(container, {
      title: "Runtime inventory",
      detail: "atoms, objects, projections, classified views"
    });
    inv.createDiv({ text: `Atoms: ${inventory.atoms.map((item) => item.type).join(", ") || "-"}` });
    inv.createDiv({ text: `Objects: ${inventory.objects.map((item) => `${item.objectType} [${item.supertags.join(", ")}]`).join("; ") || "-"}` });
    inv.createDiv({ text: `Projections: ${inventory.projections.map((item) => `${item.namespace}@${item.version}`).join(", ") || "-"}` });
    if (inventory.appPackages) {
      inv.createDiv({ text: `Apps: ${inventory.appPackages.list().map((item) => item.id).join(", ") || "-"}` });
      inv.createDiv({ text: `Shared atom refs: ${inventory.appPackages.listAtoms().map((item) => `${item.id} -> ${inventory.appPackages?.appsForAtom(item.id).map((app) => app.id).join("/")}`).join("; ") || "-"}` });
    }
  }
}

function renderAppPackageGraph(container: HTMLElement, inventory?: ContractExplorerInventory): void {
  const packages = inventory?.appPackages;
  if (!packages) {
    ViewKit.renderEmptyState(container, "Application package graph unavailable");
    return;
  }
  const diagnostics = packages.diagnostics();
  ViewKit.renderMetricCards(container, {
    apps: diagnostics.appCount,
    atomDefs: diagnostics.atomDefinitionCount,
    objectDefs: diagnostics.objectDefinitionCount,
    consumes: diagnostics.consumeBindingCount,
    plans: diagnostics.queryPlanCount,
    warnings: diagnostics.warningCount
  });

  renderAppGraphOverview(container, packages, {
    title: "App capability report",
    detail: "Application cards expose user-facing actions first; advanced package internals stay below.",
    compact: true,
    mode: "advanced"
  });

  const details = container.createEl("details", { cls: "lifeos-contract-graph-details" });
  details.createEl("summary", { text: "Package internals" });
  const table = details.createEl("table", { cls: "lifeos-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["App", "Refs", "Consumes", "Resources", "Views", "Docs"]) head.createEl("th", { text: label });
  const rows = table.createEl("tbody");
  for (const app of packages.list()) {
    const row = rows.createEl("tr");
    row.createEl("td", { text: `${app.title} (${app.id})` });
    row.createEl("td", { text: [...app.atomRefs, ...app.objectRefs].join(", ") || "-" });
    row.createEl("td", { text: app.consumes.map((item) => `${item.atomRef ?? item.objectRef ?? item.resourceRef ?? item.extensionRef}:${item.relation}`).join("; ") || "-" });
    row.createEl("td", { text: app.resources.join(", ") || "-" });
    row.createEl("td", { text: app.views.join(", ") || "-" });
    row.createEl("td", { text: app.docs.join(", ") || "-" });
  }
}

function renderAppPackageGraphExplorer(container: HTMLElement, packages?: ContractExplorerInventory["appPackages"], focusAppId?: string): void {
  if (!packages) {
    ViewKit.renderEmptyState(container, "Application package graph unavailable");
    return;
  }
  renderAppGraphExplorer(container, packages, {
    title: "App graph explorer",
    detail: "Pick one app. The graph only renders that app's local surface.",
    focusAppId: focusAppId && packages.get(focusAppId) ? focusAppId : packages.list()[0]?.id,
    compact: false
  });
}

function renderContractGraph(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "Contract relationship map",
    count: registry.list().length,
    detail: "bindings -> contract -> resources -> surfaces"
  });
  const canvas = body.createDiv({ cls: "lifeos-contract-graph-canvas" });
  const lanes = canvas.createDiv({ cls: "lifeos-contract-graph-lanes" });
  for (const lane of ["Bindings", "Contract", "Resources", "Surfaces"]) {
    lanes.createDiv({ cls: "lifeos-contract-graph-lane-title", text: lane });
  }
  for (const contract of registry.list()) {
    const row = canvas.createEl("div", { cls: "lifeos-contract-graph-row", attr: { "data-contract-id": contract.id } });
    renderContractGraphStack(row, "bindings", bindingLabels(contract));
    const contractNode = row.createDiv({ cls: "lifeos-contract-graph-node is-contract" });
    contractNode.createDiv({ cls: "lifeos-contract-graph-node-title", text: contract.label });
    contractNode.createDiv({ cls: "lifeos-contract-graph-node-meta", text: `${contract.namespace} · ${contract.version}` });
    renderContractGraphStack(row, "resources", registry.resources(contract.id).map((item) => `${item.kind}:${item.namespace}`));
    renderContractGraphStack(row, "surfaces", [
      ...contract.views.map((item) => `view:${item.viewType}`),
      ...contract.templates.map((item) => `template:${item.id}`),
      `docs:${contract.docs.summary}`
    ]);
  }
}

function renderContractGraphStack(container: HTMLElement, kind: string, items: string[]): void {
  const stack = container.createDiv({ cls: `lifeos-contract-graph-stack is-${kind}` });
  if (!items.length) {
    stack.createDiv({ cls: "lifeos-contract-graph-chip is-empty", text: "-" });
    return;
  }
  for (const item of items.slice(0, 5)) {
    stack.createDiv({ cls: "lifeos-contract-graph-chip", text: item });
  }
  if (items.length > 5) stack.createDiv({ cls: "lifeos-contract-graph-chip is-more", text: `+${items.length - 5}` });
}

function renderContractDetail(container: HTMLElement, contract: LifeOSApplicationContractDefinition | null): void {
  if (!contract) {
    ViewKit.renderEmptyState(container, "No contract selected");
    return;
  }
  const body = ViewKit.renderModuleShell(container, {
    title: contract.label,
    detail: `${contract.namespace} ${contract.version}`
  });
  body.createDiv({ text: contract.description });
  renderKeyValueList(body, "Bindings", bindingLabels(contract));
  renderKeyValueList(body, "Resources", [
    ...(contract.resources.projections ?? []).map((item) => `projection ${item.namespace} ${item.version} (${item.scope})`),
    ...(contract.resources.caches ?? []).map((item) => `cache ${item.namespace} (${item.scope})`),
    ...(contract.resources.indexes ?? []).map((item) => `index ${item.namespace}`),
    ...(contract.resources.metrics ?? []).map((item) => `metric ${item.key}`)
  ]);
  renderKeyValueList(body, "Views", contract.views.map((item) => `${item.viewType} (${item.owner ?? "contract"})`));
  renderKeyValueList(body, "Templates", contract.templates.map((item) => `${item.id}: ${item.description}`));
  renderKeyValueList(body, "Docs fields", contract.docs.fields.map((item) => `${item.name}: ${item.description}`));
  renderKeyValueList(body, "Semantics", contract.docs.semantics);
  renderKeyValueList(body, "Pitfalls", contract.docs.pitfalls.map((item) => `${item.title}: ${item.description}`));
}

function renderTemplateCatalog(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "Templates",
    count: registry.templates().length,
    detail: "Markdown-only insertion recipes"
  });
  for (const contract of registry.list()) {
    const group = body.createDiv({ cls: "lifeos-contract-template-group" });
    group.createDiv({ cls: "lifeos-section-title", text: contract.label });
    for (const template of contract.templates) {
      const item = group.createDiv({ cls: "lifeos-contract-template" });
      item.createDiv({ cls: "lifeos-contract-template-title", text: `${template.label} (${template.kind}, ${template.target})` });
      item.createDiv({ cls: "lifeos-contract-template-desc", text: template.description });
      if (template.preview) item.createEl("pre", { text: template.preview });
    }
  }
}

function renderContractDiagnostics(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const snapshot = registry.diagnostics();
  const body = ViewKit.renderModuleShell(container, {
    title: "Contract diagnostics",
    count: snapshot.warningCount,
    detail: "metadata validation"
  });
  if (!snapshot.warnings.length) {
    ViewKit.renderEmptyState(body, "No contract metadata warnings");
    return;
  }
  for (const warning of snapshot.warnings) body.createDiv({ cls: "lifeos-warning", text: warning });
}

function renderKeyValueList(container: HTMLElement, title: string, values: string[]): void {
  const group = container.createDiv({ cls: "lifeos-contract-detail-group" });
  group.createDiv({ cls: "lifeos-section-title", text: title });
  if (!values.length) {
    group.createDiv({ cls: "lifeos-empty-detail", text: "-" });
    return;
  }
  const list = group.createEl("ul");
  for (const value of values) list.createEl("li", { text: value });
}

function contractSearchText(contract: LifeOSApplicationContractDefinition): string {
  return [
    contract.id,
    contract.label,
    contract.namespace,
    contract.description,
    ...bindingLabels(contract),
    ...contract.views.map((item) => item.viewType),
    ...contract.templates.map((item) => `${item.id} ${item.label}`),
    ...[
      ...(contract.resources.projections ?? []).map((item) => item.namespace),
      ...(contract.resources.caches ?? []).map((item) => item.namespace),
      ...(contract.resources.indexes ?? []).map((item) => item.namespace),
      ...(contract.resources.metrics ?? []).map((item) => item.key)
    ]
  ].join(" ").toLowerCase();
}

function bindingLabels(contract: LifeOSApplicationContractDefinition): string[] {
  return [
    ...(contract.bindings.atoms ?? []).map((item) => `atom:${item.atomRef ?? item.type}`),
    ...(contract.bindings.objects ?? []).map((item) => `object:${item.objectRef ?? item.objectType}`),
    ...(contract.bindings.extensions ?? []).map((item) => `extension:${item.namespace}`),
    ...(contract.bindings.tags ?? []).map((item) => `tag:${item.tag}`),
    ...(contract.bindings.links ?? []).map((item) => `link:${item.role ?? item.targetObjectType ?? "any"}`)
  ];
}

function bindingCount(contract: LifeOSApplicationContractDefinition): number {
  return bindingLabels(contract).length;
}


