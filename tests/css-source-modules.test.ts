import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("CSS source modules guardrail", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/check-css-source-modules.mjs", "utf8");
  const docs = readFileSync("docs/ui-css-source-modules.md", "utf8");

  it("exposes a repeatable CSS source module plan check", () => {
    assert.equal(packageJson.scripts?.["check:css-source-modules"], "node scripts/check-css-source-modules.mjs");
    assert.match(script, /sourceModules/);
    assert.match(script, /styles-src/);
    assert.match(script, /planned-only/);
  });

  it("documents the planned module order and single stylesheet output rule", () => {
    for (const token of [
      "theme-tokens",
      "shared-view-shell",
      "plugin-shell",
      "uicore-primitives",
      "query-script-prism",
      "app-surfaces",
      "responsive-compat",
      "styles-src/00-theme-tokens.css",
      "styles-src/50-app-surfaces.css",
      "styles.css",
      "npm run check:css-source-modules",
      "1.3.0-rc.19"
    ]) {
      assert.match(docs, new RegExp(escapeRegExp(token)));
    }
  });

  it("passes while styles.css remains the canonical packaged stylesheet", () => {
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
    assert.equal(report.mode, "planned-only");
    assert.equal(report.output, "styles.css");
    assert.equal(report.failures.length, 0);
    assert.ok(report.modules.length >= 7);
    assert.ok(report.modules.every((module) => module.source.startsWith("styles-src/")));
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
