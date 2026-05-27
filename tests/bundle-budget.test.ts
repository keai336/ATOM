import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("bundle and CSS budget guardrails", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/audit-bundle-budget.mjs", "utf8");
  const buildConfig = readFileSync("esbuild.config.mjs", "utf8");
  const ownership = readFileSync("docs/ui-css-ownership.md", "utf8");

  it("exposes a strict budget audit command", () => {
    assert.equal(packageJson.scripts?.["audit:bundle-budget"], "node scripts/audit-bundle-budget.mjs --strict");
    assert.match(script, /runtime-bundle/);
    assert.match(script, /stylesheet/);
    assert.match(script, /release-zip/);
    assert.match(script, /850 \* 1024/);
    assert.match(script, /130 \* 1024/);
    assert.match(buildConfig, /charset:\s*"utf8"/);
  });

  it("generates a machine-readable budget report within current limits", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-budget-"));
    const jsonPath = join(dir, "budget.json");
    const mdPath = join(dir, "budget.md");

    execFileSync(process.execPath, [
      "scripts/audit-bundle-budget.mjs",
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      summary: { failed: number };
      checks: Array<{ id: string; status: string; bytes: number | null; maxBytes: number }>;
    };
    assert.equal(report.summary.failed, 0);
    for (const id of ["runtime-bundle", "stylesheet"]) {
      const check = report.checks.find((item) => item.id === id);
      assert.ok(check);
      assert.notEqual(check.status, "fail");
      assert.equal(typeof check.bytes, "number");
      assert.ok((check.bytes ?? 0) <= check.maxBytes);
    }
    assert.match(readFileSync(mdPath, "utf8"), /Plugin Bundle Budget Report/);
  });

  it("documents UI and CSS ownership boundaries", () => {
    assert.match(ownership, /ViewKit stays below UICore/);
    assert.match(ownership, /\.atom-uicore-\*/);
    assert.match(ownership, /\.atom-prism-\*/);
    assert.match(ownership, /\.atom-workflow-\*/);
    assert.match(ownership, /npm run audit:bundle-budget/);
  });
});
