import type {
  AppPackageGraph,
  AppPackageGraphEdge,
  AppPackageGraphNode,
  AppPackageManifest,
  AppPackageRegistry
} from "./app-registry";
import type { AppActionEndpoint, AppActionTemplate } from "./app-actions";
import { appActionEndpointLabel, summarizeAppActionWorkflow } from "./app-action-workflow";

export interface AppGraphRendererOptions {
  title?: string;
  detail?: string;
  compact?: boolean;
  mode?: "workflow" | "simple" | "advanced" | "developer";
  selectedId?: string;
  focusAppId?: string;
  onOpenApp?: (appId: string) => void;
  onOpenAction?: (actionId: string, appId: string) => void;
}

interface LayoutNode extends AppPackageGraphNode {
  x: number;
  y: number;
  width: number;
  height: number;
  warning?: string;
}

interface GraphLayout {
  nodes: LayoutNode[];
  edges: AppPackageGraphEdge[];
  width: number;
  height: number;
}

const NODE_WIDTH = 168;
const NODE_HEIGHT = 70;
const COMPACT_NODE_WIDTH = 148;
const COMPACT_NODE_HEIGHT = 62;
const COLUMN_GAP = 72;
const ROW_GAP = 18;
const PADDING = 18;

const KIND_LAYERS: Array<AppPackageGraphNode["kind"][]> = [
  ["atom", "object"],
  ["app"],
  ["action", "contract", "resource"],
  ["view", "template", "preset"],
  ["script", "doc"]
];

const LAYER_LABELS = ["来源", "应用", "能力", "展示", "支撑"];

export function renderAppGraphOverview(container: HTMLElement, registry: AppPackageRegistry, options: AppGraphRendererOptions = {}): void {
  const apps = registry.list();
  const diagnostics = registry.diagnostics();
  const mode = options.mode ?? "workflow";
  const shell = container.createDiv({ cls: `atom-app-overview ${options.compact ? "is-compact" : "is-full"}` });
  const header = shell.createDiv({ cls: "atom-app-overview-header" });
  const titleWrap = header.createDiv();
  titleWrap.createDiv({ cls: "atom-app-overview-title", text: options.title ?? "atom 应用地图" });
  titleWrap.createDiv({
    cls: "atom-app-overview-detail",
    text: options.detail ?? "每个应用一张卡片，先看能做什么，再进入图谱细节。"
  });
  const metrics = header.createDiv({ cls: "atom-app-overview-metrics" });
  renderGraphMetric(metrics, "应用", diagnostics.appCount);
  if (mode === "developer") {
    renderGraphMetric(metrics, "原子", diagnostics.atomDefinitionCount);
    renderGraphMetric(metrics, "对象", diagnostics.objectDefinitionCount);
  } else {
    renderGraphMetric(metrics, "快捷指令", registry.actions().length);
  }
  renderGraphMetric(metrics, "警告", diagnostics.warningCount);

  const toolbar = shell.createDiv({ cls: "atom-app-overview-toolbar" });
  const filter = toolbar.createEl("input", {
    attr: {
      type: "search",
      placeholder: "筛选应用"
    }
  });
  const list = shell.createDiv({ cls: "atom-app-overview-grid" });
  const state = { query: "" };
  const render = () => {
    list.empty();
    const query = state.query.trim().toLowerCase();
    const visible = apps.filter((app) => appSearchText(app, registry.actions(app.id)).includes(query));
    if (!visible.length) {
      renderGraphEmptyState(list, "未找到匹配的应用", "换一个应用名、标识或能力关键词再试。");
      return;
    }
    const groups = groupedApps(visible);
    for (const group of groups) {
      const groupEl = list.createDiv({ cls: "atom-app-overview-group" });
      const groupHead = groupEl.createDiv({ cls: "atom-app-overview-group-head" });
      groupHead.createDiv({ cls: "atom-app-overview-group-title", text: group.label });
      groupHead.createDiv({ cls: "atom-app-overview-group-detail", text: group.detail });
      const groupGrid = groupEl.createDiv({ cls: "atom-app-overview-group-grid" });
      for (const app of group.apps) {
        const appDiagnostics = registry.diagnostics(app.id);
        const row = groupGrid.createEl("div", {
          cls: `atom-app-overview-row${appDiagnostics.warningCount ? " has-warning" : ""}`,
          attr: {
            "data-app-id": app.id
          }
        });
        const main = row.createDiv({ cls: "atom-app-overview-main" });
        const titleLine = main.createDiv({ cls: "atom-app-overview-title-line" });
        titleLine.createDiv({ cls: "atom-app-overview-app-title", text: app.title });
        if (mode === "developer") titleLine.createDiv({ cls: "atom-app-overview-app-id", text: app.id });
        main.createDiv({
          cls: "atom-app-overview-summary",
          text: mode === "developer"
            ? `${app.atomRefs.length} atoms · ${app.objectRefs.length} objects · ${app.contracts.length} contracts · ${app.resources.length} resources · ${app.views.length} views`
            : app.description
        });
        if (mode !== "simple") main.createDiv({ cls: "atom-app-overview-relation", text: app.relationGraph });
        if (app.prismPresets?.length) {
          main.createDiv({
            cls: "atom-app-overview-presets",
            text: `Prism 预设 · ${app.prismPresets.map((preset) => preset.label).join(" / ")}`
          });
        }
        const actions = registry.actions(app.id);
        if (actions.length) {
          const actionBar = main.createDiv({ cls: "atom-app-overview-actions" });
          for (const action of actions.slice(0, 3)) {
            actionBar.createEl("button", {
              cls: "atom-app-overview-action",
              text: action.label,
              attr: { type: "button", "data-action-id": action.id }
            }).addEventListener("click", () => options.onOpenAction?.(action.id, app.id));
          }
        }
        if (appDiagnostics.warningCount) {
          main.createDiv({ cls: "atom-app-overview-warning", text: appDiagnostics.warnings[0] ?? `${appDiagnostics.warningCount} warnings` });
        }
        if (options.onOpenApp) {
          row.createEl("button", {
            cls: "atom-app-overview-open",
            text: "打开图谱",
            attr: {
              type: "button",
              "data-open-app": app.id
            }
          }).addEventListener("click", () => options.onOpenApp?.(app.id));
        }
      }
    }
  };
  filter.addEventListener("input", () => {
    state.query = filter.value;
    render();
  });
  render();
}

