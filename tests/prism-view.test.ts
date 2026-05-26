import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord } from "../src/types";
import { registerPrismView } from "../src/view/views/prism";
import { ViewRegistry } from "../src/view/view-registry";
import { FakeElement } from "./test-utils";

describe("Prism view renderer", () => {
  it("renders tag aggregation through bounded UICore rank and drilldown surfaces", async () => {
    const store = await storeWithFacts();
    const registry = new ViewRegistry();
    registerPrismView(registry);
    const container = new FakeElement();

    await registry.render("prism", container as never, context(store), {
      source: "atoms",
      atomType: "bill",
      excludeTags: "转账",
      groupBy: "tag",
      measure: "sum",
      valueField: "amount",
      visual: "rank",
      evidence: "panel",
      title: "消费分类排行"
    });

    assert.ok(container.findByClass("atom-prism-view"));
    assert.ok(container.findByClass("atom-rank-list"));
    assert.ok(container.findByClass("atom-prism-bucket-controls"));
    assert.ok(container.findByClass("atom-prism-drilldown-host"));
    assert.match(container.textContent, /消费分类排行/);
    assert.match(container.textContent, /餐饮/);
    assert.match(container.textContent, /咖啡/);
    assert.doesNotMatch(container.textContent, /转账支出/);
  });

  it("renders linked day heatmaps and preserves source drilldown", async () => {
    const store = await storeWithFacts();
    const registry = new ViewRegistry();
    registerPrismView(registry);
    const container = new FakeElement();

    await registry.render("prism", container as never, context(store), {
      source: "atoms",
      atomType: "event",
      scope: "linked-to-current",
      groupBy: "day",
      measure: "count",
      visual: "heatmap",
      evidence: "panel",
      title: "当前项目活动"
    });

    assert.ok(container.findByClass("atom-calendar-stage"));
    assert.match(container.textContent, /当前项目活动/);
    assert.match(container.textContent, /条数热力图/);
    assert.doesNotMatch(container.textContent, /净值|专注|全部/);
    assert.match(container.textContent, /2026-05 来源/);
    assert.match(container.textContent, /方案复盘/);
    assert.doesNotMatch(container.textContent, /旧方案/);

    findButton(container, "上一")?.click();
    assert.match(container.textContent, /2026-04 来源/);
    assert.match(container.textContent, /旧方案/);
    assert.doesNotMatch(container.textContent, /方案复盘/);
  });

  it("does not append a heatmap source panel unless evidence is requested", async () => {
    const store = await storeWithFacts();
    const registry = new ViewRegistry();
    registerPrismView(registry);
    const container = new FakeElement();

    await registry.render("prism", container as never, context(store), {
      source: "atoms",
      atomType: "event",
      scope: "linked-to-current",
      groupBy: "day",
      measure: "count",
      visual: "heatmap",
      title: "当前项目活动"
    });

    assert.ok(container.findByClass("atom-calendar-stage"));
    assert.match(container.textContent, /条数热力图/);
    assert.doesNotMatch(container.textContent, /净值|专注|全部/);
    assert.equal(container.findByClass("atom-prism-drilldown-host"), null);
    assert.doesNotMatch(container.textContent, /方案复盘/);
  });

  it("renders the selected money measure as the only heatmap series", async () => {
    const store = await storeWithFacts();
    const registry = new ViewRegistry();
    registerPrismView(registry);
    const container = new FakeElement();

    await registry.render("prism", container as never, context(store), {
      source: "atoms",
      atomType: "bill",
      excludeTags: "转账",
      groupBy: "day",
      measure: "sum",
      valueField: "amount",
      visual: "heatmap",
      title: "支出日期分布"
    });

    assert.match(container.textContent, /金额热力图/);
    assert.match(container.textContent, /-¥28\.50/);
    assert.doesNotMatch(container.textContent, /净值|专注|全部/);
    assert.match(findCell(container, "25")?.textContent ?? "", /-28\.5/);
  });

  it("switches panel evidence to the selected heatmap day", async () => {
    const store = await storeWithFacts();
    const registry = new ViewRegistry();
    registerPrismView(registry);
    const container = new FakeElement();

    await registry.render("prism", container as never, context(store), {
      source: "atoms",
      atomType: "event",
      scope: "linked-to-current",
      groupBy: "day",
      measure: "count",
      visual: "heatmap",
      evidence: "panel",
      title: "当前项目活动"
    });

    findCell(container, "26")?.click();
    assert.match(container.textContent, /2026-05-26 来源/);
    assert.match(container.textContent, /方案复盘/);
  });

  it("round-trips a rendered prism block into the edit callback", async () => {
    const store = await storeWithFacts();
    const registry = new ViewRegistry();
    registerPrismView(registry);
    const container = new FakeElement();
    let edited: Record<string, string> | undefined;

    await registry.render("prism", container as never, context(store, (params) => { edited = params; }), {
      source: "atoms",
      groupBy: "tag",
      measure: "count",
      visual: "rank"
    });

    const button = container.findByClass("atom-prism-edit-button");
    assert.ok(button);
    button.click();
    assert.deepEqual(edited, {
      source: "atoms",
      groupBy: "tag",
      measure: "count",
      visual: "rank"
    });
  });
});

