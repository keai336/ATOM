import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { INDEX_SCHEMA_VERSION, PARSER_VERSION, PROJECTION_VERSIONS } from "../src/constants";
import { PRISM_SCHEMA_V1 } from "../src/prism/prism-spec";

describe("rc11 projection payload signoff package", () => {
  const version = "1.3.0-rc.11";
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const report = readFileSync("reports/m22.40-rc11-projection-payload-signoff-2026-05-27.zh.md", "utf8");
  const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
  const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

  it("retains the signed rc11 package and rc10 evidence after later runtime bumps", () => {
    assert.match(changelog, /## 1\.3\.0-rc\.11/);
    assert.ok(existsSync("dist/atom-1.3.0-rc.10.zip"), "rc10 evidence artifact should remain available");
    assert.ok(existsSync("dist/atom-1.3.0-rc.11.zip"), "rc11 signed candidate should be generated");
  });

  it("packages the projection payload migration without unrelated schema bumps", () => {
    assert.equal(PARSER_VERSION, "1.0.2");
    assert.equal(INDEX_SCHEMA_VERSION, 4);
    assert.equal(PRISM_SCHEMA_V1, "prism@1");
    assert.equal(PROJECTION_VERSIONS.walletSummary, "10");
    assert.equal(PROJECTION_VERSIONS.projectSummary, "12");
    assert.equal(PROJECTION_VERSIONS.livingCostSummary, "7");
    assert.match(report, /projection-payload@2/);
    assert.match(report, /projectionFingerprint/);
    assert.match(report, /dist\/atom-1\.3\.0-rc\.11\.zip/);
  });

  it("links the signoff package into the active goal and evidence line", () => {
    assert.match(goal, /M22\.40 RC11 Projection Payload Signoff/);
    assert.match(evidence, /RC11 Projection Payload Signoff/);
    assert.match(evidence, /dist\/atom-1\.3\.0-rc\.11\.zip/);
    assert.match(report, /332\/332/);
    assert.match(report, /13\/13/);
    assert.match(report, /19\/19/);
    assert.match(report, /12\/12/);
    assert.match(report, /137\.8ms/);
    assert.match(report, /COMPLETE/);
  });
});