export function renderAppGraphExplorer(container: HTMLElement, registry: AppPackageRegistry, options: AppGraphRendererOptions = {}): void {
  const apps = registry.list();
  if (!apps.length) {
    renderGraphEmptyState(container, "没有已注册的应用包");
    return;
  }
  const focusAppId = options.focusAppId ?? options.selectedId?.replace(/^app:/, "") ?? apps[0].id;
  const mode = options.mode ?? "workflow";
  const shell = container.createDiv({ cls: `atom-app-graph ${options.compact ? "is-compact" : "is-full"}` });
  const header = shell.createDiv({ cls: "atom-app-graph-header" });
  const titleWrap = header.createDiv();
  titleWrap.createDiv({ cls: "atom-app-graph-title", text: options.title ?? "atom 应用图谱" });
  titleWrap.createDiv({
    cls: "atom-app-graph-detail",
    text: options.detail ?? "选择一个应用，图谱只展开该应用自己的局部能力面。"
  });
  const metrics = header.createDiv({ cls: "atom-app-graph-metrics" });
  renderGraphMetric(metrics, "应用", apps.length);
  if (mode === "developer") {
    renderGraphMetric(metrics, "原子", registry.listAtoms().length);
    renderGraphMetric(metrics, "对象", registry.listObjects().length);
  } else {
    renderGraphMetric(metrics, "动作", registry.actions().length);
  }
  renderGraphMetric(metrics, "警告", registry.diagnostics(focusAppId).warningCount);

  const toolbar = shell.createDiv({ cls: "atom-app-graph-toolbar" });
  const selectorWrap = toolbar.createDiv({ cls: "atom-app-graph-selector" });
  selectorWrap.createDiv({ cls: "atom-app-graph-selector-label", text: "应用" });
  const select = selectorWrap.createEl("select", { attr: { "aria-label": "聚焦应用" } });
  for (const app of apps) {
    select.createEl("option", {
      text: mode === "developer" ? `${app.title} (${app.id})` : app.title,
      attr: { value: app.id }
    });
  }
  select.value = focusAppId;

  const info = toolbar.createDiv({ cls: "atom-app-graph-toolbar-info" });
  const selectedApp = apps.find((app) => app.id === focusAppId) ?? apps[0];
  info.createDiv({ cls: "atom-app-graph-toolbar-title", text: selectedApp.title });
  info.createDiv({ cls: "atom-app-graph-toolbar-detail", text: selectedApp.relationGraph });

  const workbench = shell.createDiv({ cls: "atom-app-graph-workbench" });
  const stage = workbench.createDiv({ cls: "atom-app-graph-stage" });
  const inspector = workbench.createDiv({ cls: "atom-app-graph-inspector" });
  const state = { focusAppId, selectedId: options.selectedId ?? `app:${focusAppId}` };

  const render = () => {
    stage.empty();
    inspector.empty();
    const graph = mode === "developer" || mode === "advanced"
      ? pruneAppGraph(registry.graph(state.focusAppId), state.focusAppId)
      : buildWorkflowGraph(registry, state.focusAppId);
    const diagnostics = registry.diagnostics(state.focusAppId);
    const warningByNode = warningNodeIndex(diagnostics.warnings);
    const layout = layoutGraph(graph, warningByNode, options.compact === true);
    renderGraphStage(stage, layout, state.selectedId, mode, (id) => {
      state.selectedId = id;
      render();
    });
    renderGraphInspector(inspector, layout, state.selectedId, diagnostics.warnings, { ...options, mode }, registry);
  };

  select.addEventListener("change", () => {
    state.focusAppId = select.value;
    state.selectedId = `app:${state.focusAppId}`;
    const currentApp = apps.find((app) => app.id === state.focusAppId) ?? apps[0];
    info.empty();
    info.createDiv({ cls: "atom-app-graph-toolbar-title", text: currentApp.title });
    info.createDiv({ cls: "atom-app-graph-toolbar-detail", text: currentApp.relationGraph });
    render();
  });

  render();
}

