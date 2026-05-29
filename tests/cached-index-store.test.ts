import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CachedIndexStore } from "../src/index/cached-index-store";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import type { ProjectionRecord } from "../src/types";

describe("CachedIndexStore", () => {
  it("deep clones cached query results before returning them", async () => {
    const store = new MemoryIndexStore();
    const cached = new CachedIndexStore(store, () => 1);
    await cached.open();

    await store.upsertProjection(projectionRecord({
      total: 10,
      nested: { amount: 25 },
      rows: [{ label: "original" }]
    }));

    const first = await cached.queryProjections({ namespace: "wallet" });
    ((first[0].payload.nested as { amount: number }).amount) = 99;
    ((first[0].payload.rows as Array<{ label: string }>)[0].label) = "mutated";

    const second = await cached.queryProjections({ namespace: "wallet" });
    assert.equal((second[0].payload.nested as { amount: number }).amount, 25);
    assert.equal((second[0].payload.rows as Array<{ label: string }>)[0].label, "original");
  });
});

function projectionRecord(payload: Record<string, unknown>): ProjectionRecord {
  return {
    projectionId: "wallet:sample",
    namespace: "wallet",
    key: "sample",
    ownerType: "global",
    payload,
    dependencies: ["source.md"],
    dirty: false,
    computedAt: 1,
    version: "test"
  };
}
