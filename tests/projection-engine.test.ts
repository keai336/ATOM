import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { ProjectionEngine, ProjectionRegistry, projectionId } from "../src/projection/projection-engine";

describe("projection engine rebuild", () => {
  it("replaces stale namespace rows when rebuilding projections", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    store.objects.set("wallet:one", {
      objectId: "wallet:one",
      objectType: "wallet",
      supertag: "钱包",
      sourcePath: "wallets/one.md",
      name: "Wallet One",
      aliases: [],
      props: {},
      sourceHash: "hash"
    });
    await store.upsertProjection({
      projectionId: "walletSummary:stale",
      namespace: "walletSummary",
      key: "stale",
      ownerType: "global",
      ownerId: "old",
      payload: { stale: true },
      dependencies: ["old.md"],
      dirty: false,
      computedAt: 1,
      version: "1"
    });

    const registry = new ProjectionRegistry();
    registry.register({
      namespace: "walletSummary",
      version: "1",
      objectType: "wallet",
      compute: async (_store, object) => object ? [{
        projectionId: projectionId("walletSummary", object.objectId),
        namespace: "walletSummary",
        key: object.objectId,
        ownerType: "object",
        ownerId: object.objectId,
        payload: { name: object.name },
        dependencies: [object.sourcePath],
        dirty: false,
        computedAt: 2,
        version: "1"
      }] : []
    });

    const engine = new ProjectionEngine(store, registry);
    await engine.rebuildNamespace("walletSummary");

    const projections = await store.queryProjections({ namespace: "walletSummary" });
    assert.equal(projections.length, 1);
    assert.equal(projections[0]?.projectionId, "walletSummary:wallet:one");
    assert.equal(projections.some((record) => record.projectionId === "walletSummary:stale"), false);
  });
});