function renderGraphMetric(container: HTMLElement, label: string, value: number): void {
  const item = container.createDiv({ cls: "atom-app-graph-metric" });
  item.createDiv({ cls: "atom-app-graph-metric-value", text: String(value) });
  item.createDiv({ cls: "atom-app-graph-metric-label", text: label });
}

function renderGraphEmptyState(container: HTMLElement, title: string, detail?: string): void {
  const empty = container.createDiv({ cls: "atom-empty-state" });
  empty.createDiv({ cls: "atom-empty-title", text: title });
  if (detail) empty.createDiv({ cls: "atom-empty-detail", text: detail });
}

function renderGraphStage(container: HTMLElement, layout: GraphLayout, selectedId: string, mode: AppGraphRendererOptions["mode"], onSelect: (id: string) => void): void {
  const selected = connectedNodeIds(layout.edges, selectedId);
  const lanes = container.createDiv({ cls: "atom-app-graph-lanes" });
  lanes.style.width = `${layout.width}px`;
  lanes.style.height = `${layout.height}px`;
  for (let index = 0; index < KIND_LAYERS.length; index += 1) {
    if (!layout.nodes.some((node) => layerForKind(node.kind) === index)) continue;
    const lane = lanes.createDiv({ cls: "atom-app-graph-lane" });
    lane.style.left = `${PADDING + index * ((layout.nodes[0]?.width ?? NODE_WIDTH) + COLUMN_GAP)}px`;
    lane.style.width = `${layout.nodes[0]?.width ?? NODE_WIDTH}px`;
    lane.style.height = `${layout.height}px`;
    lane.createDiv({ cls: "atom-app-graph-lane-label", text: LAYER_LABELS[index] ?? "Layer" });
  }
  const svg = appendSvg(container, "svg");
  svg.addClass?.("atom-app-graph-svg");
  svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "atom 应用图谱");
  for (const edge of layout.edges) {
    const from = layout.nodes.find((node) => node.id === edge.from);
    const to = layout.nodes.find((node) => node.id === edge.to);
    if (!from || !to) continue;
    const path = appendSvg(svg, "path");
    const active = selected.has(edge.from) && selected.has(edge.to);
    const x1 = from.x + from.width;
    const y1 = from.y + from.height / 2;
    const x2 = to.x;
    const y2 = to.y + to.height / 2;
    const bend = Math.max(36, Math.abs(x2 - x1) * 0.42);
    path.setAttribute("d", `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`);
    path.setAttribute("class", `atom-app-graph-edge ${edge.kind}${active ? " is-active" : ""}`);
    path.setAttribute("data-from", edge.from);
    path.setAttribute("data-to", edge.to);
  }

  const nodes = container.createDiv({ cls: "atom-app-graph-nodes" });
  nodes.style.width = `${layout.width}px`;
  nodes.style.height = `${layout.height}px`;
  for (const node of layout.nodes) {
    const active = selected.has(node.id);
    const button = nodes.createEl("button", {
      cls: `atom-app-graph-node kind-${node.kind}${node.id === selectedId ? " is-selected" : ""}${active ? " is-connected" : ""}${node.warning ? " has-warning" : ""}`,
      attr: {
        type: "button",
        "data-node-id": node.id,
        "data-node-kind": node.kind,
        "aria-pressed": node.id === selectedId ? "true" : "false"
      }
    });
    button.style.left = `${node.x}px`;
    button.style.top = `${node.y}px`;
    button.style.width = `${node.width}px`;
    button.style.height = `${node.height}px`;
    button.createDiv({ cls: "atom-app-graph-node-kind", text: nodeKindLabel(node.kind, mode) });
    button.createDiv({ cls: "atom-app-graph-node-label", text: node.label });
    if (node.description) button.createDiv({ cls: "atom-app-graph-node-desc", text: node.description });
    if (node.warning) button.createDiv({ cls: "atom-app-graph-node-warning", text: "warning" });
    button.addEventListener("click", () => onSelect(node.id));
  }
}

