import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  APP_GRAPH_COMPACT_NODE_WIDTH,
  appGraphSearchText,
  appGraphWarningNodeIndex,
  appIdFromGraphNode,
  buildAppWorkflowGraph,
  connectedAppGraphNodeIds,
  groupAppGraphOverviewApps,
  layoutAppGraph,
  pruneAppGraph
} from "../src/apps/app-graph-model";
import {
  createDefaultAppPackageRegistry,
  type AppPackageGraph,
  type AppPackageManifest
} from "../src/apps/app-registry";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import { createDefaultAtomRegistry, createDefaultObjectRegistry } from "../src/parser/registries";

describe("app graph model", () => {
  it("indexes app metadata, actions, endpoints, and Prism presets for overview search", () => {
    const registry = defaultRegistry();
    const finance = registry.get("finance");
    assert.ok(finance);

    const text = appGraphSearchText(finance, registry.actions(finance.id));

    assert.match(text, /finance\.prism-expense-tags/);
    assert.match(text, /支出标签排行/);
    assert.match(text, /preset/);
  });

  it("groups overview apps by domain before rendering cards", () => {
    const groups = groupAppGraphOverviewApps([
      manifest("system-tools", "System Tools", { resources: ["diagnostics"] }),
      manifest("money", "Money", { atomRefs: ["bill"] }),
      manifest("timeline", "Timeline", { atomRefs: ["event"] }),
      manifest("people", "People", { objectRefs: ["person"] })
    ]);

    assert.deepEqual(groups.map((group) => group.id), ["object", "finance", "activity", "system"]);
    assert.deepEqual(groups.map((group) => group.apps[0]?.id), ["people", "money", "timeline", "system-tools"]);
  });

  it("builds workflow graph model and resolves inspector app context", () => {
    const registry = defaultRegistry();
    const graph = buildAppWorkflowGraph(registry, "finance");
    const nodeIds = new Set(graph.nodes.map((node) => node.id));

    assert.ok(nodeIds.has("app:finance"));
    assert.ok(nodeIds.has("action:finance.prism-expense-tags"));
    assert.ok(nodeIds.has("preset:finance.prism-expense-tags"));
    assert.ok(graph.edges.some((edge) =>
      edge.from === "action:finance.prism-expense-tags"
      && edge.to === "preset:finance.prism-expense-tags"
      && edge.kind === "uses-preset"
    ));

    const warningByNode = appGraphWarningNodeIndex(["finance: invalid fixture"]);
    const layout = layoutAppGraph(graph, warningByNode, true);
    const appNode = layout.nodes.find((node) => node.id === "app:finance");
    assert.equal(appNode?.width, APP_GRAPH_COMPACT_NODE_WIDTH);
    assert.equal(appNode?.warning, "finance: invalid fixture");
    assert.equal(appIdFromGraphNode("preset:finance.prism-expense-tags", layout.edges), "finance");
    assert.ok(connectedAppGraphNodeIds(layout.edges, "app:finance").has("action:finance.prism-expense-tags"));
  });

  it("prunes full graphs to nodes directly connected to the focused app", () => {
    const graph: AppPackageGraph = {
      nodes: [
        { id: "app:alpha", kind: "app", label: "Alpha" },
        { id: "atom:bill", kind: "atom", label: "Bill" },
        { id: "view:alpha", kind: "view", label: "Alpha View" },
        { id: "app:beta", kind: "app", label: "Beta" },
        { id: "view:beta", kind: "view", label: "Beta View" }
      ],
      edges: [
        { from: "atom:bill", to: "app:alpha", kind: "references-atom", label: "source" },
        { from: "app:alpha", to: "view:alpha", kind: "owns-view", label: "view" },
        { from: "app:beta", to: "view:beta", kind: "owns-view", label: "view" }
      ]
    };

    const pruned = pruneAppGraph(graph, "alpha");

    assert.deepEqual(pruned.nodes.map((node) => node.id).sort(), ["app:alpha", "atom:bill", "view:alpha"]);
    assert.equal(pruned.edges.length, 2);
  });
});

function defaultRegistry() {
  return createDefaultAppPackageRegistry({
    atomTypes: createDefaultAtomRegistry().list(),
    objectTypes: createDefaultObjectRegistry().list(),
    contracts: createDefaultApplicationContractRegistry().list()
  });
}

function manifest(id: string, title: string, overrides: Partial<AppPackageManifest> = {}): AppPackageManifest {
  return {
    id,
    title,
    version: "1",
    description: `${title} fixture.`,
    atomRefs: [],
    objectRefs: [],
    contracts: [],
    consumes: [],
    resources: [],
    views: [],
    templates: [],
    actions: [],
    docs: [],
    relationGraph: title,
    ...overrides
  };
}
