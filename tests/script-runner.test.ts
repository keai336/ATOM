import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createScriptContext, createScriptQuery } from "../src/script/script-context";
import { ScriptBlockRunner } from "../src/script/script-runner";
import type { ScriptContext } from "../src/script/script-context";
import type { AtomRecord, ProjectionRecord } from "../src/types";
import { ChartAdapter } from "../src/view/chart-adapter";
import { LifeOSUICore } from "../src/view/uicore";

describe("lifeos-script runner", () => {
  it("executes query.atoms and renders a roster", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container, {
      ui: {
        renderRoster(host: HTMLElement, spec: { items: unknown[] }) {
          host.createDiv({ cls: "lifeos-uicore-roster", text: String(spec.items.length) });
        }
      } as typeof LifeOSUICore
    });

    await new ScriptBlockRunner().execute(`
const bills = await query.atoms({
  where: { atomType: "bill", amount: { lt: -1000 } },
  sort: { field: "amount", order: "asc" },
  limit: 50
});
ui.renderRoster(container, { title: "大额支出追踪", items: bills, columns: [] });
`, context);

    assert.ok(container.findByClass("lifeos-uicore-roster"));
    assert.equal(container.textContent.includes("1"), true);
  });

  it("exposes consumers API", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
const dataset = await consumers.wallet.collection();
container.createDiv({ cls: "wallet-count", text: String(dataset.items.length) });
`, context);

    assert.ok(container.findByClass("wallet-count"));
    assert.equal(container.textContent.includes("1"), true);
  });

  it("exposes ChartAdapter for script charts", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container, {
      chart: {
        createChart(host: HTMLElement) {
          return host.createEl("canvas", { cls: "lifeos-chartjs-canvas" });
        }
      } as unknown as typeof ChartAdapter
    });

    await new ScriptBlockRunner().execute(`
chart.createChart(container, { type: "bar", data: { labels: [], datasets: [] } });
`, context);

    assert.ok(container.findByTag("canvas"));
  });

  it("formats money with currency sign, sign, commas, and cents", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
container.createDiv({ cls: "money", text: formatMoney(-12345.6) });
`, context);

    assert.match(container.textContent, /-¥12,345\.60/);
  });

  it("renders a SecurityViolation panel for import code", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(`import x from "x";`, testContext(store, container));

    assert.ok(container.findByClass("lifeos-script-error-panel"));
    assert.match(container.textContent, /SecurityViolation/);
    assert.match(container.textContent, /import/);
  });

  it("renders a SyntaxError panel for invalid JavaScript", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(`const = ;`, testContext(store, container));

    assert.ok(container.findByClass("lifeos-script-error-panel"));
    assert.match(container.textContent, /SyntaxError/);
  });

  it("renders a Timeout panel for obvious synchronous infinite loops", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(`while (true) {}`, testContext(store, container));

    assert.ok(container.findByClass("lifeos-script-error-panel"));
    assert.match(container.textContent, /Timeout/);
  });

  it("renders a length error for scripts over 10KB", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(" ".repeat(10 * 1024 + 1) + "x", testContext(store, container));

    assert.ok(container.findByClass("lifeos-script-error-panel"));
    assert.match(container.textContent, /10KB/);
  });

  it("renders an empty state for blank scripts", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute("   \n", testContext(store, container));

    assert.ok(container.findByClass("lifeos-script-empty"));
    assert.match(container.textContent, /空脚本/);
  });

  it("exposes openSource callback", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const opened: Array<{ path: string; source: string }> = [];
    const context = testContext(store, container, {
      app: {
        workspace: {
          openLinkText: async (path: string, source: string) => {
            opened.push({ path, source });
            return undefined;
          }
        }
      } as never
    });

    await new ScriptBlockRunner().execute(`openSource("Daily.md", 7);`, context);

    assert.deepEqual(opened, [{ path: "Daily.md", source: "Daily.md" }]);
  });

  it("does not expose a raw app object to scripts", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    assert.equal("app" in context, false);

    await new ScriptBlockRunner().execute(`
container.createDiv({ cls: "script-app-state", text: typeof app });
`, context);

    assert.match(container.textContent, /undefined/);
  });
});

