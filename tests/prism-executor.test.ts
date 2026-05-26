import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { normalizeSettings } from "../src/plugin/settings-state";
import { executePrism } from "../src/prism/prism-executor";
import { USER_PRISM_PRESET_SCHEMA_V1 } from "../src/prism/prism-presets";
import { parsePrismParams, prismSpecToParams, serializePrismBlock } from "../src/prism/prism-serializer";
import type { PrismSpecV1 } from "../src/prism/prism-spec";
import { validatePrismSpec } from "../src/prism/prism-validator";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord } from "../src/types";

describe("PrismSpec V1", () => {
  it("parses and serializes first-class tag and link dimensions", () => {
    const spec = parsePrismParams({
      schema: "prism@1",
      source: "atoms",
      atomType: "bill",
      scope: "linked-to-target",
      target: "Projects/Alpha.md",
      includeTags: "工作, 餐饮",
      excludeTags: "转账",
      includeLinks: "Alpha",
      linkRole: "object",
      match: "any",
      "filter.1": "amount < -10",
      groupBy: "link",
      measure: "sum",
      valueField: "amount",
      visual: "rank",
      limit: "10"
    });

    assert.equal(spec.facets?.[0]?.dimension, "tag");
    assert.deepEqual(spec.facets?.[0]?.include, ["工作", "餐饮"]);
    assert.equal(spec.transform.groupBy, "link");
    assert.equal(spec.measure.field, "amount");
    const block = serializePrismBlock(spec);
    assert.match(block, /includeTags: 工作, 餐饮/);
    assert.match(block, /excludeTags: 转账/);
    assert.match(block, /includeLinks: Alpha/);
    assert.match(block, /filter\.1: amount < -10/);
    assert.match(block, /groupBy: link/);
  });

  it("rejects unsupported sources and invalid visual combinations", () => {
    assert.throws(() => parsePrismParams({ source: "objects", visual: "list" }), /only supports|Unsupported Prism source/);
    const diagnostics = validatePrismSpec(spec({ visual: { kind: "heatmap" }, transform: { kind: "records" } }));
    assert.ok(diagnostics.some((item) => item.code === "time-visual-group" && item.severity === "error"));
  });

  it("rejects invalid runtime values received through script or preset surfaces", () => {
    const diagnostics = validatePrismSpec(spec({
      transform: { kind: "group", groupBy: "invalid" as never },
      visual: { kind: "sparkle" as never }
    }));
    assert.ok(diagnostics.some((item) => item.code === "group-dimension" && item.severity === "error"));
    assert.ok(diagnostics.some((item) => item.code === "visual" && item.severity === "error"));
  });

  it("round-trips executable specs back into builder params with visible filters", () => {
    const params = prismSpecToParams(spec({
      source: { kind: "atoms", atomType: "bill" },
      facets: [{ dimension: "tag", exclude: ["转账"], match: "all" }],
      filters: [{ field: "amount", operator: "<", value: 0 }],
      transform: { kind: "group", groupBy: "tag" },
      measure: { kind: "sum", field: "amount" },
      visual: { kind: "rank", title: "支出标签排行" },
      limit: 20
    }));

    assert.equal(params.excludeTags, "转账");
    assert.equal(params["filter.1"], "amount < 0");
    assert.equal(params.valueField, "amount");
    assert.deepEqual(parsePrismParams(params).filters, [{ field: "amount", operator: "<", value: 0 }]);
  });

  it("round-trips condition logic, sorting, and evidence options", () => {
    const parsed = parsePrismParams({
      source: "atoms",
      atomType: "bill",
      conditionLogic: "or",
      "filter.1": "amount < -10",
      "filter.2": "displayText contains Coffee",
      groupBy: "tag",
      measure: "sum",
      valueField: "amount",
      visual: "rank",
      evidence: "panel",
      sortBy: "count",
      sortOrder: "asc",
      sortAbs: "true"
    });

    assert.equal(parsed.condition?.kind, "group");
    assert.equal(parsed.condition?.kind === "group" ? parsed.condition.logic : "", "or");
    assert.equal(parsed.filters, undefined);
    assert.deepEqual(parsed.sort, { by: "count", order: "asc", absolute: true });
    assert.equal(parsed.visual.evidence, "panel");

    const params = prismSpecToParams(parsed);
    assert.equal(params.conditionLogic, "or");
    assert.equal(params["filter.1"], "amount < -10");
    assert.equal(params.evidence, "panel");
    assert.equal(params.sortBy, "count");
    assert.match(serializePrismBlock(parsed), /conditionLogic: or/);
    assert.match(serializePrismBlock(parsed), /evidence: panel/);
    assert.match(serializePrismBlock(parsed), /sortBy: count/);
  });

  it("normalizes persisted user Prism presets and drops invalid entries", () => {
    const normalized = normalizeSettings({
      userPrismPresets: [{
        schema: USER_PRISM_PRESET_SCHEMA_V1,
        id: "user.expense",
        label: "支出观察",
        spec: spec({
          source: { kind: "atoms", atomType: "bill" },
          transform: { kind: "group", groupBy: "tag" },
          measure: { kind: "sum", field: "amount" },
          visual: { kind: "rank" }
        }),
        createdAt: 10,
        updatedAt: 20
      }, {
        schema: USER_PRISM_PRESET_SCHEMA_V1,
        id: "",
        label: "",
        spec: { bad: true },
        createdAt: 1,
        updatedAt: 1
      } as never]
    });

    assert.equal(normalized.userPrismPresets?.length, 1);
    assert.equal(normalized.userPrismPresets?.[0]?.id, "user.expense");
  });
});

