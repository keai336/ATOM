import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AppPackageRegistry,
  createDefaultAppPackageRegistry,
  type AppPackageManifest
} from "../src/apps/app-registry";
import { renderAppGraphExplorer, renderAppGraphOverview } from "../src/apps/app-graph-renderer";
import { createDefaultApplicationContractRegistry } from "../src/contracts/application-contracts";
import { createDefaultAtomRegistry, createDefaultObjectRegistry } from "../src/parser/registries";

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
    assert.match(host.text(), /动作/);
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

function findByAttr(root: FakeElement, name: string, value: string): FakeElement | null {
  if (root.attrs[name] === value) return root;
  for (const child of root.children) {
    const match = findByAttr(child, name, value);
    if (match) return match;
  }
  return null;
}

function findByTag(root: FakeElement, tag: string): FakeElement | null {
  if (root.tag === tag) return root;
  for (const child of root.children) {
    const match = findByTag(child, tag);
    if (match) return match;
  }
  return null;
}

class FakeElement {
  readonly children: FakeElement[] = [];
  readonly attrs: Record<string, string> = {};
  readonly classes = new Set<string>();
  readonly style: Record<string, string> = {};
  readonly options: string[] = [];
  value = "";
  private listeners = new Map<string, Array<() => void>>();
  private textValue = "";

  constructor(readonly tag: string) {}

  createDiv(options?: string | { cls?: string; text?: string }): FakeElement {
    return this.createEl("div", typeof options === "string" ? { cls: options } : options);
  }

  createEl(tag: string, options?: { cls?: string; text?: string; attr?: Record<string, string> }): FakeElement {
    const child = new FakeElement(tag);
    if (options?.cls) child.addClass(options.cls);
    if (options?.text) child.setText(options.text);
    if (options?.attr) {
      for (const [key, value] of Object.entries(options.attr)) child.setAttribute(key, value);
    }
    this.children.push(child);
    if (tag === "option" && options?.text) this.options.push(options.text);
    return child;
  }

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }

  empty(): void {
    this.children.length = 0;
    this.textValue = "";
  }

  addClass(cls: string): void {
    for (const item of cls.split(/\s+/).filter(Boolean)) this.classes.add(item);
  }

  toggleClass(cls: string, active: boolean): void {
    if (active) this.addClass(cls);
    else this.classes.delete(cls);
  }

  setAttribute(name: string, value: string): void {
    this.attrs[name] = value;
    if (name === "value") this.value = value;
  }

  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }

  addEventListener(event: string, listener: () => void): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
  }

  dispatch(event: string): void {
    for (const listener of this.listeners.get(event) ?? []) listener();
  }

  click(): void {
    for (const listener of this.listeners.get("click") ?? []) listener();
  }

  setText(text: string): void {
    this.textValue = text;
  }

  text(): string {
    return [
      this.tag,
      ...this.classes,
      ...Object.entries(this.attrs).flatMap(([key, value]) => [key, value]),
      this.textValue,
      ...this.children.map((child) => child.text())
    ].join(" ");
  }
}
