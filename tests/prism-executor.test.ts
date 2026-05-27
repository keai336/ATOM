import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { normalizeSettings } from "../src/plugin/settings-state";
import { executePrism } from "../src/prism/prism-executor";
import { USER_PRISM_PRESET_SCHEMA_V1 } from "../src/prism/prism-presets";
import { parsePrismParams, prismSpecToParams, serializePrismBlock } from "../src/prism/prism-serializer";
import type { PrismSpecV1 } from "../src/prism/prism-spec";
import { validatePrismSpec } from "../src/prism/prism-validator";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord, ObjectRecord } from "../src/types";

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

  it("round-trips empty value operators without synthetic values", () => {
    const parsed = parsePrismParams({
      source: "atoms",
      "filter.1": "displayText isEmpty",
      "filter.2": "cleanText isNotEmpty",
      measure: "count",
      visual: "list"
    });

    assert.deepEqual(parsed.filters, [
      { field: "displayText", operator: "isEmpty", value: null },
      { field: "cleanText", operator: "isNotEmpty", value: null }
    ]);
    const params = prismSpecToParams(parsed);
    assert.equal(params["filter.1"], "displayText isEmpty");
    assert.equal(params["filter.2"], "cleanText isNotEmpty");
    assert.match(serializePrismBlock(parsed), /filter\.1: displayText isEmpty/);
  });

  it("round-trips linked object supertag scope", () => {
    const parsed = parsePrismParams({
      source: "atoms",
      atomType: "bill",
      scope: "linked-to-supertag",
      target: "钱包",
      groupBy: "day",
      measure: "sum",
      valueField: "amount",
      visual: "heatmap"
    });

    assert.equal(parsed.scope?.kind, "linked-to-supertag");
    assert.equal(parsed.scope?.target, "钱包");
    const serialized = serializePrismBlock(parsed);
    assert.match(serialized, /scope: linked-to-supertag/);
    assert.match(serialized, /target: 钱包/);
    assert.deepEqual(prismSpecToParams(parsed).scope, "linked-to-supertag");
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

  it("treats occurredAt equality as calendar-day equality for date filters", async () => {
    const store = await seededStore();
    store.atoms.set("bill-afternoon", {
      ...atom("bill-afternoon", "bill", "Afternoon bill", -15, "2026-05-25", "Daily/2026-05-25.md"),
      occurredAt: Date.parse("2026-05-25T15:30:00.000Z")
    });
    const result = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      filters: [{ field: "occurredAt", operator: "=", value: Date.parse("2026-05-25T00:00:00.000Z") }],
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }));

    assert.deepEqual(result.records.map((item) => item.atomId), ["bill-afternoon", "bill-coffee", "bill-transfer"]);
  });

  it("executes empty checks, date ranges, and enum OR conditions", async () => {
    const store = await seededStore();
    store.atoms.set("bill-empty", {
      ...atom("bill-empty", "bill", "", -8, "2026-05-27", "Daily/2026-05-27.md"),
      displayText: "",
      cleanText: ""
    });
    const empty = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      filters: [{ field: "displayText", operator: "isEmpty", value: null }],
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }));
    assert.deepEqual(empty.records.map((item) => item.atomId), ["bill-empty"]);

    const ranged = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      filters: [
        { field: "occurredAt", operator: ">=", value: Date.parse("2026-05-25T00:00:00.000Z") },
        { field: "occurredAt", operator: "<", value: Date.parse("2026-05-26T00:00:00.000Z") }
      ],
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }));
    assert.deepEqual(ranged.records.map((item) => item.atomId), ["bill-coffee", "bill-transfer"]);

    const enumOr = await executePrism(store, spec({
      condition: {
        kind: "group",
        logic: "or",
        children: [
          { kind: "rule", field: "atomType", operator: "=", value: "bill" },
          { kind: "rule", field: "atomType", operator: "=", value: "event" }
        ]
      },
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }));
    assert.deepEqual(enumOr.records.map((item) => item.atomId), ["bill-empty", "event-alpha", "bill-coffee", "bill-transfer"]);
  });

  it("scopes records by linked object supertag", async () => {
    const store = await seededStore();
    store.objects.set("wallet-cash", object("wallet-cash", "wallet", "钱包", "Wallets/Cash.md", "现金钱包", ["Cash"]));
    store.objects.set("project-alpha", object("project-alpha", "project", "项目", "Projects/Alpha.md", "Alpha", []));
    store.atoms.set("bill-wallet", atom("bill-wallet", "bill", "Wallet bill", -20, "2026-05-26", "Daily/2026-05-26.md"));
    store.atoms.set("bill-wallet-project", atom("bill-wallet-project", "bill", "Project spend", -80, "2026-05-26", "Daily/2026-05-26.md"));
    store.atoms.set("bill-project-only", atom("bill-project-only", "bill", "Project metric", 10, "2026-05-26", "Projects/Alpha.md"));
    store.atomLinks.set("link-wallet-bill", link("link-wallet-bill", "bill-wallet", "Wallets/Cash.md", "现金钱包", "wallet"));
    store.atomLinks.set("link-wallet-project-wallet", link("link-wallet-project-wallet", "bill-wallet-project", "Wallets/Cash.md", "现金钱包", "wallet"));
    store.atomLinks.set("link-wallet-project-object", link("link-wallet-project-object", "bill-wallet-project", "Projects/Alpha.md", "Alpha", "object"));
    store.atomLinks.set("link-project-only", link("link-project-only", "bill-project-only", "Projects/Alpha.md", "Alpha", "object"));

    const result = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      scope: { kind: "linked-to-supertag", target: "钱包" },
      transform: { kind: "group", groupBy: "day" },
      measure: { kind: "sum", field: "amount" },
      visual: { kind: "heatmap" }
    }));

    assert.deepEqual(result.records.map((item) => item.atomId), ["bill-wallet", "bill-wallet-project"]);
    assert.equal(result.buckets[0]?.key, "2026-05-26");
    assert.equal(result.buckets[0]?.value, -100);
    const linkedTrace = result.trace.recordTraces.find((trace) => trace.atomId === "bill-wallet-project");
    assert.equal(linkedTrace?.included, true);
    assert.equal(linkedTrace?.scope.status, "matched");
    assert.match(linkedTrace?.scope.detail ?? "", /现金钱包.*钱包\/wallet/);
    assert.ok(linkedTrace?.provenance.some((reason) => reason.label === "atomType = bill" && /金额值/.test(reason.detail ?? "")));
    assert.ok(linkedTrace?.provenance.some((reason) => reason.label === "日期来源" && /来源路径日期 2026-05-26/.test(reason.detail ?? "")));
    assert.ok(linkedTrace?.provenance.some((reason) => reason.label === "金额来源" && /atom value\.amount -80/.test(reason.detail ?? "")));
    assert.ok(linkedTrace?.provenance.some((reason) => reason.label === "链接角色来源" && /bill 第一普通链接 -> wallet/.test(reason.detail ?? "")));
    const projectOnlyTrace = result.trace.recordTraces.find((trace) => trace.atomId === "bill-project-only");
    assert.equal(projectOnlyTrace?.included, false);
    assert.equal(projectOnlyTrace?.excludedAt, "scope");
    assert.match(projectOnlyTrace?.scope.detail ?? "", /没有直接链接/);
  });

  it("diagnoses ambiguous object identities and exposes link match basis", async () => {
    const store = await seededStore();
    store.objects.set("wallet-bank-a", object("wallet-bank-a", "wallet", "钱包", "Banks/中国银行.md", "中国银行", ["BOC"]));
    store.objects.set("wallet-bank-b", object("wallet-bank-b", "wallet", "钱包", "Wallets/中国银行.md", "中国银行", ["BOC"]));
    store.atoms.set("bill-bank", atom("bill-bank", "bill", "Bank spend", -10, "2026-05-26", "Daily/2026-05-26.md"));
    store.atomLinks.set("link-bank", link("link-bank", "bill-bank", "Banks/中国银行.md", "中国银行", "wallet"));

    const scopeResult = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      scope: { kind: "linked-to-supertag", target: "钱包" },
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }), { traceSampleSize: 6 });

    assert.ok(scopeResult.trace.diagnostics.some((diagnostic) => diagnostic.code === "object-identity-duplicate-basename"));
    assert.ok(scopeResult.trace.diagnostics.some((diagnostic) => diagnostic.code === "object-identity-duplicate-alias"));
    assert.ok(scopeResult.trace.diagnostics.some((diagnostic) => diagnostic.code === "object-identity-duplicate-supertag-name"));
    const scopedTrace = scopeResult.trace.recordTraces.find((trace) => trace.atomId === "bill-bank");
    assert.equal(scopedTrace?.scope.matchBasis, "targetPath");
    assert.equal(scopedTrace?.scope.objectCandidateCount, 2);
    assert.match(scopedTrace?.scope.detail ?? "", /依据=路径/);
    assert.match(scopedTrace?.scope.detail ?? "", /候选2个/);

    const targetResult = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      scope: { kind: "linked-to-target", target: "中国银行" },
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }), { traceSampleSize: 6 });

    assert.ok(targetResult.trace.diagnostics.some((diagnostic) => diagnostic.code === "object-identity-ambiguous-target" && /中国银行/.test(diagnostic.message)));
    const targetTrace = targetResult.trace.recordTraces.find((trace) => trace.atomId === "bill-bank");
    assert.equal(targetTrace?.scope.matchBasis, "targetName");
    assert.match(targetTrace?.scope.detail ?? "", /依据=名称/);
  });

  it("explains sample records through facet and condition trace reasons", async () => {
    const store = await seededStore();
    const facetResult = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      facets: [{ dimension: "tag", include: ["餐饮"], exclude: ["转账"], match: "all" }],
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }), { traceSampleSize: 6 });

    const transferTrace = facetResult.trace.recordTraces.find((trace) => trace.atomId === "bill-transfer");
    assert.equal(transferTrace?.included, false);
    assert.equal(transferTrace?.excludedAt, "facet");
    assert.ok(transferTrace?.facets.some((reason) => reason.status === "excluded" && /排除 #转账/.test(reason.detail ?? "")));

    const conditionResult = await executePrism(store, spec({
      source: { kind: "atoms", atomType: "bill" },
      condition: { kind: "rule", field: "displayText", operator: "contains", value: "Coffee" },
      transform: { kind: "records" },
      measure: { kind: "count" },
      visual: { kind: "list" }
    }), { traceSampleSize: 6 });

    const conditionTrace = conditionResult.trace.recordTraces.find((trace) => trace.atomId === "bill-transfer");
    assert.equal(conditionTrace?.included, false);
    assert.equal(conditionTrace?.excludedAt, "condition");
    assert.ok(conditionTrace?.conditions.some((reason) => reason.status === "excluded" && reason.field === "displayText"));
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

function object(
  id: string,
  objectType: string,
  supertag: string,
  sourcePath: string,
  name: string,
  aliases: string[]
): ObjectRecord {
  return {
    objectId: id,
    objectType,
    supertag,
    sourcePath,
    name,
    aliases,
    props: {},
    sourceHash: "hash"
  };
}