describe("Prism executor facets", () => {
  it("filters and aggregates tags while retaining drilldown evidence", async () => {
    const store = await seededStore();
    const result = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      facets: [{ dimension: "tag", include: ["餐饮"], exclude: ["转账"], match: "all" }],
      transform: { kind: "group", groupBy: "tag" },
      measure: { kind: "sum", field: "amount" },
      visual: { kind: "rank", title: "消费分类" }
    }));

    assert.deepEqual(result.records.map((item) => item.atomId), ["bill-coffee"]);
    assert.ok(result.facetBuckets.some((bucket) => bucket.dimension === "tag" && bucket.label === "餐饮" && bucket.count === 2));
    const food = result.buckets.find((bucket) => bucket.label === "餐饮");
    assert.equal(food?.value, -28);
    assert.deepEqual(food?.items.map((item) => item.atomId), ["bill-coffee"]);
  });

  it("uses direct link identity and role for linked scope and link aggregation", async () => {
    const store = await seededStore();
    const result = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "event" },
      scope: { kind: "linked-to-target", target: "Projects/Alpha.md", linkRole: "object" },
      transform: { kind: "group", groupBy: "link", linkRole: "object" },
      measure: { kind: "count" },
      visual: { kind: "rank" }
    }));

    assert.deepEqual(result.records.map((item) => item.atomId), ["event-alpha"]);
    assert.deepEqual(result.buckets.map((bucket) => ({ label: bucket.label, value: bucket.value })), [{ label: "Alpha", value: 1 }]);
    assert.equal(result.buckets[0]?.items[0]?.sourcePath, "Daily/2026-05-26.md");
  });

  it("supports current file scope, value filters, day aggregation, and does not mutate the index", async () => {
    const store = await seededStore();
    const atomCount = store.atoms.size;
    const tagCount = store.atomTags.size;
    const result = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      scope: { kind: "current-file" },
      filters: [{ field: "amount", operator: "<", value: 0 }],
      transform: { kind: "group", groupBy: "day" },
      measure: { kind: "sum", field: "amount" },
      visual: { kind: "heatmap" }
    }), { currentPath: "Daily/2026-05-25.md" });

    assert.deepEqual(result.records.map((item) => item.atomId), ["bill-coffee", "bill-transfer"]);
    assert.equal(result.buckets[0]?.key, "2026-05-25");
    assert.equal(result.buckets[0]?.value, -128);
    assert.equal(store.atoms.size, atomCount);
    assert.equal(store.atomTags.size, tagCount);
  });

  it("supports OR condition groups and explicit aggregate sorting", async () => {
    const store = await seededStore();
    const result = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      condition: {
        kind: "group",
        logic: "or",
        children: [
          { kind: "rule", field: "displayText", operator: "contains", value: "Coffee" },
          { kind: "rule", field: "amount", operator: "<=", value: -100 }
        ]
      },
      transform: { kind: "group", groupBy: "tag" },
      measure: { kind: "sum", field: "amount" },
      visual: { kind: "rank", evidence: "panel" },
      sort: { by: "count", order: "asc" }
    }));

    assert.deepEqual(result.records.map((item) => item.atomId), ["bill-coffee", "bill-transfer"]);
    assert.deepEqual(result.buckets.map((bucket) => bucket.label), ["转账", "餐饮"]);
  });
});

function spec(overrides: Partial<PrismSpecV1> = {}): PrismSpecV1 {
  return {
    schema: "prism@1",
    source: { kind: "atoms" },
    scope: { kind: "all" },
    transform: { kind: "records" },
    measure: { kind: "count" },
    visual: { kind: "list" },
    ...overrides
  };
}

async function seededStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.atoms.set("bill-coffee", atom("bill-coffee", "bill", "Coffee", -28, "2026-05-25", "Daily/2026-05-25.md"));
  store.atoms.set("bill-transfer", atom("bill-transfer", "bill", "Transfer", -100, "2026-05-25", "Daily/2026-05-25.md"));
  store.atoms.set("event-alpha", atom("event-alpha", "event", "Alpha review", 0, "2026-05-26", "Daily/2026-05-26.md"));
  store.atomTags.set("tag-food", tag("tag-food", "bill-coffee", "餐饮"));
  store.atomTags.set("tag-food-transfer", tag("tag-food-transfer", "bill-transfer", "餐饮"));
  store.atomTags.set("tag-transfer", tag("tag-transfer", "bill-transfer", "转账"));
  store.atomTags.set("tag-work", tag("tag-work", "event-alpha", "工作"));
  store.atomLinks.set("link-alpha", link("link-alpha", "event-alpha", "Projects/Alpha.md", "Alpha", "object"));
  store.atomLinks.set("link-source", link("link-source", "event-alpha", "Daily/2026-05-26.md", "Daily", "source"));
  return store;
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
