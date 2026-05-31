import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("CSS owner-pure planning guardrail", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const checker = readFileSync("scripts/check-css-owner-pure-plan.mjs", "utf8");
  const ownershipChecker = readFileSync("scripts/check-css-ownership.mjs", "utf8");
  const rules = readFileSync("scripts/css-ownership-rules.mjs", "utf8");
  const docs = readFileSync("docs/ui-css-owner-pure-plan.md", "utf8");

  it("shares one ownership-rule inventory across coverage and planning checks", () => {
    assert.equal(packageJson.scripts?.["check:css-owner-pure-plan"], "node scripts/check-css-owner-pure-plan.mjs");
    assert.match(checker, /css-ownership-rules\.mjs/);
    assert.match(ownershipChecker, /css-ownership-rules\.mjs/);
    assert.match(rules, /ownershipRules/);
    assert.match(rules, /ownershipRuleForSelector/);
  });

  it("documents the evidence-first mixed-module baseline and regrouping boundary", () => {
    for (const token of [
      "M25.44",
      "evidence-first",
      "selector order",
      "npm run check:css-owner-pure-plan",
      "theme-tokens",
      "responsive-compact",
      "plugin-builder-workflow",
      "app-label-bridge",
      "plugin-shell-foundation",
      "shared-warning-bridge",
      "1.3.0-rc.19",
      "1.3.0-rc.20"
    ]) {
      assert.match(docs, new RegExp(escapeRegExp(token)));
    }
  });

  it("classifies the current source-order inventory without changing CSS", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-css-owner-pure-plan-"));
    const jsonPath = join(dir, "css-owner-pure-plan.json");

    const output = execFileSync(process.execPath, [
      "scripts/check-css-owner-pure-plan.mjs",
      "--json",
      jsonPath
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      status: string;
      selectors: {
        rootAtom: number;
        sourceAtom: number;
        repeatedAcrossModules: number;
        uncovered: string[];
        sourceOnly: string[];
        rootOnly: string[];
      };
      modules: Array<{ classification: string }>;
      failures: string[];
    };

    assert.match(output, /CSS owner-pure planning check passed: 19 modules, 6 mixed, 12 owner-pure, 596\/596 atom selectors classified/);
    assert.equal(report.status, "pass");
    assert.equal(report.selectors.rootAtom, 596);
    assert.equal(report.selectors.sourceAtom, 596);
    assert.ok(report.selectors.repeatedAcrossModules > 0);
    assert.deepEqual(report.selectors.uncovered, []);
    assert.deepEqual(report.selectors.sourceOnly, []);
    assert.deepEqual(report.selectors.rootOnly, []);
    assert.equal(report.modules.filter((module) => module.classification === "token-only").length, 1);
    assert.equal(report.modules.filter((module) => module.classification === "mixed").length, 6);
    assert.equal(report.modules.filter((module) => module.classification === "owner-pure").length, 12);
    assert.equal(report.failures.length, 0);
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
