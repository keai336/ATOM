import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine } from "../src/projection/projection-engine";
import {
  inspectProjectionPayloadRuntimeCompatibility,
  projectionRuntimeCompatibilityCoverage
} from "../src/projection/projection-payload";
import type { AtomRecord, ExtensionRecord, ObjectRecord } from "../src/types";

describe("Projection payload runtime compatibility adapter coverage", () => {
  it("keeps runtime compatibility coverage machine-verifiable from builtin projection output", async () => {
    const store = await builtInProjectionStore();
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const records = await store.queryProjections({});
    const coverage = projectionRuntimeCompatibilityCoverage(records);
    const report = JSON.parse(readFileSync("reports/projection-payload-runtime-compatibility-coverage-2026-05-27.json", "utf8")) as {
      summary: {
        namespacesAudited: number;
        namespacesWithRuntimeCompatibilityGaps: number;
        namespaceFieldPairs: number;
        uniqueFields: number;
        runtimeValueConflicts: number;
        canRemovePersistedLegacyMirror: boolean;
      };
      namespaces: unknown;
    };

    assert.deepEqual(coverage, report.namespaces);
    assert.equal(report.summary.namespacesAudited, coverage.length);
    assert.equal(report.summary.namespacesWithRuntimeCompatibilityGaps, coverage.filter((namespace) => namespace.fields.length > 0).length);
    assert.equal(report.summary.namespaceFieldPairs, coverage.reduce((sum, namespace) => sum + namespace.fields.length, 0));
    assert.equal(report.summary.uniqueFields, new Set(coverage.flatMap((namespace) => namespace.fields.map((field) => field.field))).size);
    assert.equal(report.summary.runtimeValueConflicts, coverage.flatMap((namespace) => namespace.fields).filter((field) => field.classification === "runtime-value-conflict").length);
    assert.equal(report.summary.canRemovePersistedLegacyMirror, false);
  });

  it("proves the no-legacy adapter is complete for global summaries but incomplete for object-summary compatibility leaks", async () => {
    const store = await builtInProjectionStore();
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const records = await store.queryProjections({});
    const byNamespace = new Map(records.map((record) => [record.namespace, record]));

    for (const namespace of ["financeDailySummary", "financeCategorySummary", "livingCostSummary"]) {
      const record = byNamespace.get(namespace);
      assert.ok(record, `${namespace} should exist`);
      assert.deepEqual(inspectProjectionPayloadRuntimeCompatibility(record.payload).persistedOnlyFields, []);
    }

    const person = byNamespace.get("personSummary");
    assert.ok(person);
    const personInspection = inspectProjectionPayloadRuntimeCompatibility(person.payload);
    assert.equal(personInspection.persistedOnlyFields.includes("currentBalance"), true);
    assert.equal(personInspection.persistedOnlyFields.includes("expectedEffort"), true);
    assert.equal(personInspection.conflictingFields.length, 0);

    const wallet = byNamespace.get("walletSummary");
    assert.ok(wallet);
    const walletInspection = inspectProjectionPayloadRuntimeCompatibility(wallet.payload);
    assert.equal(walletInspection.persistedOnlyFields.includes("totalAmount"), true);
    assert.equal(walletInspection.persistedOnlyFields.includes("expectedCost"), true);
  });

  it("documents the adapter coverage decision without authorizing legacy mirror removal", () => {
    const report = readFileSync("reports/m22.46-projection-payload-runtime-compatibility-adapter-coverage-2026-05-27.zh.md", "utf8");
    const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
    const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

    assert.match(report, /projection-runtime-compatibility-coverage@1/);
    assert.match(report, /No-Go/);
    assert.match(report, /requires-persisted-legacy-mirror/);
    assert.match(goal, /M22\.46 Projection Payload Runtime Compatibility Adapter Coverage/);
    assert.match(evidence, /Projection Payload Runtime Compatibility Adapter Coverage/);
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