function renderGraphInspector(container: HTMLElement, layout: GraphLayout, selectedId: string, warnings: string[], options: AppGraphRendererOptions = {}, registry?: AppPackageRegistry): void {
  const node = layout.nodes.find((item) => item.id === selectedId) ?? layout.nodes[0];
  if (!node) {
    container.createDiv({ cls: "atom-empty-detail", text: "No app graph nodes." });
    return;
  }
  container.createDiv({ cls: "atom-app-graph-inspector-title", text: node.label });
  if (options.mode === "developer") container.createDiv({ cls: "atom-app-graph-inspector-meta", text: `${node.kind} / ${node.id}` });
  if (node.description) container.createDiv({ cls: "atom-app-graph-inspector-desc", text: node.description });
  const appId = appIdFromNode(node.id, layout.edges);
  const app = registry?.get(appId);
  if (node.kind === "app" || node.kind === "action") {
    const actions = node.kind === "action"
      ? [registry?.findAction(node.id.slice("action:".length))].filter((action): action is AppActionTemplate => Boolean(action))
      : registry?.actions(appId) ?? [];
    if (actions.length) {
      container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "可用快捷指令" });
      const actionBar = container.createDiv({ cls: "atom-app-graph-action-list" });
      for (const action of actions) {
        actionBar.createEl("button", {
          cls: "atom-app-graph-action",
          text: action.label,
          attr: { type: "button", "data-action-id": action.id }
        }).addEventListener("click", () => options.onOpenAction?.(action.id, action.appId));
      }
      const selectedAction = actions.find((action) => `action:${action.id}` === node.id);
      if (selectedAction) renderActionWorkflowSummary(container, selectedAction, options.mode === "developer");
      renderActionEndpointSection(container, "输入", selectedAction?.inputs);
      renderActionEndpointSection(container, "输出", selectedAction?.outputs);
      if (selectedAction?.impactPath?.length) renderImpactPathSection(container, selectedAction.impactPath);
    }
  }
  const selectedAction = node.kind === "action" ? registry?.findAction(node.id.slice("action:".length)) ?? undefined : undefined;
  renderInspectorPackageContext(container, app, node, selectedAction);
  const relatedEdges = layout.edges.filter((edge) => edge.from === node.id || edge.to === node.id);
  const inbound = relatedEdges.filter((edge) => edge.to === node.id).length;
  const outbound = relatedEdges.filter((edge) => edge.from === node.id).length;
  const stats = container.createDiv({ cls: "atom-app-graph-inspector-stats" });
  stats.createDiv({ text: `In ${inbound}` });
  stats.createDiv({ text: `Out ${outbound}` });
  container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "Connections" });
  const list = container.createDiv({ cls: "atom-app-graph-inspector-list" });
  if (!relatedEdges.length) list.createDiv({ cls: "atom-empty-detail", text: "No graph edges." });
  for (const edge of relatedEdges) {
    const otherId = edge.from === node.id ? edge.to : edge.from;
    const other = layout.nodes.find((item) => item.id === otherId);
    list.createDiv({
      cls: "atom-app-graph-inspector-edge",
      text: `${edgeKindLabel(edge.kind, options.mode)}: ${other?.label ?? otherId}`
    });
  }
  const warningMatches = warnings.filter((warning) => warning.toLowerCase().includes(node.id.replace(/^[^:]+:/, "").toLowerCase()));
  if (warningMatches.length) {
    container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "Warnings" });
    const warningBox = container.createDiv({ cls: "atom-app-graph-warning-list" });
    for (const warning of warningMatches) warningBox.createDiv({ cls: "atom-warning", text: warning });
  }
}

