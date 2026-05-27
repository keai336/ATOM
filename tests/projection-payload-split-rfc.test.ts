import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { INDEX_SCHEMA_VERSION, PARSER_VERSION, PROJECTION_VERSIONS } from "../src/constants";

describe("Projection Payload Split V1 RFC", () => {
  const rfcPath = "docs/rfcs/projection-payload-split-v1.md";
  const rfc = readFileSync(rfcPath, "utf8");
  const m22Goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
  const semanticDictionary = readFileSync("docs/concepts/semantic-system.md", "utf8");
  const evidenceIndex = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");
  const builtinProjections = readFileSync("src/projection/builtin-projections.ts", "utf8");
  const dualWriteReport = readFileSync("reports/m22.39-projection-payload-dual-write-rebuild-2026-05-27.zh.md", "utf8");

  it("exists as a docs-first RFC with a stable proposed payload schema", () => {
    assert.equal(existsSync(rfcPath), true);
    assert.match(rfc, /projection-payload@2/);
    assert.match(rfc, /proposal \/ docs-first/);
    assert.match(rfc, /legacy flattened/);
    assert.match(rfc, /不刷新 release zip/);
  });

  it("documents layered ownership instead of app semantics in Core", () => {
    for (const term of [
      "common",
      "app.wallet",
      "app.project",
      "app.livingCost",
      "legacy",
      "walletSummary",
      "projectSummary",
      "financeDailySummary",
      "financeCategorySummary",
      "livingCostSummary",
      "Field Catalog",
      "payloadPath",
      "legacyFlattened"
    ]) {
      assert.match(rfc, new RegExp(escapeRegExp(term)));
    }
    assert.match(rfc, /Prism Core 不因 payload split 获得钱包、项目、生活成本等业务含义/);
  });

  it("records unchanged versions for the RFC stage before the later dual-write implementation", () => {
    assert.equal(PARSER_VERSION, "1.0.2");
    assert.equal(INDEX_SCHEMA_VERSION, 4);

    assert.match(rfc, /M22\.33 不 bump 任何版本/);
    assert.match(rfc, /`PROJECTION_VERSIONS`/);
    assert.match(rfc, /`PARSER_VERSION`/);
    assert.match(rfc, /`INDEX_SCHEMA_VERSION`/);
    assert.match(rfc, /`PRISM_SCHEMA_V1`/);

    assert.equal(PROJECTION_VERSIONS.walletSummary, "10");
    assert.equal(PROJECTION_VERSIONS.projectSummary, "12");
    assert.equal(PROJECTION_VERSIONS.financeDailySummary, "7");
    assert.equal(PROJECTION_VERSIONS.financeCategorySummary, "3");
    assert.equal(PROJECTION_VERSIONS.livingCostSummary, "7");
    assert.match(dualWriteReport, /M22\.39/);
    assert.match(dualWriteReport, /\| `walletSummary` \| `9` \| `10` \|/);
    assert.match(dualWriteReport, /\| `projectSummary` \| `11` \| `12` \|/);
  });

  it("records version, rebuild, and compatibility requirements before payload migration", () => {
    for (const term of [
      "dual-write",
      "bump 受影响 namespace 的 `PROJECTION_VERSIONS`",
      "rebuild namespaces",
      "readProjectionField",
      "V1 flattened",
      "V2 envelope",
      "cache rebuild",
      "migration plan"
    ]) {
      assert.match(rfc, new RegExp(escapeRegExp(term)));
    }
  });

  it("records the legacy flattened implementation that preceded the V2 writer", () => {
    assert.match(builtinProjections, /function objectSummaryProjection/);
    assert.match(builtinProjections, /createProjectionPayloadV2/);
    assert.match(builtinProjections, /const legacy = \{/);
    assert.match(builtinProjections, /currentBalance/);
    assert.match(builtinProjections, /expectedEffort/);
    assert.match(builtinProjections, /projectTag/);
    assert.match(builtinProjections, /namespaceVersion\(namespace\)/);
  });

  it("links the RFC from M22 goal, semantic dictionary, and current evidence", () => {
    for (const content of [m22Goal, semanticDictionary, evidenceIndex]) {
      assert.match(content, /projection-payload-split-v1\.md/);
      assert.match(content, /Projection Payload Split/i);
    }
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
