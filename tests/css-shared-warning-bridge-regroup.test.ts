import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("CSS shared warning bridge regroup", () => {
  const pluginSettings = readFileSync("styles-src/60-plugin-settings-contract-graph.css", "utf8");
  const sharedWarningBridge = readFileSync("styles-src/62-shared-warning-bridge.css", "utf8");
  const sourceModules = readFileSync("scripts/css-source-modules.mjs", "utf8");
  const before = JSON.parse(readFileSync("reports/plugin-ui-browser-baseline/m25.50-plugin-shell-foundation-regroup/report.json", "utf8")) as BrowserReport;
  const after = JSON.parse(readFileSync("reports/plugin-ui-browser-baseline/m25.51-shared-warning-bridge-regroup/report.json", "utf8")) as BrowserReport;

  it("extracts the standalone shared warning selector into an adjacent module", () => {
    assert.doesNotMatch(pluginSettings, /\.atom-warning/);
    assert.match(sharedWarningBridge, /\.atom-warning/);
    assert.match(sharedWarningBridge, /color: var\(--color-orange\)/);
    assert.match(sharedWarningBridge, /overflow-wrap: anywhere/);
    assert.match(sourceModules, /order: 62,\s+id: "shared-warning-bridge"/);
  });

  it("makes the retained plugin settings graph and extracted bridge owner-pure", () => {
    const output = execFileSync(process.execPath, ["scripts/check-css-owner-pure-plan.mjs"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });

    assert.match(output, /plugin-settings-contract-graph: owner-pure, 106 atom selectors, owners plugin-shell/);
    assert.match(output, /shared-warning-bridge: owner-pure, 1 atom selectors, owners shared-view-shell/);
    assert.match(output, /19 modules, 6 mixed, 12 owner-pure, 596\/596 atom selectors classified/);
  });

  it("keeps the M25.50 Prism Builder screenshot evidence pixel-identical", () => {
    assert.deepEqual(before.summary, { total: 9, passed: 9, failed: 0 });
    assert.deepEqual(after.summary, { total: 9, passed: 9, failed: 0 });
    assert.deepEqual(
      after.screenshots.map(({ id, bytes, sha256 }) => ({ id, bytes, sha256 })),
      before.screenshots.map(({ id, bytes, sha256 }) => ({ id, bytes, sha256 }))
    );
  });
});

interface BrowserReport {
  summary: { total: number; passed: number; failed: number };
  screenshots: Array<{ id: string; bytes: number; sha256: string }>;
}
