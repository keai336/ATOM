import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism Builder pane shell scroll boundary", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
  };
  const docs = readFileSync("docs/prism-builder-pane-shell-scroll-boundary.md", "utf8");
  const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const paneState = readFileSync("src/plugin/prism-builder-pane-scroll-state.ts", "utf8");
  const smoke = readFileSync("scripts/smoke-ui-browser.mjs", "utf8");
  const fixture = readFileSync("scripts/fixtures/prism-ui-evidence.html", "utf8");
  const cssSource = readFileSync("styles-src/80-plugin-builder-workflow.css", "utf8");
  const styles = readFileSync("styles.css", "utf8");
  const evidenceDir = "reports/plugin-ui-browser-baseline/m25.54-pane-shell-scroll-boundary";
  const report = JSON.parse(readFileSync(`${evidenceDir}/report.json`, "utf8")) as {
    summary: { total: number; passed: number; failed: number };
    checks: Array<{ id: string; details?: Record<string, any> }>;
    screenshots: Array<{ file: string; bytes: number; sha256: string }>;
  };

  it("keeps independent pane content scroll state behind a Modal-bound helper", () => {
    assert.match(paneState, /PrismBuilderPaneScrollTops/);
    assert.match(paneState, /switchPrismBuilderPaneScrollTops/);
    assert.match(modal, /createPrismBuilderPaneScrollTops/);
    assert.match(modal, /switchPrismBuilderPaneScrollTops\(this\.paneContentTops, this\.pane, this\.contentEl\.scrollTop, pane\)/);
    assert.match(modal, /this\.renderPreservingScroll\(transition\.restoreContentTop\)/);
    assert.match(modal, /if \(contentTop !== undefined\) scroll\.contentTop = contentTop/);
  });

  it("keeps mobile tabs reachable without overlapping the sticky summary", () => {
    for (const css of [cssSource, styles]) {
      assert.match(css, /@media \(max-width: 640px\)[\s\S]*\.atom-prism-builder-mobile-tabs \{[\s\S]*position: sticky;[\s\S]*top: 0;[\s\S]*z-index: 5;/);
      assert.match(css, /@media \(max-width: 640px\)[\s\S]*\.atom-prism-builder-global-summary \{[\s\S]*top: 48px;/);
    }
  });

  it("archives a repeatable browser gate for mobile pane round trips", () => {
    assert.match(packageJson.scripts?.["capture:ui-pane-shell-boundary"] ?? "", /m25\.54-pane-shell-scroll-boundary/);
    assert.match(smoke, /Builder mobile config scroll was not restored after round trip/);
    assert.match(smoke, /Builder mobile preview scroll was not restored after round trip/);
    assert.match(fixture, /builderContentTopByPane/);
    assert.match(fixture, /renderBuilderPreservingScroll\(\(\) => \{/);
    assert.match(fixture, /\}, builderContentTopByPane\[pane\]\)/);

    assert.deepEqual(report.summary, { total: 9, passed: 9, failed: 0 });
    const mobile = report.checks.find((check) => check.id === "builder.mobile.panes");
    assert.ok(mobile?.details);
    assert.equal(mobile.details.before.contentTop, 160);
    assert.equal(mobile.details.before.tabsPosition, "sticky");
    assert.ok(mobile.details.before.summaryTop >= mobile.details.before.tabsBottom);
    assert.equal(mobile.details.config.contentTop, 160);
    assert.equal(mobile.details.preview.contentTop, mobile.details.after.contentTop);

    assert.equal(report.screenshots.length, 3);
    for (const screenshot of report.screenshots) {
      assert.equal(statSync(screenshot.file).size, screenshot.bytes);
      assert.match(screenshot.sha256, /^[a-f0-9]{64}$/);
      assert.equal(readFileSync(screenshot.file).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    }
  });

  it("documents the source-ahead version boundary without adding aliases", () => {
    assert.match(docs, /1\.3\.0-rc\.20/);
    assert.match(docs, /PARSER_VERSION` remains `1\.0\.2/);
  assert.match(docs, /does not refresh the signed `1\.3\.0-rc\.19` zip artifact/);
    assert.match(docs, /`Atom\*` compatibility aliases/);
  });
});
