import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("browser UI smoke contract", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const script = readFileSync("scripts/smoke-ui-browser.mjs", "utf8");
  const fixture = readFileSync("scripts/fixtures/prism-ui-evidence.html", "utf8");

  it("exposes a repeatable browser smoke command without bundling browser binaries", () => {
    assert.equal(packageJson.scripts?.["smoke:ui"], "node scripts/smoke-ui-browser.mjs");
    assert.match(packageJson.devDependencies?.["playwright-core"] ?? "", /^\^/);
    assert.match(script, /from "playwright-core"/);
    assert.match(script, /channel.*msedge/);
    assert.match(script, /channel.*chrome/);
  });

  it("covers the high-risk M18 UI surfaces with browser-level assertions", () => {
    for (const id of [
      "builder.desktop.scroll",
      "builder.desktop.controls",
      "builder.mobile.panes",
      "workflow.desktop.layout",
      "workflow.desktop.scroll",
      "workflow.mobile.panes",
      "appGraph.mobile.interaction",
      "settings.mobile.tabs",
      "finance.mobile.tabs",
      "affected.desktop.surfaces",
      "affected.mobile.surfaces"
    ]) {
      assert.match(script, new RegExp(id.replace(".", "\\.")));
    }
    assert.match(script, /scrollTop/);
    assert.match(script, /assertNoOverflow/);
    assert.match(script, /groupBy: link/);
    assert.match(script, /data-smoke-global-summary/);
    assert.match(script, /input\[type='date'\]/);
    assert.match(script, /data-smoke-enum-token-box/);
    assert.match(script, /atom-prism-builder-condition-range/);
    assert.match(script, /flexWrap/);
    for (const sourceFragment of [
      "aggregate: count",
      "visual: chart",
      "sortBy: date",
      "sortDir: asc",
      "absoluteSort: absolute",
      "evidence: panel",
      "title: 自定义标签分布",
      "limit: 20"
    ]) {
      assert.match(script, new RegExp(sourceFragment));
    }
  });

  it("keeps the fixture interactive enough for smoke regression checks", () => {
    for (const selector of [
      "data-smoke-groupby",
      "data-smoke-aggregate",
      "data-smoke-visual",
      "data-smoke-sort-by",
      "data-smoke-sort-dir",
      "data-smoke-absolute-sort",
      "data-smoke-evidence",
      "data-smoke-title",
      "data-smoke-limit",
      "data-smoke-global-summary",
      "data-smoke-execution-flow",
      "data-smoke-step-counts",
      "data-smoke-trace",
      "data-smoke-token-box",
      "data-smoke-date-filter",
      "data-smoke-number-range",
      "data-smoke-enum-token-box",
      "data-smoke-builder-pane",
      "data-smoke-workflow-pane",
      "data-smoke-workflow-mode",
      "data-smoke-workflow-action",
      "data-smoke-app-search",
      "data-smoke-app-node",
      "data-smoke-settings-tab",
      "data-smoke-finance-tab",
      "data-smoke-affected-diary",
      "data-smoke-affected-profile",
      "data-smoke-affected-compass",
      "data-smoke-affected-wallet",
      "data-smoke-affected-living",
      "data-smoke-affected-finance"
    ]) {
      assert.match(fixture, new RegExp(selector));
    }
    assert.match(fixture, /renderBuilderPreservingScroll/);
    assert.match(fixture, /renderWorkflowPreservingScroll/);
    assert.match(fixture, /data-smoke-summary-group/);
    assert.match(fixture, /data-smoke-source/);
  });
});