function renderInspectorPackageContext(container: HTMLElement, app: AppPackageManifest | null | undefined, node: LayoutNode, selectedAction?: AppActionTemplate): void {
  if (!app) return;
  const templateRefs = selectedAction?.templateId
    ? [selectedAction.templateId, ...app.templates.filter((item) => item !== selectedAction.templateId)]
    : app.templates;
  if (templateRefs.length) {
    container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "相关模板" });
    const list = container.createDiv({ cls: "atom-app-graph-ref-list" });
    for (const template of templateRefs.slice(0, 4)) {
      list.createDiv({
        cls: `atom-app-graph-ref${selectedAction?.templateId === template ? " is-primary" : ""}`,
        text: template
      });
    }
  }
  const selectedPresetId = node.kind === "preset"
    ? node.id.slice("preset:".length)
    : selectedAction?.outputs?.find((endpoint) => endpoint.kind === "preset")?.id;
  if (app.prismPresets?.length) {
    container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "Prism 预设" });
    const list = container.createDiv({ cls: "atom-app-graph-ref-list" });
    for (const preset of app.prismPresets.slice(0, 4)) {
      list.createDiv({
        cls: `atom-app-graph-ref${selectedPresetId === preset.id ? " is-primary" : ""}`,
        text: preset.label
      });
    }
  }
  if (app.docs.length) {
    container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "文档入口" });
    const list = container.createDiv({ cls: "atom-app-graph-ref-list" });
    for (const doc of app.docs.slice(0, 4)) list.createDiv({ cls: "atom-app-graph-ref", text: doc });
  }
}

function appSearchText(app: AppPackageManifest, actions: AppActionTemplate[]): string {
  return [
    app.id,
    app.title,
    app.description,
    app.relationGraph,
    ...app.atomRefs,
    ...app.objectRefs,
    ...app.contracts,
    ...app.resources,
    ...app.views,
    ...app.templates,
    ...(app.prismPresets ?? []).flatMap((preset) => [preset.id, preset.label, preset.description]),
    ...app.docs,
    ...actions.flatMap((action) => [
      action.id,
      action.label,
      action.description,
      action.category,
      action.templateId ?? "",
      ...endpointSearchText(action.inputs),
      ...endpointSearchText(action.outputs),
      ...(action.impactPath ?? [])
    ])
  ].join(" ").toLowerCase();
}

interface AppOverviewGroup {
  id: string;
  label: string;
  detail: string;
  apps: AppPackageManifest[];
}

function groupedApps(apps: AppPackageManifest[]): AppOverviewGroup[] {
  const order = ["object", "finance", "activity", "system"];
  const groups = new Map<string, AppOverviewGroup>();
  for (const app of apps) {
    const meta = appGroupFor(app);
    const group = groups.get(meta.id) ?? { ...meta, apps: [] };
    group.apps.push(app);
    groups.set(meta.id, group);
  }
  return [...groups.values()]
    .sort((left, right) => {
      const leftIndex = order.indexOf(left.id);
      const rightIndex = order.indexOf(right.id);
      const normalizedLeft = leftIndex >= 0 ? leftIndex : order.length;
      const normalizedRight = rightIndex >= 0 ? rightIndex : order.length;
      return normalizedLeft - normalizedRight || left.label.localeCompare(right.label, "zh-CN");
    })
    .map((group) => ({
      ...group,
      apps: group.apps.sort((left, right) => left.title.localeCompare(right.title, "zh-CN"))
    }));
}

function appGroupFor(app: AppPackageManifest): Pick<AppOverviewGroup, "id" | "label" | "detail"> {
  const refs = new Set([...app.objectRefs, ...app.atomRefs, app.id]);
  if ([...refs].some((item) => ["person", "project", "task"].includes(item))) {
    return { id: "object", label: "对象与任务", detail: "创建身份对象、项目和任务页面。" };
  }
  if ([...refs].some((item) => ["wallet", "finance", "finance-suite", "living-cost", "bill"].includes(item))) {
    return { id: "finance", label: "财务与成本", detail: "记账、钱包、订阅和生活成本分析。" };
  }
  if ([...refs].some((item) => ["event", "diary", "activity"].includes(item))) {
    return { id: "activity", label: "活动与时间", detail: "事件流、日记画像、热力图和情绪趋势。" };
  }
  return { id: "system", label: "系统与扩展", detail: "契约、资源、视图和开发者扩展面。" };
}

function pruneAppGraph(graph: AppPackageGraph, focusAppId: string): AppPackageGraph {
  const appId = `app:${focusAppId}`;
  const allowed = new Set<string>([appId]);
  for (const edge of graph.edges) {
    if (edge.from === appId) allowed.add(edge.to);
    if (edge.to === appId) allowed.add(edge.from);
  }
  return {
    nodes: graph.nodes.filter((node) => allowed.has(node.id)),
    edges: graph.edges.filter((edge) => allowed.has(edge.from) && allowed.has(edge.to))
  };
}

