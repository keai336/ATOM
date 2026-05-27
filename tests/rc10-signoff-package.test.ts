import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../src/constants";
import { PRISM_SCHEMA_V1 } from "../src/prism/prism-spec";

describe("rc10 signoff package", () => {
  const version = "1.3.0-rc.10";
  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const report = readFileSync("reports/m22.38-rc10-signoff-package-2026-05-27.zh.md", "utf8");
  const nextSourceReport = readFileSync("reports/m22.39-projection-payload-dual-write-rebuild-2026-05-27.zh.md", "utf8");
  const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
  const evidence = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

  it("retains rc10 as the signed artifact preceding the payload migration package", () => {
    assert.match(changelog, /## 1\.3\.0-rc\.10/);
    assert.ok(existsSync("dist/atom-1.3.0-rc.9.zip"), "rc9 evidence artifact should remain available");
    assert.ok(existsSync("dist/atom-1.3.0-rc.10.zip"), "rc10 signed candidate should be generated");
  });

  it("records persistent schema invariants of the signed artifact before post-rc10 projection work", () => {
    assert.equal(PARSER_VERSION, "1.0.2");
    assert.equal(INDEX_SCHEMA_VERSION, 4);
    assert.equal(PRISM_SCHEMA_V1, "prism@1");
    assert.match(report, /PARSER_VERSION = `?1\.0\.2`?/);
    assert.match(report, /INDEX_SCHEMA_VERSION = `?4`?/);
    assert.match(report, /PRISM_SCHEMA_V1 = `?prism@1`?/);
    assert.match(report, /PROJECTION_VERSIONS/);
    assert.match(nextSourceReport, /不覆盖 `dist\/atom-1\.3\.0-rc\.10\.zip`/);
    assert.match(nextSourceReport, /\| `walletSummary` \| `9` \| `10` \|/);
  });

  it("records the signoff artifact, gates, and continuation target", () => {
    assert.match(report, /dist\/atom-1\.3\.0-rc\.10\.zip/);
    assert.match(report, /Release package audit/);
    assert.match(report, /Acceptance install/);
    assert.match(report, /Projection Payload Dual-write And Rebuild/);
    assert.match(goal, /M22\.38 RC10 Signoff Package/);
    assert.match(evidence, /RC10 Signoff Package/);
  });
});
