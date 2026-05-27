import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { PROJECTION_VERSIONS } from "../src/constants";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine, projectionRegistryFingerprint } from "../src/projection/projection-engine";
import { isProjectionPayloadV2, projectionPayloadLegacyView } from "../src/projection/projection-payload";
import type { AtomRecord, ExtensionRecord, ObjectRecord } from "../src/types";

describe("Projection payload V2 dual-write", () => {
  it("writes V2 envelopes with namespace-owned app layers and legacy mirrors for all builtin projections", async () => {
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

    const registry = createDefaultProjectionRegistry();
    await new ProjectionEngine(store, registry).rebuildAll();

    const expectedVersions: Record<string, string> = {
      walletSummary: `walletSummary@${PROJECTION_VERSIONS.walletSummary}`,
      personSummary: `personSummary@${PROJECTION_VERSIONS.personSummary}`,
      projectSummary: `projectSummary@${PROJECTION_VERSIONS.projectSummary}`,
      taskSummary: `taskSummary@${PROJECTION_VERSIONS.taskSummary}`,
      financeDailySummary: `financeDailySummary@${PROJECTION_VERSIONS.financeDailySummary}`,
      financeCategorySummary: `financeCategorySummary@${PROJECTION_VERSIONS.financeCategorySummary}`,
      livingCostSummary: `livingCostSummary@${PROJECTION_VERSIONS.livingCostSummary}`
    };
    const records = await store.queryProjections({});
    for (const [namespace, version] of Object.entries(expectedVersions)) {
      const record = records.find((item) => item.namespace === namespace);
      assert.ok(record, `${namespace} should emit a persisted row for the fixture`);
      assert.equal(record.version, version);
      assert.equal(isProjectionPayloadV2(record.payload), true, `${namespace} should persist a V2 envelope`);
    }

    const daily = records.find((record) => record.namespace === "financeDailySummary")!.payload;
    assert.equal(daily.app && (daily.app as Record<string, Record<string, unknown>>).finance.amount, -40);
    assert.equal(projectionPayloadLegacyView(daily).amount, -40);
    const living = records.find((record) => record.namespace === "livingCostSummary")!.payload;
    assert.equal((living.app as Record<string, Record<string, unknown>>).livingCost.dailyAverage, -10);
    const wallet = records.find((record) => record.namespace === "walletSummary")!.payload;
    assert.ok((wallet.app as Record<string, Record<string, unknown>>).wallet);
    assert.equal((wallet.app as Record<string, unknown>).project, undefined);
  });

  it("fingerprints the rebuilt projection contract independently of parser and index schemas", () => {
    const fingerprint = projectionRegistryFingerprint(createDefaultProjectionRegistry());
    for (const [namespace, version] of Object.entries(PROJECTION_VERSIONS)) {
      assert.match(fingerprint, new RegExp(`${namespace}:${namespace}@${version}`));
    }
  });

  it("documents the post-rc10 payload migration and new-artifact boundary", () => {
    const report = readFileSync("reports/m22.39-projection-payload-dual-write-rebuild-2026-05-27.zh.md", "utf8");
    const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
    const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

    for (const document of [report, goal, evidence]) {
      assert.match(document, /M22\.39/);
      assert.match(document, /projection-payload@2/);
      assert.match(document, /rc10|rc\.10/i);
      assert.match(document, /新.*RC|新的 RC|新 RC/);
    }
    assert.match(report, /projectionFingerprint/);
    assert.match(report, /PROJECTION_VERSIONS/);
  });
});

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
