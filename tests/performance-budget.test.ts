import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("performance budget guardrails", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/audit-performance-budget.mjs", "utf8");

  it("exposes a strict repeatable performance budget command", () => {
    assert.equal(packageJson.scripts?.["audit:perf-budget"], "node --import tsx scripts/audit-performance-budget.mjs --strict");
    for (const id of ["parse-index", "projection-rebuild", "consumer-queries", "prism-executor", "uicore-render"]) {
      assert.match(script, new RegExp(id));
    }
    assert.match(script, /createSyntheticSnapshots/);
    assert.match(script, /plugin-performance-budget-/);
  });

  it("generates machine-readable performance evidence within current budgets", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-perf-"));
    const jsonPath = join(dir, "perf.json");
    const mdPath = join(dir, "perf.md");

    execFileSync(process.execPath, [
      "--import",
      "tsx",
      "scripts/audit-performance-budget.mjs",
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--files",
      "80",
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      summary: { failed: number; total: number };
      checks: Array<{ id: string; status: string; elapsedMs: number; maxMs: number }>;
    };
    assert.equal(report.summary.failed, 0);
    assert.equal(report.summary.total, 5);
    for (const id of ["parse-index", "projection-rebuild", "consumer-queries", "prism-executor", "uicore-render"]) {
      const check = report.checks.find((item) => item.id === id);
      assert.ok(check, `${id} should be reported`);
      assert.equal(check.status, "pass");
      assert.ok(check.elapsedMs <= check.maxMs);
    }
    assert.match(readFileSync(mdPath, "utf8"), /Plugin Performance Budget Report/);
  });
});
