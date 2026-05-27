import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { ProjectionQueryService } from "../src/consumer/query-services";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine } from "../src/projection/projection-engine";
import {
  inspectProjectionPayloadOwnership,
  isProjectionPayloadV2,
  projectionPayloadLegacyView,
  projectionPayloadOwnedView,
  projectionRecordWithOwnedPayload,
  readProjectionPayloadField
} from "../src/projection/projection-payload";
import type { AtomRecord, ExtensionRecord, ObjectRecord } from "../src/types";

describe("Projection payload legacy compatibility proof", () => {
  it("reads every registered builtin field from V2 owned paths without a legacy mirror", async () => {
    const store = await builtInProjectionStore();
    const registry = createDefaultProjectionRegistry();
    await new ProjectionEngine(store, registry).rebuildAll();

    const records = await store.queryProjections({});
    for (const namespace of [
      "walletSummary",
      "personSummary",
      "projectSummary",
      "taskSummary",
      "financeDailySummary",
      "financeCategorySummary",
      "livingCostSummary"
    ]) {
      const record = records.find((candidate) => candidate.namespace === namespace);
      assert.ok(record, `${namespace} should exist in the proof fixture`);
      assert.equal(isProjectionPayloadV2(record.payload), true);
      const fields = registry.fields(namespace);
      const inspection = inspectProjectionPayloadOwnership(record.payload, fields);
      assert.deepEqual(inspection.missingOwnedFields, [], `${namespace} should not need legacy for registered fields`);

      const withoutLegacy = { ...record.payload };
      delete withoutLegacy.legacy;
      const ownedWithoutLegacy = projectionPayloadOwnedView(withoutLegacy, fields);
      assert.deepEqual(ownedWithoutLegacy, inspection.ownedPayload, `${namespace} owned view must ignore legacy mirror`);
      for (const field of fields) {
        assert.equal(Object.prototype.hasOwnProperty.call(ownedWithoutLegacy, field.field), true, `${namespace}.${field.field} should have an owned path`);
        assert.deepEqual(readProjectionPayloadField(withoutLegacy, field.field, field), ownedWithoutLegacy[field.field]);
      }
    }
  });

  it("identifies mirror-only legacy leakage that still blocks a silent public API switch", async () => {
    const store = await builtInProjectionStore();
    const registry = createDefaultProjectionRegistry();
    await new ProjectionEngine(store, registry).rebuildAll();
    const person = (await store.queryProjections({ namespace: "personSummary" }))[0];
    assert.ok(person);

    const fields = registry.fields("personSummary");
    const inspection = inspectProjectionPayloadOwnership(person.payload, fields);
    assert.equal(inspection.mirrorOnlyFields.includes("currentBalance"), true);
    assert.equal(inspection.mirrorOnlyFields.includes("expectedEffort"), true);
    assert.equal(Object.prototype.hasOwnProperty.call(inspection.ownedPayload, "currentBalance"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(projectionPayloadLegacyView(person.payload), "currentBalance"), true);

    const ownedRecord = projectionRecordWithOwnedPayload(person, fields);
    assert.equal(ownedRecord.payload.currentBalance, undefined);
    assert.equal(ownedRecord.payload.objectId, "person:main");
  });

  it("gives consumer services an explicit owned projection read path while keeping compatible reads", async () => {
    const store = await builtInProjectionStore();
    const registry = createDefaultProjectionRegistry();
    await new ProjectionEngine(store, registry).rebuildAll();
    const service = new ProjectionQueryService(store, (namespace) => registry.fields(namespace));

    const compatible = (await service.byNamespace("personSummary"))[0];
    const owned = (await service.byNamespaceOwned("personSummary"))[0];

    assert.equal(Object.prototype.hasOwnProperty.call(compatible.payload, "currentBalance"), true);
    assert.equal(compatible.payload.expectedEffort, 0);
    assert.equal(owned.payload.objectId, "person:main");
    assert.equal(owned.payload.currentBalance, undefined);
    assert.equal(owned.payload.expectedEffort, undefined);
  });

  it("records the compatibility-proof decision without claiming legacy removal", () => {
    const report = readFileSync("reports/m22.42-projection-payload-legacy-compatibility-proof-2026-05-27.zh.md", "utf8");
    const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
    assert.match(report, /M22\.42/);
    assert.match(report, /projectionPayloadOwnedView/);
    assert.match(report, /No-Go|NO-GO/);
    assert.match(report, /mirror-only/);
    assert.match(goal, /M22\.42 Projection Payload Legacy Compatibility Proof And Mirror Removal Decision/);
  });
});

async function builtInProjectionStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  for (const item of [
    fixtureObject("wallet:main", "wallet", "钱包", "wallets/main.md"),
    fixtureObject("person:main", "person", "人物", "people/main.md"),
    fixtureObject("project:main", "project", "项目", "projects/main.md"),
    fixtureObject("task:main", "task", "任务", "tasks/main.md")
  ]) {
    store.objects.set(item.objectId, item);
  }
  store.atoms.set("bill:1", atom());
  store.extensions.set("wallet:bill:1", extension("wallet:bill:1", "wallet", { amount: -40, sourcePath: "journal/day.md" }));
  store.extensions.set("living:bill:1", extension("living:bill:1", "livingCost", { days: 4, sourcePath: "journal/day.md" }));
  store.atomTags.set("tag:bill:1", {
    id: "tag:bill:1",
    atomId: "bill:1",
    tag: "餐饮",
    role: "content"
  });
  return store;
}

function fixtureObject(objectId: string, objectType: string, supertag: string, sourcePath: string): ObjectRecord {
  return {
    objectId,
    objectType,
    supertag,
    sourcePath,
    name: objectId,
    aliases: [],
    props: {},
    sourceHash: "hash"
  };
}

function atom(): AtomRecord {
  return {
    atomId: "bill:1",
    atomType: "bill",
    sourcePath: "journal/day.md",
    text: "lunch",
    cleanText: "lunch",
    displayText: "lunch",
    displayParts: [{ type: "text", text: "lunch" }],
    value: { amount: -40 },
    occurredAt: Date.parse("2026-05-27"),
    rawText: "lunch",
    sourceHash: "hash",
    parserVersion: "test"
  };
}

function extension(extensionId: string, namespace: string, payload: Record<string, unknown>): ExtensionRecord {
  return {
    extensionId,
    ownerType: "atom",
    ownerId: "bill:1",
    sourcePath: "journal/day.md",
    namespace,
    version: "1",
    payload,
    warnings: [],
    sourceHash: "hash",
    updatedAt: 1
  };
}
