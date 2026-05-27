import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { executeQuery, queryRows, readQueryField } from "../src/query/query-executor";
import { parseQueryBlock, QueryParseError } from "../src/query/query-parser";
import { renderQueryResult } from "../src/query/query-renderer";
import type { AtomRecord, ObjectRecord, ProjectionRecord } from "../src/types";
import { FakeElement } from "./test-utils";

describe("atom-query DSL", () => {
  it("parses from, repeated where, sort, limit, display, and columns", () => {
    const spec = parseQueryBlock(`
from: atoms
where: atomType = "bill"
where: amount < -100
sort: occurredAt desc
limit: 20
display: table
columns: displayText, amount, occurredAt
`);

    assert.equal(spec.from, "atoms");
    assert.equal(spec.where.length, 2);
    assert.deepEqual(spec.sort, { field: "occurredAt", direction: "desc" });
    assert.equal(spec.limit, 20);
    assert.equal(spec.display, "table");
    assert.deepEqual(spec.columns, ["displayText", "amount", "occurredAt"]);
  });

  it("executes where, nested payload fields, sort, limit, and table row projection", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    store.atoms.set("a1", atom({ atomId: "a1", displayText: "Coffee", value: { amount: -50 }, occurredAt: 3 }));
    store.atoms.set("a2", atom({ atomId: "a2", displayText: "Rent", value: { amount: -250 }, occurredAt: 1 }));
    store.atoms.set("a3", atom({ atomId: "a3", displayText: "Groceries", value: { amount: -150 }, occurredAt: 2 }));
    store.atoms.set("a4", atom({ atomId: "a4", atomType: "event", displayText: "Meeting", value: { time: 60 }, occurredAt: 4 }));

    const result = await executeQuery(store, parseQueryBlock(`
from: atoms
where: atomType = "bill"
where: amount < -100
sort: amount asc
limit: 1
columns: displayText, amount
`), 123);

    assert.equal(result.generatedAt, 123);
    assert.deepEqual(result.items.map((item) => readQueryField(item, "atomId")), ["a2"]);
    assert.deepEqual(queryRows(result), [{ displayText: "Rent", amount: -250 }]);
  });

  it("supports contains and startsWith against object props and direct fields", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    store.objects.set("o1", object({ objectId: "o1", name: "Main Wallet", props: { status: "active" } }));
    store.objects.set("o2", object({ objectId: "o2", name: "Archive", props: { status: "inactive" } }));

    const contains = await executeQuery(store, parseQueryBlock(`
from: objects
where: name contains "wallet"
columns: name, status
`));
    const startsWith = await executeQuery(store, parseQueryBlock(`
from: objects
where: status startsWith "act"
columns: name
`));

    assert.deepEqual(queryRows(contains), [{ name: "Main Wallet", status: "active" }]);
    assert.deepEqual(queryRows(startsWith), [{ name: "Main Wallet" }]);
  });

  it("queries projections and applies default columns", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    await store.upsertProjection(projection({ projectionId: "p1", namespace: "walletSummary", key: "wallets" }));

    const result = await executeQuery(store, parseQueryBlock("from: projections\n"));

    assert.deepEqual(result.columns, ["namespace", "key", "ownerId", "dirty"]);
    assert.equal(readQueryField(result.items[0], "namespace"), "walletSummary");
  });

  it("reads projection-payload@2 envelopes through the compatibility adapter", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    await store.upsertProjection(projection({
      projectionId: "walletSummary:wallets/main",
      namespace: "walletSummary",
      key: "wallets/main",
      payload: {
        schema: "projection-payload@2",
        namespace: "walletSummary",
        generatedAt: 123,
        common: { objectId: "wallets/main", atomCount: 2 },
        app: { wallet: { currentBalance: 42, availableCredit: 100 } },
        facets: { fieldFacets: ["信用"] },
        legacy: { balance: 42 }
      }
    }));

    const result = await executeQuery(store, parseQueryBlock(`
from: projections
where: currentBalance = 42
columns: objectId, currentBalance, balance, fieldFacets
`));

    assert.equal(result.items.length, 1);
    assert.deepEqual(queryRows(result), [{
      objectId: "wallets/main",
      currentBalance: 42,
      balance: 42,
      fieldFacets: ["信用"]
    }]);
  });

  it("supports an explicit owned projection payload mode without changing the default query mode", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    await store.upsertProjection(projection({
      projectionId: "walletSummary:wallets/main",
      namespace: "walletSummary",
      key: "wallets/main",
      payload: {
        schema: "projection-payload@2",
        namespace: "walletSummary",
        generatedAt: 123,
        common: { objectId: "wallets/main" },
        app: { wallet: { currentBalance: 42 } },
        legacy: { balance: 42, mirrorOnly: "compat leak" }
      }
    }));
    const projectionFields = (namespace?: string) => namespace === "walletSummary"
      ? [
        { field: "objectId", payloadPath: "common.objectId" },
        { field: "currentBalance", payloadPath: "app.wallet.currentBalance" }
      ]
      : [];

    const defaultResult = await executeQuery(store, parseQueryBlock(`
from: projections
where: balance = 42
columns: objectId, currentBalance, balance, mirrorOnly
`));
    const ownedResult = await executeQuery(store, parseQueryBlock(`
from: projections
where: currentBalance = 42
columns: objectId, currentBalance, balance, mirrorOnly
`), 123, { projectionPayload: "owned", projectionFields });
    const mirrorOnlyOwnedResult = await executeQuery(store, parseQueryBlock(`
from: projections
where: balance = 42
columns: objectId
`), 123, { projectionPayload: "owned", projectionFields });

    assert.equal(defaultResult.items.length, 1);
    assert.deepEqual(queryRows(defaultResult), [{
      objectId: "wallets/main",
      currentBalance: 42,
      balance: 42,
      mirrorOnly: "compat leak"
    }]);
    assert.equal(ownedResult.items.length, 1);
    assert.deepEqual(queryRows(ownedResult), [{
      objectId: "wallets/main",
      currentBalance: 42,
      balance: undefined,
      mirrorOnly: undefined
    }]);
    assert.equal(mirrorOnlyOwnedResult.items.length, 0);
  });

  it("renders list output through UICore list view", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    store.atoms.set("a1", atom({
      atomId: "a1",
      displayText: "Coffee",
      displayParts: [{ type: "text", text: "Coffee" }],
      value: { amount: -50 },
      occurredAt: 3
    }));
    const result = await executeQuery(store, parseQueryBlock(`
from: atoms
where: atomType = "bill"
display: list
columns: displayText, amount, sourcePath
`));
    const container = new FakeElement();

    renderQueryResult(container as never, result, { display: "list" });

    assert.ok(container.findByClass("atom-uicore-list-view"));
    assert.ok(container.findByClass("atom-query-list"));
    assert.match(container.textContent, /Coffee/);
  });

  it("renders timeline output through UICore timeline", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    store.atoms.set("a1", atom({
      atomId: "a1",
      displayText: "Coffee",
      displayParts: [{ type: "text", text: "Coffee" }],
      value: { amount: -50 },
      occurredAt: 3
    }));
    const result = await executeQuery(store, parseQueryBlock(`
from: atoms
where: atomType = "bill"
display: timeline
columns: displayText, amount, sourcePath
`));
    const container = new FakeElement();

    renderQueryResult(container as never, result, {
      app: { workspace: { openLinkText: async () => undefined } } as never,
      display: "timeline"
    });

    assert.ok(container.findByClass("atom-uicore-timeline"));
    assert.match(container.textContent, /查询时间线/);
    assert.match(container.textContent, /Coffee/);
  });

  it("reports graceful parse errors for invalid syntax", () => {
    assert.throws(() => parseQueryBlock("where atomType = bill"), QueryParseError);
    assert.throws(() => parseQueryBlock("from: atoms\nlimit: nope"), /positive integer/);
    assert.throws(() => parseQueryBlock("from: nope"), /Unsupported source/);
  });
});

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

function object(overrides: Partial<ObjectRecord>): ObjectRecord {
  return {
    objectId: "object",
    objectType: "wallet",
    supertag: "wallet",
    sourcePath: "Wallet.md",
    name: "Wallet",
    aliases: [],
    props: {},
    sourceHash: "hash",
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
