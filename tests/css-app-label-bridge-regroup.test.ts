import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("CSS app label bridge regroup", () => {
  const sharedFoundation = readFileSync("styles-src/10-shared-view-foundation.css", "utf8");
  const appLabelBridge = readFileSync("styles-src/11-app-label-bridge.css", "utf8");
  const sourceModules = readFileSync("scripts/css-source-modules.mjs", "utf8");
  const uiCore = readFileSync("src/view/uicore.ts", "utf8");
  const before = JSON.parse(readFileSync("reports/plugin-ui-browser-baseline/m25.51-shared-warning-bridge-regroup/report.json", "utf8")) as BrowserReport;
  const after = JSON.parse(readFileSync("reports/plugin-ui-browser-baseline/m25.52-app-label-bridge-regroup/report.json", "utf8")) as BrowserReport;

  it("splits the app label selector from the shared declaration group", () => {
    assert.doesNotMatch(sharedFoundation, /\.atom-object-stat-label/);
    assert.match(appLabelBridge, /\.atom-object-stat-label/);
    assert.match(appLabelBridge, /color: var\(--text-muted\)/);
    assert.match(appLabelBridge, /font-size: 0\.82em/);
    assert.match(sourceModules, /order: 11,\s+id: "app-label-bridge"/);
    assert.match(uiCore, /createDiv\(\{ cls: "atom-object-stat-label", text: stat\.label \}\)/);
  });

  it("makes the retained shared foundation and extracted bridge owner-pure", () => {
    const output = execFileSync(process.execPath, ["scripts/check-css-owner-pure-plan.mjs"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });

    assert.match(output, /shared-view-foundation: owner-pure, 10 atom selectors, owners shared-view-shell/);
    assert.match(output, /app-label-bridge: owner-pure, 1 atom selectors, owners app-surfaces/);
    assert.match(output, /19 modules, 6 mixed, 12 owner-pure, 596\/596 atom selectors classified/);
  });

  it("keeps the M25.51 Prism Builder screenshot evidence pixel-identical", () => {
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
