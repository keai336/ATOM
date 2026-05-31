import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("CSS plugin shell foundation regroup", () => {
  const sharedFoundation = readFileSync("styles-src/10-shared-view-foundation.css", "utf8");
  const pluginShellFoundation = readFileSync("styles-src/12-plugin-shell-foundation.css", "utf8");
  const sourceModules = readFileSync("scripts/css-source-modules.mjs", "utf8");
  const before = JSON.parse(readFileSync("reports/plugin-ui-browser-baseline/m25.49-css-pane-prerequisite/report.json", "utf8")) as BrowserReport;
  const after = JSON.parse(readFileSync("reports/plugin-ui-browser-baseline/m25.50-plugin-shell-foundation-regroup/report.json", "utf8")) as BrowserReport;

  it("extracts disjoint diagnostics and status-bar rules into an adjacent module", () => {
    assert.doesNotMatch(sharedFoundation, /\.atom-diagnostics/);
    assert.doesNotMatch(sharedFoundation, /\.atom-status-bar/);
    assert.match(pluginShellFoundation, /\.atom-diagnostics/);
    assert.match(pluginShellFoundation, /\.atom-status-bar/);
    assert.match(pluginShellFoundation, /\.atom-status-bar\.is-indexing/);
    assert.match(pluginShellFoundation, /\.atom-status-bar\.is-dirty/);
    assert.match(pluginShellFoundation, /\.atom-status-bar\.is-failed/);
    assert.match(sourceModules, /order: 12,\s+id: "plugin-shell-foundation"/);
  });

  it("keeps the plugin shell foundation owner-pure without changing selector coverage", () => {
    const output = execFileSync(process.execPath, ["scripts/check-css-owner-pure-plan.mjs"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });

    assert.match(output, /plugin-shell-foundation: owner-pure, 2 atom selectors, owners plugin-shell/);
    assert.match(output, /19 modules, 6 mixed, 12 owner-pure, 596\/596 atom selectors classified/);
  });

  it("keeps the M25.49 Prism Builder screenshot baseline pixel-identical", () => {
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
