import type { AppActionEndpoint, AppActionTemplate } from "./app-actions";
import { appActionEndpointLabel } from "./app-action-workflow";
import type {
  AppPackageGraph,
  AppPackageGraphEdge,
  AppPackageGraphNode,
  AppPackageManifest,
  AppPackageRegistry
} from "./app-registry";

export interface AppGraphLayoutNode extends AppPackageGraphNode {
  x: number;
  y: number;
  width: number;
  height: number;
  warning?: string;
}

export interface AppGraphLayout {
  nodes: AppGraphLayoutNode[];
  edges: AppPackageGraphEdge[];
  width: number;
  height: number;
}

export interface AppOverviewGroup {
  id: string;
  label: string;
  detail: string;
  apps: AppPackageManifest[];
}

export const APP_GRAPH_NODE_WIDTH = 168;
export const APP_GRAPH_NODE_HEIGHT = 70;
export const APP_GRAPH_COMPACT_NODE_WIDTH = 148;
export const APP_GRAPH_COMPACT_NODE_HEIGHT = 62;
export const APP_GRAPH_COLUMN_GAP = 72;
export const APP_GRAPH_ROW_GAP = 18;
export const APP_GRAPH_PADDING = 18;

export const APP_GRAPH_KIND_LAYERS: Array<AppPackageGraphNode["kind"][]> = [
  ["atom", "object"],
  ["app"],
  ["action", "contract", "resource"],
  ["view", "template", "preset"],
  ["script", "doc"]
];

export const APP_GRAPH_LAYER_LABELS = ["来源", "应用", "能力", "展示", "支撑"];

export function appGraphSearchText(app: AppPackageManifest, actions: AppActionTemplate[]): string {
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

export function groupAppGraphOverviewApps(apps: AppPackageManifest[]): AppOverviewGroup[] {
  const order = ["object", "finance", "activity", "system"];
  const groups = new Map<string, AppOverviewGroup>();
  for (const app of apps) {
    const meta = appGraphGroupFor(app);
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

export function pruneAppGraph(graph: AppPackageGraph, focusAppId: string): AppPackageGraph {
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

export function buildAppWorkflowGraph(registry: AppPackageRegistry, focusAppId: string): AppPackageGraph {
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

export function appIdFromGraphNode(nodeId: string, edges: AppPackageGraphEdge[]): string {
  if (nodeId.startsWith("app:")) return nodeId.slice(4);
  const edge = edges.find((item) => item.to === nodeId && item.from.startsWith("app:"));
  if (edge) return edge.from.slice(4);
  const actionEdge = edges.find((item) => item.to === nodeId && item.from.startsWith("action:"));
  const appEdge = actionEdge ? edges.find((item) => item.to === actionEdge.from && item.from.startsWith("app:")) : undefined;
  return appEdge?.from.slice(4) ?? "";
}

export function layoutAppGraph(graph: AppPackageGraph, warningByNode: Map<string, string>, compact: boolean): AppGraphLayout {
  const width = compact ? APP_GRAPH_COMPACT_NODE_WIDTH : APP_GRAPH_NODE_WIDTH;
  const height = compact ? APP_GRAPH_COMPACT_NODE_HEIGHT : APP_GRAPH_NODE_HEIGHT;
  const columns = new Map<number, AppPackageGraphNode[]>();
  for (const node of graph.nodes) {
    const layer = nodeKindLayer(node.kind);
    columns.set(layer, [...(columns.get(layer) ?? []), node]);
  }
  const layoutNodes: AppGraphLayoutNode[] = [];
  let maxHeight = 0;
  for (const [layer, rawNodes] of [...columns.entries()].sort((left, right) => left[0] - right[0])) {
    const nodes = rawNodes.sort(compareGraphNodes);
    const x = APP_GRAPH_PADDING + layer * (width + APP_GRAPH_COLUMN_GAP);
    nodes.forEach((node, index) => {
      const y = APP_GRAPH_PADDING + index * (height + APP_GRAPH_ROW_GAP);
      maxHeight = Math.max(maxHeight, y + height + APP_GRAPH_PADDING);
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
    width: APP_GRAPH_PADDING * 2 + APP_GRAPH_KIND_LAYERS.length * width + (APP_GRAPH_KIND_LAYERS.length - 1) * APP_GRAPH_COLUMN_GAP,
    height: Math.max(220, maxHeight)
  };
}

export function connectedAppGraphNodeIds(edges: AppPackageGraphEdge[], selectedId: string): Set<string> {
  const ids = new Set<string>(selectedId ? [selectedId] : []);
  for (const edge of edges) {
    if (edge.from === selectedId) ids.add(edge.to);
    if (edge.to === selectedId) ids.add(edge.from);
  }
  return ids;
}

export function appGraphWarningNodeIndex(warnings: string[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const warning of warnings) {
    const appId = warning.match(/^([^:]+):/)?.[1]?.trim().toLowerCase();
    if (appId) index.set(`app:${appId}`, warning);
  }
  return index;
}

export function nodeKindLayer(kind: AppPackageGraphNode["kind"]): number {
  const index = APP_GRAPH_KIND_LAYERS.findIndex((layer) => layer.includes(kind));
  return index >= 0 ? index : APP_GRAPH_KIND_LAYERS.length - 1;
}

function appGraphGroupFor(app: AppPackageManifest): Pick<AppOverviewGroup, "id" | "label" | "detail"> {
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

function compareGraphNodes(left: AppPackageGraphNode, right: AppPackageGraphNode): number {
  return left.kind.localeCompare(right.kind) || left.label.localeCompare(right.label, "zh-CN") || left.id.localeCompare(right.id);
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
