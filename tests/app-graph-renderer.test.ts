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

    assert.match(host.text(), /lifeos-app-overview/);
    assert.match(host.text(), /data-app-id/);
    assert.match(host.text(), /lifeos-app-overview-row/);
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

    renderAppGraphExplorer(host as never, registry, { focusAppId: "wallet", selectedId: "app:wallet", mode: "developer" });

    assert.match(host.text(), /lifeos-app-graph-workbench/);
    assert.match(host.text(), /lifeos-app-graph-lanes/);
    assert.match(host.text(), /Source/);
    assert.match(host.text(), /app \/ app:wallet/);
    assert.match(host.text(), /walletSummary/);

    const billNode = findByAttr(host, "data-node-id", "atom:bill");
    assert.ok(billNode);
    billNode.click();

    assert.match(host.text(), /atom \/ atom:bill/);
    assert.match(host.text(), /references-atom/);
    assert.match(host.text(), /In \d/);
    assert.match(host.text(), /Out \d/);
  });

  it("renders the default graph as an application capability map with action buttons", () => {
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

    assert.match(host.text(), /应用|action/);
    assert.match(host.text(), /记录订阅\/生活成本/);
    assert.doesNotMatch(host.text(), /contract:living-cost/);
    const actionButton = findByAttr(host, "data-action-id", "living-cost.record");
    assert.ok(actionButton);
    actionButton.click();
    assert.equal(opened, "living-cost.record");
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
