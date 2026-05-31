import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism Builder pane shell renderer boundary", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
  };
  const docs = readFileSync("docs/prism-builder-pane-shell-renderer-boundary.md", "utf8");
  const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const renderer = readFileSync("src/plugin/prism-builder-pane-shell-renderer.ts", "utf8");
  const previousDir = "reports/plugin-ui-browser-baseline/m25.55-prism-builder-dom-scroll-helper";
  const evidenceDir = "reports/plugin-ui-browser-baseline/m25.56-prism-builder-pane-shell-renderer";
  const previous = JSON.parse(readFileSync(`${previousDir}/report.json`, "utf8")) as BrowserReport;
  const report = JSON.parse(readFileSync(`${evidenceDir}/report.json`, "utf8")) as BrowserReport;

  it("keeps shell DOM in the renderer while Modal owns state and lifecycle transitions", () => {
    assert.match(renderer, /atom-prism-builder-header/);
    assert.match(renderer, /atom-prism-builder-mobile-tabs/);
    assert.match(renderer, /atom-prism-builder-layout is-\$\{spec\.pane\}/);
    assert.match(renderer, /atom-prism-builder-config/);
    assert.match(renderer, /atom-prism-builder-preview/);
    assert.match(renderer, /spec\.onPaneChange\(pane\)/);
    assert.doesNotMatch(renderer, /switchPrismBuilderPaneScrollTops|renderPreservingScroll|schedulePreviewRefresh|renderPrismBuilderFooter/);

    assert.match(modal, /renderPrismBuilderPaneShell\(contentEl/);
    assert.match(modal, /onPaneChange: \(pane\) => this\.selectPane\(pane\)/);
    assert.match(modal, /switchPrismBuilderPaneScrollTops/);
    assert.match(modal, /renderPreservingScroll/);
    assert.match(modal, /schedulePreviewRefresh\(0\)/);
    assert.match(modal, /renderPrismBuilderFooter/);
    assert.doesNotMatch(modal, /private renderPaneButton/);
  });

  it("archives a repeatable browser gate with M25.55 screenshot parity", () => {
    assert.match(packageJson.scripts?.["capture:ui-pane-shell-renderer"] ?? "", /m25\.56-prism-builder-pane-shell-renderer/);
    assert.deepEqual(report.summary, { total: 9, passed: 9, failed: 0 });
    assert.deepEqual(
      report.screenshots.map(({ id, bytes, sha256 }) => ({ id, bytes, sha256 })),
      previous.screenshots.map(({ id, bytes, sha256 }) => ({ id, bytes, sha256 }))
    );

    const mobile = report.checks.find((check) => check.id === "builder.mobile.panes");
    assert.ok(mobile?.details);
    assert.equal(mobile.details.before.contentTop, 160);
    assert.equal(mobile.details.config.contentTop, 160);
    assert.equal(mobile.details.preview.contentTop, mobile.details.after.contentTop);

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

interface BrowserReport {
  summary: { total: number; passed: number; failed: number };
  screenshots: Array<{ id: string; file: string; bytes: number; sha256: string }>;
  checks: Array<{ id: string; details?: Record<string, any> }>;
}
