import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("CSS app profile finance source-segment proposal", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const docs = readFileSync("docs/ui-css-app-profile-finance-source-segment-proposal.md", "utf8");

  it("exposes a planning-only audit without authorizing selector movement", () => {
    assert.equal(packageJson.scripts?.["audit:css-source-segments"], "node scripts/audit-css-source-segment-proposal.mjs");
    assert.match(docs, /M25\.57 docs-first planning gate/);
    assert.match(docs, /No selector movement is authorized/);
    assert.match(docs, /Prism Builder baseline is insufficient/);
    assert.match(docs, /Do not move selectors until the wider screenshot fixture exists/);
  });

  it("locks the source-order segments and scoped override stop rule", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-css-source-segments-"));
    const jsonPath = join(dir, "css-source-segments.json");
    const output = execFileSync(process.execPath, [
      "scripts/audit-css-source-segment-proposal.mjs",
      "--json",
      jsonPath
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as ProposalReport;

    assert.match(output, /CSS source-segment audit passed: 8 segments, 129 rules, 99 atom selectors/);
    assert.equal(report.status, "pass");
    assert.equal(report.target, "styles-src/40-47 app profile finance source segments");
    assert.equal(report.summary.lines, 795);
    assert.equal(report.summary.rules, 129);
    assert.equal(report.summary.atomSelectors, 99);
    assert.deepEqual(report.summary.ownerGroups.map((group) => [group.id, group.selectors.length]), [
      ["app-surfaces", 87],
      ["shared-view-shell", 6],
      ["uicore-primitives", 6]
    ]);
    assert.deepEqual(report.segments.map((segment) => segment.id), [
      "app-diary-surfaces",
      "uicore-segmented-primitives",
      "living-status-segmented-override",
      "app-profile-surfaces",
      "shared-module-shell",
      "app-bill-birthday-surfaces",
      "uicore-distribution-primitives",
      "app-cost-finance-surfaces"
    ]);
    assert.deepEqual(report.segments.map((segment) => segment.classification), [
      "owner-pure",
      "owner-pure",
      "scoped-cross-owner",
      "owner-pure",
      "owner-pure",
      "owner-pure",
      "owner-pure",
      "owner-pure"
    ]);
    assert.match(report.stopRule, /implementation-live/);
    assert.deepEqual(report.segments.map((segment) => segment.source), [
      "styles-src/40-app-diary-surfaces.css",
      "styles-src/41-uicore-segmented-primitives.css",
      "styles-src/42-living-status-segmented-override.css",
      "styles-src/43-app-profile-surfaces.css",
      "styles-src/44-shared-module-shell.css",
      "styles-src/45-app-bill-birthday-surfaces.css",
      "styles-src/46-uicore-distribution-primitives.css",
      "styles-src/47-app-cost-finance-surfaces.css"
    ]);
    assert.deepEqual(report.failures, []);
  });

  it("keeps the proposal separate from source CSS and generated output", () => {
    assert.match(docs, /does not change `styles-src\/`, generated `styles\.css`/);
    assert.match(docs, /Preserve the exact segment order/);
    assert.match(docs, /living-status-segmented-override/);
    assert.match(docs, /shared-module-shell/);
    assert.match(docs, /uicore-distribution-primitives/);
  });
});

interface ProposalReport {
  status: string;
  target: string;
  summary: {
    lines: number;
    rules: number;
    atomSelectors: number;
    ownerGroups: Array<{ id: string; selectors: string[] }>;
  };
  segments: Array<{ id: string; source: string; classification: string }>;
  stopRule: string;
  failures: string[];
}