function buildWorkflowGraph(registry: AppPackageRegistry, focusAppId: string): AppPackageGraph {
  const app = registry.get(focusAppId);
  if (!app) return { nodes: [], edges: [] };
  const nodes: AppPackageGraphNode[] = [{
    id: `app:${app.id}`,
    kind: "app",
    label: app.title,
    description: app.description
  }];
  const edges: AppPackageGraphEdge[] = [];
  const knownNodeIds = new Set(nodes.map((node) => node.id));
  const pushNode = (node: AppPackageGraphNode) => {
    if (knownNodeIds.has(node.id)) return;
    knownNodeIds.add(node.id);
    nodes.push(node);
  };
  const pushEdge = (from: string, to: string, kind: AppPackageGraphEdge["kind"], label: string) => {
    edges.push({ from, to, kind, label });
  };
  for (const atomRef of app.atomRefs) {
    const atom = registry.listAtoms().find((item) => item.id === atomRef);
    pushNode({
      id: `atom:${atomRef}`,
      kind: "atom",
      label: atom?.label ?? atomRef,
      description: atom?.description ?? `${atomRef} atom`
    });
    pushEdge(`atom:${atomRef}`, `app:${app.id}`, "references-atom", "source");
  }
  for (const objectRef of app.objectRefs) {
    const object = registry.listObjects().find((item) => item.id === objectRef);
    pushNode({
      id: `object:${objectRef}`,
      kind: "object",
      label: object?.label ?? objectRef,
      description: object?.description ?? `${objectRef} object`
    });
    pushEdge(`object:${objectRef}`, `app:${app.id}`, "references-object", "identity");
  }
  const actions = registry.actions(app.id);
  const outputRefs = new Set<string>();
  for (const action of actions) {
    pushNode({
      id: `action:${action.id}`,
      kind: "action",
      label: action.label,
      description: action.description
    });
    pushEdge(`app:${app.id}`, `action:${action.id}`, "offers-action", action.category);
    for (const input of resolveActionEndpoints(action.inputs, app)) {
      pushNode(input.node);
      pushEdge(input.node.id, `action:${action.id}`, "consumes", input.label);
    }
    for (const output of resolveActionEndpoints(action.outputs, app)) {
      outputRefs.add(output.node.id);
      pushNode(output.node);
      pushEdge(`action:${action.id}`, output.node.id, output.edgeKind, output.label);
    }
  }
  for (const view of app.views) {
    if (outputRefs.has(`view:${view}`)) continue;
    pushNode({ id: `view:${view}`, kind: "view", label: view, description: "Application view output." });
    pushEdge(`app:${app.id}`, `view:${view}`, "owns-view", "view");
  }
  for (const resource of app.resources) {
    if (outputRefs.has(`resource:${resource}`)) continue;
    pushNode({ id: `resource:${resource}`, kind: "resource", label: resource, description: "Projection-backed or runtime resource." });
    pushEdge(`app:${app.id}`, `resource:${resource}`, "owns-resource", "resource");
  }
  for (const template of app.templates) {
    if (outputRefs.has(`template:${template}`)) continue;
    pushNode({ id: `template:${template}`, kind: "template", label: template, description: "App-owned Markdown template." });
    pushEdge(`app:${app.id}`, `template:${template}`, "owns-template", "template");
  }
  for (const preset of app.prismPresets ?? []) {
    if (outputRefs.has(`preset:${preset.id}`)) continue;
    pushNode({ id: `preset:${preset.id}`, kind: "preset", label: preset.label, description: preset.description });
    pushEdge(`app:${app.id}`, `preset:${preset.id}`, "owns-preset", preset.schema);
  }
  return { nodes, edges };
}

function appIdFromNode(nodeId: string, edges: AppPackageGraphEdge[]): string {
  if (nodeId.startsWith("app:")) return nodeId.slice(4);
  const edge = edges.find((item) => item.to === nodeId && item.from.startsWith("app:"));
  if (edge) return edge.from.slice(4);
  const actionEdge = edges.find((item) => item.to === nodeId && item.from.startsWith("action:"));
  const appEdge = actionEdge ? edges.find((item) => item.to === actionEdge.from && item.from.startsWith("app:")) : undefined;
  return appEdge?.from.slice(4) ?? "";
}

