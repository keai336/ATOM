import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine } from "../src/projection/projection-engine";
import { projectionMirrorOnlyFieldInventory } from "../src/projection/projection-payload";
import type { AtomRecord, ExtensionRecord, ObjectRecord } from "../src/types";

describe("Projection payload mirror-only inventory", () => {
  it("keeps the mirror-only inventory machine-verifiable from builtin projection output", async () => {
    const store = await builtInProjectionStore();
    const registry = createDefaultProjectionRegistry();
    await new ProjectionEngine(store, registry).rebuildAll();
    const records = await store.queryProjections({});

    const inventory = projectionMirrorOnlyFieldInventory(records, (namespace) => registry.fields(namespace));
    const report = JSON.parse(readFileSync("reports/projection-payload-mirror-only-inventory-2026-05-27.json", "utf8")) as {
      summary: {
        namespacesAudited: number;
        namespacesWithMirrorOnlyFields: number;
        namespaceFieldPairs: number;
        uniqueFields: number;
      };
      namespaces: unknown;
    };

    assert.deepEqual(inventory, report.namespaces);
    assert.equal(report.summary.namespacesAudited, inventory.length);
    assert.equal(report.summary.namespacesWithMirrorOnlyFields, inventory.filter((namespace) => namespace.fields.length > 0).length);
    assert.equal(report.summary.namespaceFieldPairs, inventory.reduce((sum, namespace) => sum + namespace.fields.length, 0));
    assert.equal(report.summary.uniqueFields, new Set(inventory.flatMap((namespace) => namespace.fields.map((field) => field.field))).size);
    assert.deepEqual(
      inventory.find((namespace) => namespace.namespace === "financeDailySummary")?.fields,
      [],
      "finance global summaries should not carry mirror-only fields in the V2 envelope"
    );
    assert.ok(inventory.every((namespace) => namespace.fields.every((field) => field.classification === "declared-elsewhere-compatibility-leak")));
  });

  it("documents the deprecation boundary without authorizing mirror removal", () => {
    const report = readFileSync("reports/m22.44-projection-payload-mirror-only-inventory-2026-05-27.zh.md", "utf8");
    const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
    const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

    assert.match(report, /M22\.44/);
    assert.match(report, /projection-mirror-only-inventory@1/);
    assert.match(report, /No-Go/);
    assert.match(report, /不删除 persisted `legacy` mirror/);
    assert.match(goal, /M22\.44 Projection Payload Mirror-only Inventory And Deprecation Plan/);
    assert.match(evidence, /Projection Payload Mirror-only Inventory/);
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
