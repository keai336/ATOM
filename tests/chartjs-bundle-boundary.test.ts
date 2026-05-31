import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("Chart.js bundle boundary audit", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/audit-chartjs-bundle-boundary.mjs", "utf8");
  const docs = readFileSync("docs/chartjs-bundle-boundary.md", "utf8");
  const adapter = readFileSync("src/view/chart-adapter.ts", "utf8");
  const engine = readFileSync("src/view/chart-engine.ts", "utf8");

  it("exposes a strict Chart.js boundary audit command", () => {
    assert.equal(packageJson.scripts?.["audit:chartjs-boundary"], "node scripts/audit-chartjs-bundle-boundary.mjs --strict");
    assert.match(script, /dynamicNamespace/);
    assert.match(script, /lazyNamedWrapper/);
    assert.match(docs, /M25\.63 implemented the lazy local named wrapper/);
    assert.match(adapter, /await import\("\.\/chart-engine"\)/);
    assert.match(engine, /from "chart\.js"/);
  });

  it("keeps runtime imports centralized and records the named-wrapper opportunity", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-chartjs-boundary-"));
    const jsonPath = join(dir, "chartjs.json");
    const mdPath = join(dir, "chartjs.md");

    execFileSync(process.execPath, [
      "scripts/audit-chartjs-bundle-boundary.mjs",
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      status: string;
      summary: { failures: number; potentialNamedWrapperSavingsBytes: number };
      boundary: {
        directChartJsImports: string[];
        annotationImports: string[];
        macroChartTypes: string[];
        localThresholdPlugin: string;
        esmChunkSplittingAuthorized: boolean;
      };
      probes: { dynamicNamespace: { bytes: number }; lazyNamedWrapper: { bytes: number } };
    };
    assert.equal(report.status, "pass");
    assert.equal(report.summary.failures, 0);
    assert.deepEqual(report.boundary.directChartJsImports, ["src/view/chart-engine.ts"]);
    assert.deepEqual(report.boundary.annotationImports, []);
    assert.deepEqual(report.boundary.macroChartTypes, ["bar", "doughnut", "line"]);
    assert.equal(report.boundary.localThresholdPlugin, "atomThresholds");
    assert.equal(report.boundary.esmChunkSplittingAuthorized, false);
    assert.ok(report.probes.lazyNamedWrapper.bytes < report.probes.dynamicNamespace.bytes);
    assert.ok(report.summary.potentialNamedWrapperSavingsBytes > 10 * 1024);
    assert.match(readFileSync(mdPath, "utf8"), /Chart\.js Bundle Boundary Audit/);
  });

  it("documents a tooling-only no-alias boundary", () => {
    assert.match(docs, /runtime source/);
    assert.match(docs, /Do not add `Atom\*` compatibility aliases/);
    assert.match(docs, /`LifeOS\*` remain the current supported names/);
  });
});
