import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createScriptContext, createScriptQuery } from "../src/script/script-context";
import { ScriptBlockRunner } from "../src/script/script-runner";
import type { ScriptContext } from "../src/script/script-context";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord, ProjectionRecord } from "../src/types";
import { ChartAdapter } from "../src/view/chart-adapter";
import { LifeOSUICore } from "../src/view/uicore";
import { FakeElement } from "./test-utils";

describe("atom-script runner", () => {
  it("executes query.atoms and renders a roster", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container, {
      ui: {
        renderRoster(host: HTMLElement, spec: { items: unknown[] }) {
          host.createDiv({ cls: "atom-uicore-roster", text: String(spec.items.length) });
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

    assert.ok(container.findByClass("atom-uicore-roster"));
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

  it("exposes script views list facade backed by UICore", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
const bills = await query.atoms({ where: { atomType: "bill" }, sort: { field: "occurredAt", order: "desc" } });
views.list(bills, { title: "脚本账单", pageSize: 1 });
`, context);

    assert.ok(container.findByClass("atom-uicore-list-view"));
    assert.ok(container.findByClass("atom-script-list"));
    assert.match(container.textContent, /脚本账单/);
    assert.match(container.textContent, /Coffee/);
  });

  it("exposes script views timeline facade backed by UICore", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
const bills = await query.atoms({ where: { atomType: "bill" }, sort: { field: "occurredAt", order: "desc" } });
views.timeline(bills, { title: "脚本流水", pageSize: 1 });
`, context);

    assert.ok(container.findByClass("atom-uicore-timeline"));
    assert.ok(container.findByClass("atom-script-timeline"));
    assert.match(container.textContent, /脚本流水/);
    assert.match(container.textContent, /Coffee/);
  });

  it("exposes script views heatmap facade backed by UICore", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
views.heatmap([
  { day: "2026-05-24", count: 2, net: -50, totalTime: 30 },
  { day: "2026-05-23", count: 1, net: 20, totalTime: 0 }
], { title: "脚本热力", initialMode: "all" });
`, context);

    assert.ok(container.findByClass("atom-calendar-controls"));
    assert.ok(container.findByClass("atom-calendar-stage"));
    assert.match(container.textContent, /脚本热力/);
    assert.match(container.textContent, /净值热力图/);
  });

  it("exposes script views chart line facade backed by UICore", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
views.chart.line([
  { key: "2026-05-23", values: { net: 20 } },
  { key: "2026-05-24", values: { net: -50 } }
], {
  title: "脚本趋势",
  series: [{ key: "net", label: "净值" }]
});
`, context);

    assert.ok(container.findByClass("atom-uicore-chart-shell"));
    assert.ok(container.findByClass("atom-chart-host"));
    assert.match(container.textContent, /脚本趋势/);
  });

  it("exposes script views chart doughnut facade backed by UICore", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
views.chart.doughnut([
  { label: "食物", value: -50 },
  { label: "交通", value: -20 }
], { title: "脚本占比" });
`, context);

    assert.ok(container.findByClass("atom-uicore-chart-shell"));
    assert.ok(container.findByClass("atom-chart-host"));
    assert.match(container.textContent, /脚本占比/);
  });

  it("executes prism tag and link facets through the read-only script facade", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
const result = await prism.execute({
  schema: "prism@1",
  source: { kind: "atoms", atomType: "bill" },
  facets: [{ dimension: "tag", include: ["餐饮"] }],
  transform: { kind: "group", groupBy: "link" },
  measure: { kind: "count" },
  visual: { kind: "rank", title: "餐饮链接" }
});
container.createDiv({ cls: "prism-link-evidence", text: result.buckets[0].label + ":" + result.buckets[0].items.length });
`, context);

    assert.ok(container.findByClass("prism-link-evidence"));
    assert.match(container.textContent, /项目 Alpha:1/);
    assert.equal("store" in context.prism, false);
  });

  it("renders Prism results through the shared script facade", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    await new ScriptBlockRunner().execute(`
await prism.render({
  schema: "prism@1",
  source: { kind: "atoms", atomType: "bill" },
  transform: { kind: "group", groupBy: "tag" },
  measure: { kind: "count" },
  visual: { kind: "rank", title: "脚本标签排行" }
});
`, context);

    assert.ok(container.findByClass("atom-rank-list"));
    assert.match(container.textContent, /脚本标签排行/);
    assert.match(container.textContent, /餐饮/);
  });

  it("exposes ChartAdapter for script charts", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container, {
      chart: {
        createChart(host: HTMLElement) {
          return host.createEl("canvas", { cls: "atom-chartjs-canvas" });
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

    assert.ok(container.findByClass("atom-script-error-panel"));
    assert.match(container.textContent, /SecurityViolation/);
    assert.match(container.textContent, /import/);
  });

  it("blocks high-risk host capabilities before script execution", async () => {
    const store = await seededStore();
    const cases: Array<[string, RegExp]> = [
      [`import("x")`, /import/],
      [`require("fs")`, /require/],
      [`eval("1")`, /eval/],
      [`Function("return 1")()`, /Function/],
      [`fetch("https://example.invalid")`, /window\.fetch/],
      [`new XMLHttpRequest()`, /XMLHttpRequest/],
      [`navigator.sendBeacon("/x", "body")`, /navigator\.sendBeacon/]
    ];

    for (const [code, expected] of cases) {
      const container = new FakeElement();
      await new ScriptBlockRunner().execute(code, testContext(store, container));
      assert.ok(container.findByClass("atom-script-error-panel"), code);
      assert.match(container.textContent, /SecurityViolation/, code);
      assert.match(container.textContent, expected, code);
    }
  });

  it("renders a SyntaxError panel for invalid JavaScript", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(`const = ;`, testContext(store, container));

    assert.ok(container.findByClass("atom-script-error-panel"));
    assert.match(container.textContent, /SyntaxError/);
  });

  it("renders a Timeout panel for obvious synchronous infinite loops", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(`while (true) {}`, testContext(store, container));

    assert.ok(container.findByClass("atom-script-error-panel"));
    assert.match(container.textContent, /Timeout/);
  });

  it("renders a length error for scripts over 10KB", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute(" ".repeat(10 * 1024 + 1) + "x", testContext(store, container));

    assert.ok(container.findByClass("atom-script-error-panel"));
    assert.match(container.textContent, /10KB/);
  });

  it("renders an empty state for blank scripts", async () => {
    const store = await seededStore();
    const container = new FakeElement();

    await new ScriptBlockRunner().execute("   \n", testContext(store, container));

    assert.ok(container.findByClass("atom-script-empty"));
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

  it("does not expose low-level ViewKit directly to scripts", async () => {
    const store = await seededStore();
    const container = new FakeElement();
    const context = testContext(store, container);

    assert.equal("viewKit" in context, false);

    await new ScriptBlockRunner().execute(`
container.createDiv({ cls: "script-viewkit-state", text: typeof viewKit });
`, context);

    assert.match(container.textContent, /undefined/);
  });
});

async function seededStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.atoms.set("a1", atom({ atomId: "a1", displayText: "Rent", value: { amount: -1500 }, occurredAt: Date.parse("2026-05-01") }));
  store.atoms.set("a2", atom({ atomId: "a2", displayText: "Coffee", value: { amount: -50 }, occurredAt: Date.parse("2026-05-02") }));
  store.atomTags.set("tag-a2", tag("tag-a2", "a2", "餐饮"));
  store.atomLinks.set("link-a2", link("link-a2", "a2", "Projects/Alpha.md", "项目 Alpha", "object"));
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

function tag(id: string, atomId: string, value: string): AtomTagRecord {
  return { id, atomId, tag: value, role: "content" };
}

function link(id: string, atomId: string, targetPath: string, targetName: string, role: AtomLinkRecord["role"]): AtomLinkRecord {
  return { id, atomId, targetPath, targetName, role, position: 0 };
}

