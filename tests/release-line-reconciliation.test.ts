import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../src/constants";
import { PRISM_SCHEMA_V1 } from "../src/prism/prism-spec";

describe("release line reconciliation", () => {
  const report = readFileSync("reports/m22.37-release-line-reconciliation-2026-05-27.zh.md", "utf8");
  const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
  const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

  it("records rc9 as the signed artifact at the reconciliation decision and rc10 as its next package line", () => {
    assert.match(report, /dist\/atom-1\.3\.0-rc\.9\.zip/);
    assert.match(report, /1\.3\.0-rc\.10/);
    assert.match(report, /不能覆盖 `dist\/atom-1\.3\.0-rc\.9\.zip`/);
    assert.match(report, /M22\.13-M22\.36/);
    assert.match(goal, /M22\.37 Release Line Reconciliation/);
    assert.match(evidence, /Release Line Reconciliation/);
  });

  it("records that the reconciliation slice itself did not require persistent schema bumps", () => {
    assert.equal(PARSER_VERSION, "1.0.2");
    assert.equal(INDEX_SCHEMA_VERSION, 4);
    assert.equal(PRISM_SCHEMA_V1, "prism@1");

    for (const invariant of [
      "PARSER_VERSION",
      "INDEX_SCHEMA_VERSION",
      "PROJECTION_VERSIONS",
      "PRISM_SCHEMA_V1"
    ]) {
      assert.match(report, new RegExp(invariant));
    }
  });

  it("lists the full release gates required before productizing the source line", () => {
    for (const gate of [
      "npm run typecheck",
      "npm test",
      "npm run audit:semantic-boundary",
      "npm run audit:bundle-budget",
      "npm run audit:release-package",
      "npm run audit:install-simulation",
      "npm run audit:acceptance-install",
      "npm run audit:perf-budget",
      "npm run smoke:ui",
      "npm run export:app",
      "npm run parity:check"
    ]) {
      assert.match(report, new RegExp(gate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  });
});