function layoutGraph(graph: AppPackageGraph, warningByNode: Map<string, string>, compact: boolean): GraphLayout {
  const width = compact ? COMPACT_NODE_WIDTH : NODE_WIDTH;
  const height = compact ? COMPACT_NODE_HEIGHT : NODE_HEIGHT;
  const columns = new Map<number, AppPackageGraphNode[]>();
  for (const node of graph.nodes) {
    const layer = layerForKind(node.kind);
    columns.set(layer, [...(columns.get(layer) ?? []), node]);
  }
  const layoutNodes: LayoutNode[] = [];
  let maxHeight = 0;
  for (const [layer, rawNodes] of [...columns.entries()].sort((left, right) => left[0] - right[0])) {
    const nodes = rawNodes.sort(compareNodes);
    const x = PADDING + layer * (width + COLUMN_GAP);
    nodes.forEach((node, index) => {
      const y = PADDING + index * (height + ROW_GAP);
      maxHeight = Math.max(maxHeight, y + height + PADDING);
      layoutNodes.push({
        ...node,
        x,
        y,
        width,
        height,
        warning: warningByNode.get(node.id)
      });
    });
  }
  return {
    nodes: layoutNodes,
    edges: [...graph.edges].sort((left, right) => `${left.from}:${left.to}`.localeCompare(`${right.from}:${right.to}`)),
    width: PADDING * 2 + KIND_LAYERS.length * width + (KIND_LAYERS.length - 1) * COLUMN_GAP,
    height: Math.max(220, maxHeight)
  };
}

function appendSvg(parent: HTMLElement, tag: string): HTMLElement {
  if (typeof document !== "undefined" && typeof document.createElementNS === "function" && typeof parent.appendChild === "function") {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag) as unknown as HTMLElement;
    parent.appendChild(node);
    return node;
  }
  return parent.createEl(tag as keyof HTMLElementTagNameMap);
}

function connectedNodeIds(edges: AppPackageGraphEdge[], selectedId: string): Set<string> {
  const ids = new Set<string>(selectedId ? [selectedId] : []);
  for (const edge of edges) {
    if (edge.from === selectedId) ids.add(edge.to);
    if (edge.to === selectedId) ids.add(edge.from);
  }
  return ids;
}

function warningNodeIndex(warnings: string[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const warning of warnings) {
    const appId = warning.match(/^([^:]+):/)?.[1]?.trim().toLowerCase();
    if (appId) index.set(`app:${appId}`, warning);
  }
  return index;
}

function layerForKind(kind: AppPackageGraphNode["kind"]): number {
  const index = KIND_LAYERS.findIndex((layer) => layer.includes(kind));
  return index >= 0 ? index : KIND_LAYERS.length - 1;
}

function compareNodes(left: AppPackageGraphNode, right: AppPackageGraphNode): number {
  return left.kind.localeCompare(right.kind) || left.label.localeCompare(right.label, "zh-CN") || left.id.localeCompare(right.id);
}

function nodeKindLabel(kind: AppPackageGraphNode["kind"], mode: AppGraphRendererOptions["mode"]): string {
  if (mode === "developer") return kind;
  const labels: Record<AppPackageGraphNode["kind"], string> = {
    app: "应用",
    action: "快捷指令",
    atom: "原子",
    object: "对象",
    contract: "契约",
    resource: "资源",
    view: "视图",
    template: "模板",
    preset: "Prism 预设",
    script: "脚本",
    doc: "文档"
  };
  return labels[kind] ?? kind;
}

function edgeKindLabel(kind: AppPackageGraphEdge["kind"], mode: AppGraphRendererOptions["mode"]): string {
  if (mode === "developer") return kind;
  const labels: Record<AppPackageGraphEdge["kind"], string> = {
    "owns-contract": "拥有契约",
    "owns-resource": "产出资源",
    "owns-view": "提供视图",
    "owns-template": "提供模板",
    "owns-preset": "提供 Prism 预设",
    "owns-script": "提供脚本",
    documents: "文档",
    "references-atom": "引用原子",
    "references-object": "引用对象",
    consumes: "读取",
    "offers-action": "提供快捷指令",
    "generates-template": "使用模板",
    "uses-preset": "使用 Prism 预设",
    "renders-view": "打开视图",
    "backed-by-resource": "更新资源",
    "produces-object": "创建对象",
    "produces-atom": "写入原子"
  };
  return labels[kind] ?? kind;
}

function renderActionWorkflowSummary(container: HTMLElement, action: AppActionTemplate, includeIds: boolean): void {
  const summary = summarizeAppActionWorkflow(action, includeIds);
  container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "执行摘要" });
  const grid = container.createDiv({ cls: "atom-app-graph-workflow-summary" });
  renderWorkflowSummaryItem(grid, "指令类型", summary.categoryLabel);
  renderWorkflowSummaryItem(grid, "写入位置", summary.targetLabel);
  renderWorkflowSummaryItem(grid, "模板来源", summary.templateLabel);
}

