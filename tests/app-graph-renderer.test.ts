import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AppPackageRegistry,
  createDefaultAppPackageRegistry,
  type AppPackageManifest
} from "../src/apps/app-registry";
import type { AppActionTemplate } from "../src/apps/app-actions";
import { renderAppGraphExplorer, renderAppGraphOverview } from "../src/apps/app-graph-renderer";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import { createDefaultAtomRegistry, createDefaultObjectRegistry } from "../src/parser/registries";
import { FakeElement, findByAttr, findByTag } from "./test-utils";

describe("app graph renderer", () => {
  it("renders app overview cards and opens the selected app", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });
    const host = new FakeElement("div");
    let opened = "";

    renderAppGraphOverview(host as never, registry, {
      compact: true,
      onOpenApp: (appId) => {
        opened = appId;
      }
    });

    assert.match(host.text(), /atom-app-overview/);
    assert.match(host.text(), /对象与任务|财务与成本|活动与时间/);
    assert.match(host.text(), /data-app-id/);
    assert.match(host.text(), /atom-app-overview-row/);
    assert.match(host.text(), /wallet/);
    assert.match(host.text(), /新建钱包/);

    const walletButton = findByAttr(host, "data-open-app", "wallet");
    assert.ok(walletButton);
    walletButton.click();
    assert.equal(opened, "wallet");
  });

  it("renders a focused graph for one app and updates the inspector on click", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });
    const host = new FakeElement("div");

    renderAppGraphExplorer(host as never, registry, { focusAppId: "wallet", selectedId: "app:wallet", mode: "workflow" });

    assert.match(host.text(), /atom-app-graph-workbench/);
    assert.match(host.text(), /atom-app-graph-lanes/);
    assert.match(host.text(), /来源/);
    assert.match(host.text(), /原子/);
    assert.match(host.text(), /快捷指令/);
    assert.match(host.text(), /walletSummary/);
    assert.match(host.text(), /相关模板/);
    assert.match(host.text(), /文档入口/);

    const actionNode = findByAttr(host, "data-node-id", "action:wallet.bill");
    assert.ok(actionNode);
    actionNode.click();
    assert.match(host.text(), /执行摘要/);
    assert.match(host.text(), /写入事实/);
    assert.match(host.text(), /当前光标/);
    assert.match(host.text(), /wallet:wallet.bill.minimal/);
    assert.match(host.text(), /输入/);
    assert.match(host.text(), /输出/);

    const billNode = findByAttr(host, "data-node-id", "atom:bill");
    assert.ok(billNode);
    billNode.click();

    assert.match(host.text(), /账单原子/);
    assert.match(host.text(), /引用原子/);
    assert.match(host.text(), /写入原子/);
    assert.match(host.text(), /In \d/);
    assert.match(host.text(), /Out \d/);
  });

  it("renders the default graph as a workflow map with sources, actions, and outputs", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });
    const host = new FakeElement("div");
    let opened = "";

    renderAppGraphExplorer(host as never, registry, {
      focusAppId: "living-cost",
      selectedId: "app:living-cost",
      onOpenAction: (actionId) => {
        opened = actionId;
      }
    });

    assert.match(host.text(), /来源/);
    assert.match(host.text(), /应用/);
    assert.match(host.text(), /展示/);
    assert.match(host.text(), /记录订阅\/生活成本/);
    assert.match(host.text(), /bill/);
    assert.match(host.text(), /livingCostSummary/);
    assert.match(host.text(), /living-cost.main/);
    assert.doesNotMatch(host.text(), /contract:living-cost/);
    const actionButton = findByAttr(host, "data-action-id", "living-cost.record");
    assert.ok(actionButton);
    actionButton.click();
    assert.equal(opened, "living-cost.record");
  });

  it("searches by action metadata in the overview", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });
    const host = new FakeElement("div");

    renderAppGraphOverview(host as never, registry, { compact: true });
    const search = findByTag(host, "input");
    assert.ok(search);
    search.value = "情绪";
    search.dispatch("input");

    assert.match(host.text(), /情绪趋势|emotion/);
  });

  it("shows app-owned Prism presets and their action provenance in the workflow graph", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });
    const host = new FakeElement("div");

    renderAppGraphExplorer(host as never, registry, {
      focusAppId: "finance",
      selectedId: "action:finance.prism-expense-tags"
    });

    assert.match(host.text(), /Prism 预设/);
    assert.match(host.text(), /支出标签排行/);
    assert.match(host.text(), /使用 Prism 预设/);
    assert.ok(findByAttr(host, "data-node-id", "preset:finance.prism-expense-tags"));
  });

  it("surfaces Prism preset ownership in the ordinary app overview", () => {
    const registry = createDefaultAppPackageRegistry({
      atomTypes: createDefaultAtomRegistry().list(),
      objectTypes: createDefaultObjectRegistry().list(),
      contracts: createDefaultApplicationContractRegistry().list()
    });
    const host = new FakeElement("div");

    renderAppGraphOverview(host as never, registry, { compact: true, mode: "simple" });

    assert.match(host.text(), /Prism 预设/);
    assert.match(host.text(), /支出标签排行/);
    assert.match(host.text(), /活动关联页面排行/);
  });

  it("renders actions registered through the app package registry", () => {
    const registry = new AppPackageRegistry();
    const manifest: AppPackageManifest = {
      id: "custom-app",
      title: "Custom App",
      version: "1",
      description: "Custom package-owned action fixture.",
      atomRefs: [],
      objectRefs: [],
      contracts: [],
      consumes: [],
      resources: [],
      views: [],
      templates: [],
      actions: ["custom.open"],
      docs: [],
      relationGraph: "custom"
    };
    const action: AppActionTemplate = {
      id: "custom.open",
      appId: "custom-app",
      category: "view",
      mode: "simple",
      label: "Open Custom Surface",
      description: "A package-owned custom action.",
      target: "editor",
      fields: [],
      render: () => "custom"
    };
    registry.registerPackage(manifest);
    registry.registerActions("custom-app", [action]);
    const host = new FakeElement("div");

    renderAppGraphOverview(host as never, registry, { compact: true });

    assert.match(host.text(), /Open Custom Surface/);
    assert.equal(registry.diagnostics("custom-app").warningCount, 0);
  });

  it("surfaces diagnostics warnings on invalid app nodes", () => {
    const registry = new AppPackageRegistry();
    const manifest: AppPackageManifest = {
      id: "bad-app",
      title: "Bad App",
      version: "1",
      description: "Invalid package for graph diagnostics.",
      atomRefs: ["missing"],
      objectRefs: [],
      contracts: [],
      consumes: [{ atomRef: "missing", relation: "any", description: "Invalid consume binding." }],
      resources: [],
      views: [],
      templates: [],
      docs: [],
      relationGraph: "missing atom"
    };
    registry.registerPackage(manifest);
    const host = new FakeElement("div");

    renderAppGraphExplorer(host as never, registry, { focusAppId: "bad-app", selectedId: "app:bad-app" });

    assert.match(host.text(), /has-warning/);
    assert.match(host.text(), /missing shared atom definition missing/);
  });
});
