import { renderAppGraphExplorer } from "../../apps/app-graph-renderer";
import type { ApplicationContractRegistry, ContractExplorerInventory, ContractSemanticConflict, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import type { ViewRegistry } from "../view-registry";
import * as Shared from "./shared";

type DiagnosticsSnapshot = Shared.DiagnosticsSnapshot;

const {
  ViewKit,
  formatTimestamp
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
      container.addClass("atom-diagnostics");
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
      const panel = container.createDiv({ cls: "atom-panel" });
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
        panel.createEl("div", { text: `application contracts ${snapshot.applicationContracts.contractCount}; templates ${snapshot.applicationContracts.templateCount}; views ${snapshot.applicationContracts.viewCount}; warnings ${snapshot.applicationContracts.warningCount}; semantic conflicts ${snapshot.applicationContracts.semanticConflictCount ?? 0}` });
      }
      if (snapshot.applicationPackages) {
        panel.createEl("div", { text: `application packages ${snapshot.applicationPackages.appCount}; atom defs ${snapshot.applicationPackages.atomDefinitionCount}; object defs ${snapshot.applicationPackages.objectDefinitionCount}; query plans ${snapshot.applicationPackages.queryPlanCount}; warnings ${snapshot.applicationPackages.warningCount}` });
      }
      for (const warning of snapshot.warnings) panel.createEl("div", { text: warning });
      for (const error of snapshot.errors) panel.createEl("div", { text: error });
      const buttons = container.createDiv({ cls: "atom-filterbar" });
      buttons.createEl("button", { text: "重建索引" }).addEventListener("click", async () => {
        await actions.rebuild?.();
      });
      buttons.createEl("button", { text: "清空索引" }).addEventListener("click", async () => {
        await actions.clear?.();
      });
    });

  registry.register("contract-explorer", async (container, context) => {
      const contracts = actions.contracts?.();
      if (!contracts) {
        ViewKit.renderEmptyState(container, "应用图谱不可用", "运行时没有提供应用契约注册表。");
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
        cls: "atom-panel",
        text: "当前页显示 IndexedDB consumer 结果。旧 JS ViewCore 对照请看 reports 下的 viewcore parity 报告。"
      });
    });
}