function renderWorkflowSummaryItem(container: HTMLElement, label: string, value: string): void {
  const item = container.createDiv({ cls: "atom-app-graph-workflow-summary-item" });
  item.createDiv({ cls: "atom-app-graph-workflow-summary-label", text: label });
  item.createDiv({ cls: "atom-app-graph-workflow-summary-value", text: value });
}

function renderActionEndpointSection(container: HTMLElement, title: string, endpoints?: AppActionEndpoint[]): void {
  if (!endpoints?.length) return;
  container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: title });
  const list = container.createDiv({ cls: "atom-app-graph-ref-list" });
  for (const endpoint of endpoints) {
    list.createDiv({ cls: `atom-app-graph-ref kind-${endpoint.kind}`, text: appActionEndpointLabel(endpoint, true) });
  }
}

function renderImpactPathSection(container: HTMLElement, impactPath: string[]): void {
  container.createDiv({ cls: "atom-app-graph-inspector-section-title", text: "影响路径" });
  const path = container.createDiv({ cls: "atom-app-graph-impact-path" });
  for (const item of impactPath) path.createDiv({ cls: "atom-app-graph-impact-step", text: item });
}

function resolveActionEndpoints(
  endpoints: AppActionEndpoint[] | undefined,
  app: AppPackageManifest
): Array<{ node: AppPackageGraphNode; edgeKind: AppPackageGraphEdge["kind"]; label: string }> {
  const resolved: Array<{ node: AppPackageGraphNode; edgeKind: AppPackageGraphEdge["kind"]; label: string }> = [];
  const seen = new Set<string>();
  for (const endpoint of endpoints ?? []) {
    const node = endpointNode(endpoint, app);
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    resolved.push({
      node,
      edgeKind: endpoint.kind === "view"
        ? "renders-view"
        : endpoint.kind === "resource"
          ? "backed-by-resource"
          : endpoint.kind === "template"
            ? "generates-template"
            : endpoint.kind === "preset"
              ? "uses-preset"
            : endpoint.kind === "object"
              ? "produces-object"
              : "produces-atom",
      label: appActionEndpointLabel(endpoint, true)
    });
  }
  return resolved;
}

function endpointNode(endpoint: AppActionEndpoint, app: AppPackageManifest): AppPackageGraphNode {
  switch (endpoint.kind) {
    case "atom":
      return { id: `atom:${endpoint.id}`, kind: "atom", label: endpoint.label ?? endpoint.id, description: endpoint.label ?? `${endpoint.id} atom` };
    case "object":
      return { id: `object:${endpoint.id}`, kind: "object", label: endpoint.label ?? endpoint.id, description: endpoint.label ?? `${endpoint.id} object` };
    case "extension":
      return { id: `contract:${endpoint.id}`, kind: "contract", label: endpoint.label ?? endpoint.id, description: endpoint.label ?? `${endpoint.id} extension` };
    case "resource":
      return { id: `resource:${endpoint.id}`, kind: "resource", label: endpoint.label ?? endpoint.id, description: endpoint.label ?? `${endpoint.id} resource` };
    case "template":
      return { id: `template:${templateNodeId(endpoint.id)}`, kind: "template", label: endpoint.label ?? templateNodeId(endpoint.id), description: endpoint.label ?? `${endpoint.id} template` };
    case "view":
      return {
        id: `view:${endpoint.id}`,
        kind: "view",
        label: endpoint.label ?? endpoint.id,
        description: app.views.includes(endpoint.id) ? endpoint.label ?? `${endpoint.id} view` : `${endpoint.label ?? endpoint.id} (not registered in manifest)`
      };
    case "preset":
      return {
        id: `preset:${endpoint.id}`,
        kind: "preset",
        label: endpoint.label ?? endpoint.id,
        description: app.prismPresets?.some((preset) => preset.id === endpoint.id)
          ? endpoint.label ?? `${endpoint.id} Prism preset`
          : `${endpoint.label ?? endpoint.id} (not registered in manifest)`
      };
  }
}

function endpointSearchText(endpoints?: AppActionEndpoint[]): string[] {
  return (endpoints ?? []).flatMap((endpoint) => [endpoint.kind, endpoint.id, endpoint.label ?? ""]).filter(Boolean);
}

function templateNodeId(templateId: string): string {
  return templateId.includes(":") ? templateId.split(":").slice(1).join(":") : templateId;
}
