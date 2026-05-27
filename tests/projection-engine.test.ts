import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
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

  it("exposes runtime projection field ownership metadata", () => {
    const registry = createDefaultProjectionRegistry();

    const walletFields = registry.fields("walletSummary");
    const currentBalance = walletFields.find((field) => field.field === "currentBalance");
    assert.equal(currentBalance?.objectType, "wallet");
    assert.equal(currentBalance?.projectionNamespace, "walletSummary");
    assert.deepEqual(currentBalance?.applicableObjectTypes, ["wallet"]);
    assert.equal(currentBalance?.kind, "number");
    assert.equal(currentBalance?.payloadPath, "app.wallet.currentBalance");
    assert.equal(currentBalance?.legacyFlattened, true);
    assert.ok(walletFields.some((field) => field.field === "atomCount" && field.kind === "number"));
    assert.equal(walletFields.find((field) => field.field === "atomCount")?.payloadPath, "common.atomCount");
    assert.equal(walletFields.some((field) => field.field === "expectedEffort"), false);

    const projectFields = registry.fields("projectSummary");
    const expectedEffort = projectFields.find((field) => field.field === "expectedEffort");
    assert.equal(expectedEffort?.objectType, "project");
    assert.equal(expectedEffort?.projectionNamespace, "projectSummary");
    assert.deepEqual(expectedEffort?.applicableObjectTypes, ["project"]);
    assert.equal(expectedEffort?.kind, "number");
    assert.equal(expectedEffort?.payloadPath, "app.project.expectedEffort");
    assert.equal(projectFields.some((field) => field.field === "currentBalance"), false);

    const dailyFields = registry.fields("financeDailySummary");
    const day = dailyFields.find((field) => field.field === "day");
    assert.equal(day?.projectionNamespace, "financeDailySummary");
    assert.equal(day?.kind, "date");
    assert.equal(day?.dateStorage, "date-string");
    assert.equal(day?.payloadPath, "app.finance.day");
    assert.equal(day?.objectType, undefined);
    assert.ok(dailyFields.some((field) => field.field === "amount" && field.kind === "number"));

    const categoryFields = registry.fields("financeCategorySummary");
    const category = categoryFields.find((field) => field.field === "category");
    assert.equal(category?.projectionNamespace, "financeCategorySummary");
    assert.equal(category?.kind, "enum");
    assert.equal(category?.objectType, undefined);

    const livingCostFields = registry.fields("livingCostSummary");
    assert.ok(livingCostFields.some((field) => field.field === "dailyAverage" && field.kind === "number"));
    assert.equal(livingCostFields.find((field) => field.field === "dailyAverage")?.payloadPath, "app.livingCost.dailyAverage");
    assert.ok(livingCostFields.some((field) => field.field === "totalDays" && field.kind === "number"));
    assert.equal(livingCostFields.every((field) => field.objectType === undefined), true);
  });
});
