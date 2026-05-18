import type {
  AppPackageGraph,
  AppPackageGraphEdge,
  AppPackageGraphNode,
  AppPackageRegistry
} from "./app-registry";
import { appActionsForApp, getDefaultAppActionTemplates } from "./app-actions";

export interface AppGraphRendererOptions {
  title?: string;
  detail?: string;
  compact?: boolean;
  mode?: "simple" | "advanced" | "developer";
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
  ["view", "template"],
  ["script", "doc"]
];

const LAYER_LABELS = ["Source", "Application", "Capability", "Surface", "Support"];

export function renderAppGraphOverview(container: HTMLElement, registry: AppPackageRegistry, options: AppGraphRendererOptions = {}): void {
  const apps = registry.list();
  const diagnostics = registry.diagnostics();
  const mode = options.mode ?? "simple";
  const shell = container.createDiv({ cls: `lifeos-app-overview ${options.compact ? "is-compact" : "is-full"}` });
  const header = shell.createDiv({ cls: "lifeos-app-overview-header" });
  const titleWrap = header.createDiv();
  titleWrap.createDiv({ cls: "lifeos-app-overview-title", text: options.title ?? "Application package overview" });
  titleWrap.createDiv({
    cls: "lifeos-app-overview-detail",
    text: options.detail ?? "One card per app package. Click a card to open the focused graph."
  });
  const metrics = header.createDiv({ cls: "lifeos-app-overview-metrics" });
  renderGraphMetric(metrics, "apps", diagnostics.appCount);
  if (mode === "developer") {
    renderGraphMetric(metrics, "atoms", diagnostics.atomDefinitionCount);
    renderGraphMetric(metrics, "objects", diagnostics.objectDefinitionCount);
  } else {
    renderGraphMetric(metrics, "actions", getDefaultAppActionTemplates().length);
  }
  renderGraphMetric(metrics, "warnings", diagnostics.warningCount);

  const toolbar = shell.createDiv({ cls: "lifeos-app-overview-toolbar" });
  const filter = toolbar.createEl("input", {
    attr: {
      type: "search",
      placeholder: "Filter apps"
    }
  });
  const list = shell.createDiv({ cls: "lifeos-app-overview-grid" });
  const state = { query: "" };
  const render = () => {
    list.empty();
    const query = state.query.trim().toLowerCase();
    const visible = apps.filter((app) => appSearchText(app).includes(query));
    if (!visible.length) {
      renderGraphEmptyState(list, "No matching app packages", "Try another app name, id, or surface keyword.");
      return;
    }
    for (const app of visible) {
      const appDiagnostics = registry.diagnostics(app.id);
      const row = list.createEl("div", {
        cls: `lifeos-app-overview-row${appDiagnostics.warningCount ? " has-warning" : ""}`,
        attr: {
          "data-app-id": app.id
        }
      });
      const main = row.createDiv({ cls: "lifeos-app-overview-main" });
      const titleLine = main.createDiv({ cls: "lifeos-app-overview-title-line" });
      titleLine.createDiv({ cls: "lifeos-app-overview-app-title", text: app.title });
      if (mode === "developer") titleLine.createDiv({ cls: "lifeos-app-overview-app-id", text: app.id });
      main.createDiv({
        cls: "lifeos-app-overview-summary",
        text: mode === "developer"
          ? `${app.atomRefs.length} atoms · ${app.objectRefs.length} objects · ${app.contracts.length} contracts · ${app.resources.length} resources · ${app.views.length} views`
          : app.description
      });
      if (mode !== "simple") main.createDiv({ cls: "lifeos-app-overview-relation", text: app.relationGraph });
      const actions = appActionsForApp(app.id);
      if (actions.length) {
        const actionBar = main.createDiv({ cls: "lifeos-app-overview-actions" });
        for (const action of actions.slice(0, 3)) {
          actionBar.createEl("button", {
            cls: "lifeos-app-overview-action",
            text: action.label,
            attr: { type: "button", "data-action-id": action.id }
          }).addEventListener("click", () => options.onOpenAction?.(action.id, app.id));
        }
      }
      if (appDiagnostics.warningCount) {
        main.createDiv({ cls: "lifeos-app-overview-warning", text: appDiagnostics.warnings[0] ?? `${appDiagnostics.warningCount} warnings` });
      }
      if (options.onOpenApp) {
        row.createEl("button", {
          cls: "lifeos-app-overview-open",
          text: "Open graph",
          attr: {
            type: "button",
            "data-open-app": app.id
          }
        }).addEventListener("click", () => options.onOpenApp?.(app.id));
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
    renderGraphEmptyState(container, "No app packages registered");
    return;
  }
  const focusAppId = options.focusAppId ?? options.selectedId?.replace(/^app:/, "") ?? apps[0].id;
  const mode = options.mode ?? "simple";
  const shell = container.createDiv({ cls: `lifeos-app-graph ${options.compact ? "is-compact" : "is-full"}` });
  const header = shell.createDiv({ cls: "lifeos-app-graph-header" });
  const titleWrap = header.createDiv();
  titleWrap.createDiv({ cls: "lifeos-app-graph-title", text: options.title ?? "App graph explorer" });
  titleWrap.createDiv({
    cls: "lifeos-app-graph-detail",
    text: options.detail ?? "Pick one app. The graph stays inside that app's local contract surface."
  });
  const metrics = header.createDiv({ cls: "lifeos-app-graph-metrics" });
  renderGraphMetric(metrics, "apps", apps.length);
  if (mode === "developer") {
    renderGraphMetric(metrics, "atoms", registry.listAtoms().length);
    renderGraphMetric(metrics, "objects", registry.listObjects().length);
  } else {
    renderGraphMetric(metrics, "actions", getDefaultAppActionTemplates().length);
  }
  renderGraphMetric(metrics, "warnings", registry.diagnostics(focusAppId).warningCount);

  const toolbar = shell.createDiv({ cls: "lifeos-app-graph-toolbar" });
  const selectorWrap = toolbar.createDiv({ cls: "lifeos-app-graph-selector" });
  selectorWrap.createDiv({ cls: "lifeos-app-graph-selector-label", text: "Application" });
  const select = selectorWrap.createEl("select", { attr: { "aria-label": "Focus app" } });
  for (const app of apps) {
    select.createEl("option", {
      text: mode === "developer" ? `${app.title} (${app.id})` : app.title,
      attr: { value: app.id }
    });
  }
  select.value = focusAppId;

  const info = toolbar.createDiv({ cls: "lifeos-app-graph-toolbar-info" });
  const selectedApp = apps.find((app) => app.id === focusAppId) ?? apps[0];
  info.createDiv({ cls: "lifeos-app-graph-toolbar-title", text: selectedApp.title });
  info.createDiv({ cls: "lifeos-app-graph-toolbar-detail", text: selectedApp.relationGraph });

  const workbench = shell.createDiv({ cls: "lifeos-app-graph-workbench" });
  const stage = workbench.createDiv({ cls: "lifeos-app-graph-stage" });
  const inspector = workbench.createDiv({ cls: "lifeos-app-graph-inspector" });
  const state = { focusAppId, selectedId: options.selectedId ?? `app:${focusAppId}` };

  const render = () => {
    stage.empty();
    inspector.empty();
    const graph = mode === "simple" ? buildCapabilityGraph(registry, state.focusAppId) : pruneAppGraph(registry.graph(state.focusAppId), state.focusAppId);
    const diagnostics = registry.diagnostics(state.focusAppId);
    const warningByNode = warningNodeIndex(diagnostics.warnings);
    const layout = layoutGraph(graph, warningByNode, options.compact === true);
    renderGraphStage(stage, layout, state.selectedId, (id) => {
      state.selectedId = id;
      render();
    });
    renderGraphInspector(inspector, layout, state.selectedId, diagnostics.warnings, { ...options, mode });
  };

  select.addEventListener("change", () => {
    state.focusAppId = select.value;
    state.selectedId = `app:${state.focusAppId}`;
    const currentApp = apps.find((app) => app.id === state.focusAppId) ?? apps[0];
    info.empty();
    info.createDiv({ cls: "lifeos-app-graph-toolbar-title", text: currentApp.title });
    info.createDiv({ cls: "lifeos-app-graph-toolbar-detail", text: currentApp.relationGraph });
    render();
  });

  render();
}

function renderGraphMetric(container: HTMLElement, label: string, value: number): void {
  const item = container.createDiv({ cls: "lifeos-app-graph-metric" });
  item.createDiv({ cls: "lifeos-app-graph-metric-value", text: String(value) });
  item.createDiv({ cls: "lifeos-app-graph-metric-label", text: label });
}

function renderGraphEmptyState(container: HTMLElement, title: string, detail?: string): void {
  const empty = container.createDiv({ cls: "lifeos-empty-state" });
  empty.createDiv({ cls: "lifeos-empty-title", text: title });
  if (detail) empty.createDiv({ cls: "lifeos-empty-detail", text: detail });
}

function renderGraphStage(container: HTMLElement, layout: GraphLayout, selectedId: string, onSelect: (id: string) => void): void {
  const selected = connectedNodeIds(layout.edges, selectedId);
  const lanes = container.createDiv({ cls: "lifeos-app-graph-lanes" });
  lanes.style.width = `${layout.width}px`;
  lanes.style.height = `${layout.height}px`;
  for (let index = 0; index < KIND_LAYERS.length; index += 1) {
    if (!layout.nodes.some((node) => layerForKind(node.kind) === index)) continue;
    const lane = lanes.createDiv({ cls: "lifeos-app-graph-lane" });
    lane.style.left = `${PADDING + index * ((layout.nodes[0]?.width ?? NODE_WIDTH) + COLUMN_GAP)}px`;
    lane.style.width = `${layout.nodes[0]?.width ?? NODE_WIDTH}px`;
    lane.style.height = `${layout.height}px`;
    lane.createDiv({ cls: "lifeos-app-graph-lane-label", text: LAYER_LABELS[index] ?? "Layer" });
  }
  const svg = appendSvg(container, "svg");
  svg.addClass?.("lifeos-app-graph-svg");
  svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "LifeOS application package graph");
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
    path.setAttribute("class", `lifeos-app-graph-edge ${edge.kind}${active ? " is-active" : ""}`);
    path.setAttribute("data-from", edge.from);
    path.setAttribute("data-to", edge.to);
  }

  const nodes = container.createDiv({ cls: "lifeos-app-graph-nodes" });
  nodes.style.width = `${layout.width}px`;
  nodes.style.height = `${layout.height}px`;
  for (const node of layout.nodes) {
    const active = selected.has(node.id);
    const button = nodes.createEl("button", {
      cls: `lifeos-app-graph-node kind-${node.kind}${node.id === selectedId ? " is-selected" : ""}${active ? " is-connected" : ""}${node.warning ? " has-warning" : ""}`,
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
    button.createDiv({ cls: "lifeos-app-graph-node-kind", text: nodeKindLabel(node.kind) });
    button.createDiv({ cls: "lifeos-app-graph-node-label", text: node.label });
    if (node.description) button.createDiv({ cls: "lifeos-app-graph-node-desc", text: node.description });
    if (node.warning) button.createDiv({ cls: "lifeos-app-graph-node-warning", text: "warning" });
    button.addEventListener("click", () => onSelect(node.id));
  }
}

function renderGraphInspector(container: HTMLElement, layout: GraphLayout, selectedId: string, warnings: string[], options: AppGraphRendererOptions = {}): void {
  const node = layout.nodes.find((item) => item.id === selectedId) ?? layout.nodes[0];
  if (!node) {
    container.createDiv({ cls: "lifeos-empty-detail", text: "No app graph nodes." });
    return;
  }
  container.createDiv({ cls: "lifeos-app-graph-inspector-title", text: node.label });
  if (options.mode === "developer") container.createDiv({ cls: "lifeos-app-graph-inspector-meta", text: `${node.kind} / ${node.id}` });
  if (node.description) container.createDiv({ cls: "lifeos-app-graph-inspector-desc", text: node.description });
  if (node.kind === "app" || node.kind === "action") {
    const appId = appIdFromNode(node.id, layout.edges);
    const actions = node.kind === "action"
      ? getDefaultAppActionTemplates().filter((action) => `action:${action.id}` === node.id)
      : appActionsForApp(appId);
    if (actions.length) {
      container.createDiv({ cls: "lifeos-app-graph-inspector-section-title", text: "可用动作" });
      const actionBar = container.createDiv({ cls: "lifeos-app-graph-action-list" });
      for (const action of actions) {
        actionBar.createEl("button", {
          cls: "lifeos-app-graph-action",
          text: action.label,
          attr: { type: "button", "data-action-id": action.id }
        }).addEventListener("click", () => options.onOpenAction?.(action.id, action.appId));
      }
    }
  }
  const relatedEdges = layout.edges.filter((edge) => edge.from === node.id || edge.to === node.id);
  const inbound = relatedEdges.filter((edge) => edge.to === node.id).length;
  const outbound = relatedEdges.filter((edge) => edge.from === node.id).length;
  const stats = container.createDiv({ cls: "lifeos-app-graph-inspector-stats" });
  stats.createDiv({ text: `In ${inbound}` });
  stats.createDiv({ text: `Out ${outbound}` });
  container.createDiv({ cls: "lifeos-app-graph-inspector-section-title", text: "Connections" });
  const list = container.createDiv({ cls: "lifeos-app-graph-inspector-list" });
  if (!relatedEdges.length) list.createDiv({ cls: "lifeos-empty-detail", text: "No graph edges." });
  for (const edge of relatedEdges) {
    const otherId = edge.from === node.id ? edge.to : edge.from;
    const other = layout.nodes.find((item) => item.id === otherId);
    list.createDiv({
      cls: "lifeos-app-graph-inspector-edge",
      text: `${edge.kind}: ${other?.label ?? otherId}`
    });
  }
  const warningMatches = warnings.filter((warning) => warning.toLowerCase().includes(node.id.replace(/^[^:]+:/, "").toLowerCase()));
  if (warningMatches.length) {
    container.createDiv({ cls: "lifeos-app-graph-inspector-section-title", text: "Warnings" });
    const warningBox = container.createDiv({ cls: "lifeos-app-graph-warning-list" });
    for (const warning of warningMatches) warningBox.createDiv({ cls: "lifeos-warning", text: warning });
  }
}

function appSearchText(app: { id: string; title: string; description: string; relationGraph: string; atomRefs: string[]; objectRefs: string[]; contracts: string[]; resources: string[]; views: string[]; templates: string[]; docs: string[] }): string {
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
    ...app.docs
  ].join(" ").toLowerCase();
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

function buildCapabilityGraph(registry: AppPackageRegistry, focusAppId: string): AppPackageGraph {
  const app = registry.get(focusAppId);
  if (!app) return { nodes: [], edges: [] };
  const nodes: AppPackageGraphNode[] = [{
    id: `app:${app.id}`,
    kind: "app",
    label: app.title,
    description: app.description
  }];
  const edges: AppPackageGraphEdge[] = [];
  for (const action of appActionsForApp(app.id)) {
    nodes.push({
      id: `action:${action.id}`,
      kind: "action",
      label: action.label,
      description: action.description
    });
    edges.push({
      from: `app:${app.id}`,
      to: `action:${action.id}`,
      kind: "offers-action",
      label: action.category
    });
  }
  return { nodes, edges };
}

function appIdFromNode(nodeId: string, edges: AppPackageGraphEdge[]): string {
  if (nodeId.startsWith("app:")) return nodeId.slice(4);
  const edge = edges.find((item) => item.to === nodeId && item.from.startsWith("app:"));
  return edge?.from.slice(4) ?? "";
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

function nodeKindLabel(kind: AppPackageGraphNode["kind"]): string {
  const labels: Record<AppPackageGraphNode["kind"], string> = {
    app: "app",
    action: "action",
    atom: "atom",
    object: "object",
    contract: "contract",
    resource: "resource",
    view: "view",
    template: "template",
    script: "script",
    doc: "doc"
  };
  return labels[kind] ?? kind;
}