function renderRuntimeTrace(container: HTMLElement, snapshot: DiagnosticsSnapshot): void {
  const trace = snapshot.debugTrace ?? [];
  const body = ViewKit.renderModuleShell(container, {
    title: "运行轨迹",
    count: trace.length,
    detail: "最近的索引、投影、缓存和 vault 事件"
  });
  const table = body.createEl("table", { cls: "atom-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["时间", "范围", "事件", "路径", "耗时", "详情"]) head.createEl("th", { text: label });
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
  container.addClass("atom-contract-explorer");
  const diagnostics = registry.diagnostics();
  ViewKit.renderMetricCards(container, {
    contracts: diagnostics.contractCount,
    templates: diagnostics.templateCount,
    views: diagnostics.viewCount,
    resources: diagnostics.resourceCount,
    warnings: diagnostics.warningCount,
    semanticConflicts: diagnostics.semanticConflictCount
  });

  const tabs = container.createDiv({ cls: "atom-contract-tabs" });
  const body = container.createDiv({ cls: "atom-contract-body" });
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
    } else if (state.tab === "contract") {
      renderContractDetail(body, registry, registry.get(state.contractId) ?? registry.list()[0] ?? null);
    } else if (state.tab === "templates") {
      renderTemplateCatalog(body, registry);
    } else {
      renderContractDiagnostics(body, registry);
    }
  };
  const tabLabels: Record<string, string> = {
    overview: "概览",
    graph: "图谱",
    contract: "契约",
    templates: "模板",
    diagnostics: "诊断"
  };
  for (const tab of Object.keys(tabLabels)) {
    tabs.createEl("button", {
      text: tabLabels[tab],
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
  _inventory: ContractExplorerInventory | undefined,
  openContract: (id: string) => void
): void {
  const shell = ViewKit.renderModuleShell(container, {
    title: "应用契约",
    count: registry.list().length,
    detail: "已注册的元数据"
  });
  const search = shell.createEl("input", { type: "search", placeholder: "搜索契约、绑定、资源或视图" });
  const tableHost = shell.createDiv();
  const renderRows = () => {
    tableHost.empty();
    const query = search.value.trim().toLowerCase();
    const rows = registry.list().filter((contract) => contractSearchText(contract).includes(query));
    const table = tableHost.createEl("table", { cls: "atom-table" });
    const head = table.createEl("thead").createEl("tr");
    for (const label of ["契约", "命名空间", "绑定", "资源", "视图", "模板"]) head.createEl("th", { text: label });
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
}

function renderAppPackageGraphExplorer(container: HTMLElement, packages?: ContractExplorerInventory["appPackages"], focusAppId?: string): void {
  if (!packages) {
    ViewKit.renderEmptyState(container, "应用图谱不可用");
    return;
  }
  renderAppGraphExplorer(container, packages, {
    title: "应用图谱",
    detail: "选一个应用，图谱只展开它自己的局部表面。",
    focusAppId: focusAppId && packages.get(focusAppId) ? focusAppId : packages.list()[0]?.id,
    compact: false
  });
}

function renderContractGraph(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const semanticConflicts = registry.semanticConflicts();
  const body = ViewKit.renderModuleShell(container, {
    title: "契约关系图",
    count: registry.list().length,
    detail: `绑定 -> 契约 -> 资源 -> 表面；语义冲突 ${semanticConflicts.length}`
  });
  const canvas = body.createDiv({ cls: "atom-contract-graph-canvas" });
  const lanes = canvas.createDiv({ cls: "atom-contract-graph-lanes" });
  for (const lane of ["绑定", "契约", "资源", "表面", "语义冲突"]) {
    lanes.createDiv({ cls: "atom-contract-graph-lane-title", text: lane });
  }
  for (const contract of registry.list()) {
    const conflicts = registry.semanticConflicts(contract.id);
    const row = canvas.createEl("div", {
      cls: `atom-contract-graph-row${conflicts.length ? " has-semantic-conflict" : ""}`,
      attr: { "data-contract-id": contract.id }
    });
    renderContractGraphStack(row, "bindings", bindingLabels(contract));
    const contractNode = row.createDiv({ cls: "atom-contract-graph-node is-contract" });
    contractNode.createDiv({ cls: "atom-contract-graph-node-title", text: contract.label });
    contractNode.createDiv({ cls: "atom-contract-graph-node-meta", text: `${contract.namespace} · ${contract.version}` });
    renderContractGraphStack(row, "resources", registry.resources(contract.id).map((item) => `${item.kind}:${item.namespace}`));
    renderContractGraphStack(row, "surfaces", [
      ...contract.views.map((item) => `view:${item.viewType}`),
      ...contract.templates.map((item) => `template:${item.id}`),
      `docs:${contract.docs.summary}`
    ]);
    renderContractGraphStack(row, "conflicts", conflicts.map(contractSemanticConflictLabel));
  }
  renderContractSemanticConflictGraph(body, semanticConflicts);
}

function renderContractGraphStack(container: HTMLElement, kind: string, items: string[]): void {
  const stack = container.createDiv({ cls: `atom-contract-graph-stack is-${kind}` });
  if (!items.length) {
    stack.createDiv({ cls: "atom-contract-graph-chip is-empty", text: "-" });
    return;
  }
  for (const item of items.slice(0, 5)) {
    stack.createDiv({ cls: "atom-contract-graph-chip", text: item });
  }
  if (items.length > 5) stack.createDiv({ cls: "atom-contract-graph-chip is-more", text: `+${items.length - 5}` });
}

function renderContractDetail(container: HTMLElement, registry: ApplicationContractRegistry, contract: LifeOSApplicationContractDefinition | null): void {
  if (!contract) {
    ViewKit.renderEmptyState(container, "未选择契约");
    return;
  }
  const body = ViewKit.renderModuleShell(container, {
    title: contract.label,
    detail: `${contract.namespace} ${contract.version}`
  });
  body.createDiv({ text: contract.description });
  renderKeyValueList(body, "绑定", bindingLabels(contract));
  renderKeyValueList(body, "资源", [
    ...(contract.resources.projections ?? []).map((item) => `projection ${item.namespace} ${item.version} (${item.scope})`),
    ...(contract.resources.caches ?? []).map((item) => `cache ${item.namespace} (${item.scope})`),
    ...(contract.resources.indexes ?? []).map((item) => `index ${item.namespace}`),
    ...(contract.resources.metrics ?? []).map((item) => `metric ${item.key}`)
  ]);
  renderKeyValueList(body, "视图", contract.views.map((item) => `${item.viewType} (${item.owner ?? "contract"})`));
  renderKeyValueList(body, "模板", contract.templates.map((item) => `${item.id}: ${item.description}`));
  renderKeyValueList(body, "文档字段", contract.docs.fields.map((item) => `${item.name}: ${item.description}`));
  renderKeyValueList(body, "语义", contract.docs.semantics);
  renderKeyValueList(body, "语义冲突", registry.semanticConflicts(contract.id).map(contractSemanticConflictLabel));
  renderKeyValueList(body, "注意事项", contract.docs.pitfalls.map((item) => `${item.title}: ${item.description}`));
}

function renderTemplateCatalog(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const body = ViewKit.renderModuleShell(container, {
    title: "模板库",
    count: registry.templates().length,
    detail: "只包含可插入的 Markdown 片段"
  });
  for (const contract of registry.list()) {
    const group = body.createDiv({ cls: "atom-contract-template-group" });
    group.createDiv({ cls: "atom-section-title", text: contract.label });
    for (const template of contract.templates) {
      const item = group.createDiv({ cls: "atom-contract-template" });
      item.createDiv({ cls: "atom-contract-template-title", text: `${template.label} (${template.kind}, ${template.target})` });
      item.createDiv({ cls: "atom-contract-template-desc", text: template.description });
      if (template.preview) item.createEl("pre", { text: template.preview });
    }
  }
}

function renderContractDiagnostics(container: HTMLElement, registry: ApplicationContractRegistry): void {
  const snapshot = registry.diagnostics();
  const body = ViewKit.renderModuleShell(container, {
    title: "契约诊断",
    count: snapshot.warningCount,
    detail: `元数据校验；语义冲突 ${snapshot.semanticConflictCount}`
  });
  if (!snapshot.warnings.length) {
    ViewKit.renderEmptyState(body, "没有契约元数据警告");
    return;
  }
  if (snapshot.semanticConflicts.length) {
    body.createDiv({ cls: "atom-section-title", text: "语义冲突" });
    renderContractSemanticConflictList(body, snapshot.semanticConflicts);
  }
  const conflictMessages = new Set(snapshot.semanticConflicts.map((conflict) => conflict.message));
  const metadataWarnings = snapshot.warnings.filter((warning) => !conflictMessages.has(warning));
  if (metadataWarnings.length) body.createDiv({ cls: "atom-section-title", text: "元数据警告" });
  for (const warning of metadataWarnings) body.createDiv({ cls: "atom-warning", text: warning });
}

function renderContractSemanticConflictGraph(container: HTMLElement, conflicts: ContractSemanticConflict[]): void {
  const host = container.createDiv({ cls: "atom-contract-semantic-conflicts" });
  host.createDiv({ cls: "atom-section-title", text: "语义冲突边" });
  if (!conflicts.length) {
    host.createDiv({ cls: "atom-empty-detail", text: "没有 object/protocol owner 冲突。" });
    return;
  }
  renderContractSemanticConflictList(host, conflicts);
}

function renderContractSemanticConflictList(container: HTMLElement, conflicts: ContractSemanticConflict[]): void {
  for (const conflict of conflicts) {
    const item = container.createDiv({
      cls: "atom-contract-semantic-conflict",
      attr: { "data-conflict-kind": conflict.kind, "data-conflict-key": conflict.key }
    });
    item.createDiv({
      cls: "atom-contract-semantic-conflict-title",
      text: `${conflict.ownerApps.join(" ↔ ")} · ${conflict.kind} · ${conflict.key}`
    });
    item.createDiv({ cls: "atom-contract-semantic-conflict-message", text: conflict.message });
  }
}

function contractSemanticConflictLabel(conflict: ContractSemanticConflict): string {
  return `${conflict.kind}:${conflict.key} · ${conflict.ownerApps.join("/")}`;
}

function renderKeyValueList(container: HTMLElement, title: string, values: string[]): void {
  const group = container.createDiv({ cls: "atom-contract-detail-group" });
  group.createDiv({ cls: "atom-section-title", text: title });
  if (!values.length) {
    group.createDiv({ cls: "atom-empty-detail", text: "-" });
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


