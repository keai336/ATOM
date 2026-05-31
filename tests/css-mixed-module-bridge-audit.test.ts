import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("CSS mixed-module bridge audit", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const docs = readFileSync("docs/ui-css-mixed-module-bridge-audit.md", "utf8");

  it("exposes a repeatable planning audit without authorizing selector moves", () => {
    assert.equal(packageJson.scripts?.["audit:css-mixed-bridges"], "node scripts/audit-css-mixed-module-bridges.mjs");
    assert.match(docs, /M25\.53 planning stop point/);
    assert.match(docs, /Do not directly move the remaining one-selector Builder overrides/);
    assert.match(docs, /intentional responsive overlay/);
  });

  it("groups the remaining mixed modules through the shared ownership rules", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-css-mixed-bridges-"));
    const jsonPath = join(dir, "css-mixed-bridges.json");
    const output = execFileSync(process.execPath, [
      "scripts/audit-css-mixed-module-bridges.mjs",
      "--json",
      jsonPath
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as BridgeReport;

    assert.match(output, /CSS mixed-module bridge audit passed: 19 modules, 6 mixed, 12 owner-pure, 596\/596 atom selectors classified/);
    assert.deepEqual(report.summary, {
      modules: 19,
      mixed: 6,
      ownerPure: 12,
      tokenOnly: 1,
      sourceSelectors: 596,
      rootSelectors: 596
    });
    assert.deepEqual(report.failures, []);
    assert.deepEqual(report.mixedModules.map((module) => module.id), [
      "app-summary-surfaces",
      "uicore-filter-prism-roster",
      "living-status-segmented-override",
      "uicore-calendar-query-script",
      "responsive-compact",
      "plugin-builder-workflow"
    ]);
  });

  it("keeps intentional overlay and Builder coupling visible", () => {
    assert.match(docs, /responsive-compact/);
    assert.match(docs, /plugin-builder-workflow/);
    assert.match(docs, /pane-shell/);
    assert.match(docs, /source-segment split/);
  });
});

interface BridgeReport {
  summary: {
    modules: number;
    mixed: number;
    ownerPure: number;
    tokenOnly: number;
    sourceSelectors: number;
    rootSelectors: number;
  };
  mixedModules: Array<{ id: string }>;
  failures: string[];
}
