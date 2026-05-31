import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("CSS source modules guardrail", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/check-css-source-modules.mjs", "utf8");
  const buildScript = readFileSync("scripts/build-css-modules.mjs", "utf8");
  const moduleManifest = readFileSync("scripts/css-source-modules.mjs", "utf8");
  const docs = readFileSync("docs/ui-css-source-modules.md", "utf8");

  it("exposes repeatable CSS source module build and parity checks", () => {
    assert.equal(packageJson.scripts?.["check:css-source-modules"], "node scripts/check-css-source-modules.mjs");
    assert.equal(packageJson.scripts?.["build:css-modules"], "node scripts/build-css-modules.mjs");
    assert.match(moduleManifest, /sourceModules/);
    assert.match(moduleManifest, /styles-src/);
    assert.match(script, /source-modules/);
    assert.match(buildScript, /--check/);
    assert.match(buildScript, /out of sync/);
  });

  it("documents the source-order module build and single stylesheet output rule", () => {
    for (const token of [
      "theme-tokens",
      "shared-view-foundation",
      "app-label-bridge",
      "plugin-shell-foundation",
      "app-summary-surfaces",
      "uicore-filter-prism-roster",
      "app-diary-surfaces",
      "uicore-segmented-primitives",
      "living-status-segmented-override",
      "app-profile-surfaces",
      "shared-module-shell",
      "app-bill-birthday-surfaces",
      "uicore-distribution-primitives",
      "app-cost-finance-surfaces",
      "uicore-calendar-query-script",
      "plugin-settings-contract-graph",
      "shared-warning-bridge",
      "responsive-compact",
      "plugin-builder-workflow",
      "styles-src/00-theme-tokens.css",
      "styles-src/11-app-label-bridge.css",
      "styles-src/12-plugin-shell-foundation.css",
      "styles-src/40-app-diary-surfaces.css",
      "styles-src/47-app-cost-finance-surfaces.css",
      "styles-src/62-shared-warning-bridge.css",
      "styles-src/80-plugin-builder-workflow.css",
      "styles.css",
      "npm run build:css-modules",
      "npm run check:css-source-modules",
      "1.3.0-rc.19"
    ]) {
      assert.match(docs, new RegExp(escapeRegExp(token)));
    }
  });

  it("passes while styles.css is generated from source modules", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-css-source-modules-"));
    const jsonPath = join(dir, "css-source-modules.json");

    const output = execFileSync(process.execPath, [
      "scripts/check-css-source-modules.mjs",
      "--json",
      jsonPath
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      status: string;
      mode: string;
      output: string;
      modules: Array<{ id: string; source: string }>;
      failures: string[];
    };

    assert.match(output, /CSS source modules check passed/);
    assert.equal(report.status, "pass");
    assert.equal(report.mode, "source-modules");
    assert.equal(report.output, "styles.css");
    assert.equal(report.failures.length, 0);
    assert.ok(report.modules.length >= 9);
    assert.ok(report.modules.every((module) => module.source.startsWith("styles-src/")));

    const parityOutput = execFileSync(process.execPath, [
      "scripts/build-css-modules.mjs",
      "--check"
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    assert.match(parityOutput, /CSS module parity check passed/);
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
