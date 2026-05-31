import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("CSS app profile finance source-segment split", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const moduleManifest = readFileSync("scripts/css-source-modules.mjs", "utf8");
  const docs = readFileSync("docs/ui-css-app-profile-finance-source-segment-implementation.md", "utf8");
  const before = readReport("reports/plugin-ui-browser-baseline/m25.59-css-affected-surface-prerequisite/report.json");
  const after = readReport("reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/report.json");
  const segments = [
    ["app-diary-surfaces", "styles-src/40-app-diary-surfaces.css"],
    ["uicore-segmented-primitives", "styles-src/41-uicore-segmented-primitives.css"],
    ["living-status-segmented-override", "styles-src/42-living-status-segmented-override.css"],
    ["app-profile-surfaces", "styles-src/43-app-profile-surfaces.css"],
    ["shared-module-shell", "styles-src/44-shared-module-shell.css"],
    ["app-bill-birthday-surfaces", "styles-src/45-app-bill-birthday-surfaces.css"],
    ["uicore-distribution-primitives", "styles-src/46-uicore-distribution-primitives.css"],
    ["app-cost-finance-surfaces", "styles-src/47-app-cost-finance-surfaces.css"]
  ];

  it("replaces the mixed source file with eight adjacent live modules", () => {
    assert.equal(existsSync("styles-src/40-app-profile-finance-surfaces.css"), false);
    for (const [index, [id, source]] of segments.entries()) {
      assert.ok(existsSync(source), `${source} should exist`);
      assert.match(moduleManifest, new RegExp(`order: ${40 + index},\\s+id: "${id}",\\s+source: "${source}"`));
    }
  });

  it("keeps generated styles.css byte-identical and the live audit green", () => {
    const styles = readFileSync("styles.css");
    assert.equal(createHash("sha256").update(styles).digest("hex"), "ab8f340027146204e062eb74e37f83e45a7f08680683319669591662dbfc1c17");
    const parity = execFileSync(process.execPath, ["scripts/build-css-modules.mjs", "--check"], {
      cwd: process.cwd(),
      encoding: "utf8"
    });
    const audit = execFileSync(process.execPath, ["scripts/audit-css-source-segment-proposal.mjs"], {
      cwd: process.cwd(),
      encoding: "utf8"
    });
    assert.match(parity, /CSS module parity check passed: 19 modules -> styles\.css/);
    assert.match(audit, /CSS source-segment audit passed: 8 segments, 129 rules, 99 atom selectors/);
  });

  it("keeps all affected-surface screenshot hashes identical to M25.59", () => {
    assert.deepEqual(before.summary, { total: 11, passed: 11, failed: 0 });
    assert.deepEqual(after.summary, { total: 11, passed: 11, failed: 0 });
    assert.deepEqual(affectedScreenshots(after), affectedScreenshots(before));
  });

  it("documents the source-order and version boundary", () => {
    assert.match(packageJson.scripts?.["capture:ui-app-profile-finance-segmentation"] ?? "", /m25\.60-css-app-profile-finance-segmentation/);
    assert.match(docs, /Generated `styles\.css` remains byte-identical/);
    assert.match(docs, /Keep orders `40` through `47` adjacent/);
    assert.match(docs, /living-status-segmented-override/);
    assert.match(docs, /Keep `atom@1\.3\.0-rc\.19`/);
  });
});

function readReport(path: string): BrowserReport {
  return JSON.parse(readFileSync(path, "utf8")) as BrowserReport;
}

function affectedScreenshots(report: BrowserReport): Array<{ id: string; bytes: number; sha256: string }> {
  return report.screenshots
    .filter(({ id }) => id.startsWith("affected-"))
    .map(({ id, bytes, sha256 }) => ({ id, bytes, sha256 }));
}

interface BrowserReport {
  summary: { total: number; passed: number; failed: number };
  screenshots: Array<{ id: string; bytes: number; sha256: string }>;
}