async function storeWithFacts(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.atoms.set("coffee", atom("coffee", "bill", "咖啡", -28.5, "2026-05-25", "Daily/2026-05-25.md"));
  store.atoms.set("transfer", atom("transfer", "bill", "转账支出", -100, "2026-05-25", "Daily/2026-05-25.md"));
  store.atoms.set("review", atom("review", "event", "方案复盘", 0, "2026-05-26", "Daily/2026-05-26.md"));
  store.atoms.set("old-review", atom("old-review", "event", "旧方案", 0, "2026-04-14", "Daily/2026-04-14.md"));
  store.atomTags.set("coffee-tag", tag("coffee-tag", "coffee", "餐饮"));
  store.atomTags.set("transfer-tag", tag("transfer-tag", "transfer", "转账"));
  store.atomLinks.set("review-link", link("review-link", "review", "Projects/Alpha.md", "Alpha", "object"));
  store.atomLinks.set("old-review-link", link("old-review-link", "old-review", "Projects/Alpha.md", "Alpha", "object"));
  return store;
}

function findButton(root: FakeElement, label: string): FakeElement | undefined {
  return descendants(root).find((item) => item.tagName === "button" && item.textContent === label);
}

function findCell(root: FakeElement, label: string): FakeElement | undefined {
  return descendants(root).find((item) => item.classes.has("atom-calendar-cell") && item.textContent.startsWith(label));
}

function descendants(root: FakeElement): FakeElement[] {
  return [root, ...root.children.flatMap((child) => descendants(child))];
}

function context(store: MemoryIndexStore, editPrism?: (params: Record<string, string>) => void) {
  return {
    app: {
      workspace: {
        getActiveFile: () => ({ path: "Projects/Alpha.md" }),
        openLinkText: async () => undefined
      }
    },
    consumers: new LifeOSConsumers(store),
    store,
    editPrism
  } as never;
}

function atom(id: string, atomType: string, displayText: string, amount: number, day: string, sourcePath: string): AtomRecord {
  return {
    atomId: id,
    atomType,
    sourcePath,
    occurredAt: Date.parse(`${day}T00:00:00Z`),
    text: displayText,
    cleanText: displayText,
    displayText,
    displayParts: [{ type: "text", text: displayText }],
    value: { amount },
    rawText: displayText,
    sourceHash: "hash",
    parserVersion: "test"
  };
}

function tag(id: string, atomId: string, value: string): AtomTagRecord {
  return { id, atomId, tag: value, role: "content" };
}

function link(id: string, atomId: string, targetPath: string, targetName: string, role: AtomLinkRecord["role"]): AtomLinkRecord {
  return { id, atomId, targetPath, targetName, role, position: 0 };
}
