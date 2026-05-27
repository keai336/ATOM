import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MemoryIndexStore } from "../src/index/memory-index-store";
import { executePrism } from "../src/prism/prism-executor";
import type { PrismSpecV1 } from "../src/prism/prism-spec";
import { executeQuery } from "../src/query/query-executor";
import { parseQueryBlock } from "../src/query/query-parser";
import { applyScriptFilter, createScriptQuery } from "../src/script/script-context";
import type { AtomRecord } from "../src/types";

describe("semantic operator parity", () => {
  it("keeps date-day, path-prefix, numeric, and empty comparisons aligned across Prism, Query, and Script", async () => {
    const store = await semanticStore();
    const day = Date.parse("2026-05-25T00:00:00.000Z");

    const prismDay = await executePrism(store, prismSpec({
      filters: [{ field: "occurredAt", operator: "=", value: day }]
    }));
    const queryDay = await executeQuery(store, parseQueryBlock(`
from: atoms
where: occurredAt = ${day}
columns: atomId
`));
    const allAtoms = await store.queryAtoms({});
    const scriptDay = applyScriptFilter(allAtoms, { where: { occurredAt: day } });
    const scriptFacadeDay = await createScriptQuery(store).atoms({ where: { occurredAt: day } });
    assert.deepEqual(ids(prismDay.records), ["coffee"]);
    assert.deepEqual(ids(queryDay.items), ["coffee"]);
    assert.deepEqual(ids(scriptDay), ["coffee"]);
    assert.deepEqual(ids(scriptFacadeDay), ["coffee"]);

    const scriptFacadeEqDay = await createScriptQuery(store).atoms({ where: { occurredAt: { eq: day } } });
    assert.deepEqual(ids(scriptFacadeEqDay), ["coffee"]);

    const prismPath = await executePrism(store, prismSpec({
      filters: [{ field: "sourcePath", operator: "startsWith", value: "daily\\2026-05" }]
    }));
    const queryPath = await executeQuery(store, parseQueryBlock(`
from: atoms
where: sourcePath startsWith "daily\\2026-05"
columns: atomId
`));
    const scriptPath = applyScriptFilter(allAtoms, { where: { sourcePath: { startsWith: "daily\\2026-05" } } });
    assert.deepEqual(ids(prismPath.records), ["coffee", "empty"]);
    assert.deepEqual(ids(queryPath.items), ["coffee", "empty"]);
    assert.deepEqual(ids(scriptPath), ["coffee", "empty"]);

    const prismEmpty = await executePrism(store, prismSpec({
      filters: [{ field: "cleanText", operator: "isEmpty", value: null }]
    }));
    const queryEmpty = await executeQuery(store, parseQueryBlock(`
from: atoms
where: cleanText isEmpty
columns: atomId
`));
    const scriptEmpty = applyScriptFilter(allAtoms, { where: { cleanText: { isEmpty: true } } });
    assert.deepEqual(ids(prismEmpty.records), ["empty"]);
    assert.deepEqual(ids(queryEmpty.items), ["empty"]);
    assert.deepEqual(ids(scriptEmpty), ["empty"]);

    const prismAmount = await executePrism(store, prismSpec({
      filters: [{ field: "amount", operator: "<", value: 0 }]
    }));
    const queryAmount = await executeQuery(store, parseQueryBlock(`
from: atoms
where: amount < 0
columns: atomId
`));
    const scriptAmount = applyScriptFilter(allAtoms, { where: { amount: { lt: 0 } } });
    assert.deepEqual(ids(prismAmount.records), ["coffee", "empty"]);
    assert.deepEqual(ids(queryAmount.items), ["coffee", "empty"]);
    assert.deepEqual(ids(scriptAmount), ["coffee", "empty"]);
  });
});

async function semanticStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.atoms.set("coffee", atom("coffee", "Coffee", -28, "2026-05-25T15:30:00.000Z", "Daily/2026-05-25.md"));
  store.atoms.set("empty", { ...atom("empty", "", -5, "2026-05-26T00:00:00.000Z", "Daily\\2026-05-26.md"), cleanText: "", displayText: "" });
  store.atoms.set("future", atom("future", "Future", 10, "2026-06-01T00:00:00.000Z", "Archive/2026-06-01.md"));
  return store;
}

function prismSpec(overrides: Partial<PrismSpecV1>): PrismSpecV1 {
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

function atom(atomId: string, displayText: string, amount: number, isoDate: string, sourcePath: string): AtomRecord {
  return {
    atomId,
    atomType: "bill",
    sourcePath,
    occurredAt: Date.parse(isoDate),
    text: displayText,
    cleanText: displayText,
    displayText,
    displayParts: [{ type: "text", text: displayText }],
    value: { amount, billDate: isoDate.slice(0, 10) },
    rawText: displayText,
    sourceHash: "hash",
    parserVersion: "test"
  };
}

function ids(items: unknown[]): string[] {
  return items.map((item) => String((item as { atomId?: string }).atomId ?? "")).sort();
}