async function seededStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.atoms.set("a1", atom({ atomId: "a1", displayText: "Rent", value: { amount: -1500 }, occurredAt: Date.parse("2026-05-01") }));
  store.atoms.set("a2", atom({ atomId: "a2", displayText: "Coffee", value: { amount: -50 }, occurredAt: Date.parse("2026-05-02") }));
  await store.upsertProjection(projection({
    projectionId: "wallet",
    namespace: "walletSummary",
    key: "wallet",
    ownerId: "wallet",
    payload: {
      name: "现金钱包",
      balance: 1000,
      liabilities: 0,
      availableCredit: 1000,
      futureBillCount: 0
    }
  }));
  return store;
}

type ScriptContextOverrides = Partial<ScriptContext> & {
  app?: {
    workspace: {
      openLinkText(path: string, source: string, newLeaf: boolean, openState?: { eState?: { line?: number } }): Promise<unknown>;
    };
  };
};

function testContext(store: MemoryIndexStore, container: FakeElement, overrides: ScriptContextOverrides = {}): ScriptContext {
  const app = overrides.app ?? {
    workspace: {
      openLinkText: async () => ({ view: {} })
    }
  };
  return {
    ...createScriptContext({
      app: app as never,
      store,
      consumers: new LifeOSConsumers(store),
      container: container as unknown as HTMLElement
    }),
    query: createScriptQuery(store),
    ...overrides,
    container: container as unknown as HTMLElement
  };
}

function atom(overrides: Partial<AtomRecord>): AtomRecord {
  return {
    atomId: "atom",
    atomType: "bill",
    sourcePath: "Daily.md",
    text: "text",
    cleanText: "text",
    displayText: "text",
    displayParts: [{ type: "text", text: "text" }],
    value: {},
    rawText: "text",
    sourceHash: "hash",
    parserVersion: "test",
    ...overrides
  };
}

function projection(overrides: Partial<ProjectionRecord>): ProjectionRecord {
  return {
    projectionId: "projection",
    namespace: "namespace",
    key: "key",
    payload: {},
    dependencies: [],
    dirty: false,
    computedAt: 0,
    version: "test",
    ...overrides
  };
}

interface FakeElementOptions {
  cls?: string;
  text?: string;
  attr?: Record<string, string>;
  type?: string;
  placeholder?: string;
}

class FakeElement {
  readonly children: FakeElement[] = [];
  readonly classes = new Set<string>();
  readonly style: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  parentElement: FakeElement | null = null;
  tagName: string;
  value = "";
  private text = "";
  private listeners = new Map<string, Array<() => void>>();

  constructor(tagName = "div") {
    this.tagName = tagName.toLowerCase();
  }

  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    this.text = value;
    this.children.length = 0;
  }

  empty(): void {
    this.text = "";
    this.children.length = 0;
  }

  addClass(cls: string): void {
    for (const token of cls.split(/\s+/).filter(Boolean)) this.classes.add(token);
  }

  toggleClass(cls: string, active: boolean): void {
    if (active) this.classes.add(cls);
    else this.classes.delete(cls);
  }

  appendText(text: string): void {
    this.text += text;
  }

  createDiv(options: FakeElementOptions = {}): FakeElement {
    return this.createEl("div", options);
  }

  createEl(tagName: string, options: FakeElementOptions = {}): FakeElement {
    const child = new FakeElement(tagName);
    child.parentElement = this;
    if (options.cls) child.addClass(options.cls);
    if (options.text !== undefined) child.appendText(String(options.text));
    if (options.type) child.attributes.set("type", options.type);
    if (options.placeholder) child.attributes.set("placeholder", options.placeholder);
    for (const [key, value] of Object.entries(options.attr ?? {})) child.attributes.set(key, value);
    this.children.push(child);
    return child;
  }

  addEventListener(event: string, callback: () => void): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), callback]);
  }

  remove(): void {
    if (!this.parentElement) return;
    const index = this.parentElement.children.indexOf(this);
    if (index >= 0) this.parentElement.children.splice(index, 1);
  }

  querySelectorAll(selector: string): FakeElement[] {
    const tags = new Set(selector.split(",").map((item) => item.trim().toLowerCase()));
    return this.descendants().filter((item) => tags.has(item.tagName));
  }

  findByClass(cls: string): FakeElement | null {
    return this.descendants(true).find((item) => item.classes.has(cls)) ?? null;
  }

  findByTag(tagName: string): FakeElement | null {
    return this.descendants(true).find((item) => item.tagName === tagName.toLowerCase()) ?? null;
  }

  private descendants(includeSelf = false): FakeElement[] {
    const result: FakeElement[] = includeSelf ? [this] : [];
    for (const child of this.children) result.push(child, ...child.descendants());
    return result;
  }
}
