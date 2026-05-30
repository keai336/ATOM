import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("CSS ownership guardrail", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/check-css-ownership.mjs", "utf8");
  const ownership = readFileSync("docs/ui-css-ownership.md", "utf8");

  it("exposes a repeatable CSS ownership check", () => {
    assert.equal(packageJson.scripts?.["check:css-ownership"], "node scripts/check-css-ownership.mjs");
    assert.match(script, /ownershipRules/);
    assert.match(script, /extractClassSelectors/);
    assert.match(script, /docs\/ui-css-ownership\.md/);
  });

  it("documents the selector ownership rules used by the checker", () => {
    for (const token of [
      "shared-view-shell",
      "plugin-shell",
      "uicore-primitives",
      "query-script-prism",
      "app-surfaces",
      ".atom-prism",
      ".atom-uicore",
      ".atom-finance",
      "npm run check:css-ownership"
    ]) {
      assert.match(ownership, new RegExp(escapeRegExp(token)));
    }
  });

  it("covers every atom selector in styles.css with an ownership prefix", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-css-ownership-"));
    const jsonPath = join(dir, "css-ownership.json");

    const output = execFileSync(process.execPath, [
      "scripts/check-css-ownership.mjs",
      "--json",
      jsonPath
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      status: string;
      selectors: { atom: number; uncovered: string[] };
      docs: { missing: string[] };
    };

    assert.match(output, /CSS ownership check passed/);
    assert.equal(report.status, "pass");
    assert.equal(report.selectors.uncovered.length, 0);
    assert.equal(report.docs.missing.length, 0);
    assert.ok(report.selectors.atom > 500);
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
