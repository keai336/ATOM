import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism Builder DOM scroll helper boundary", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
  };
  const docs = readFileSync("docs/prism-builder-dom-scroll-helper-boundary.md", "utf8");
  const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const helper = readFileSync("src/plugin/prism-builder-dom-scroll-state.ts", "utf8");
  const previousDir = "reports/plugin-ui-browser-baseline/m25.54-pane-shell-scroll-boundary";
  const evidenceDir = "reports/plugin-ui-browser-baseline/m25.55-prism-builder-dom-scroll-helper";
  const previous = JSON.parse(readFileSync(`${previousDir}/report.json`, "utf8")) as BrowserReport;
  const report = JSON.parse(readFileSync(`${evidenceDir}/report.json`, "utf8")) as BrowserReport;

  it("keeps DOM reads and writes behind a dedicated helper while Modal owns lifecycle timing", () => {
    assert.match(helper, /interface PrismBuilderScrollState/);
    assert.match(helper, /capturePrismBuilderScrollState/);
    assert.match(helper, /restorePrismBuilderScrollState/);
    assert.match(helper, /\.atom-prism-builder-config/);
    assert.match(helper, /\.atom-prism-builder-preview/);
    assert.match(modal, /capturePrismBuilderScrollState\(this\.contentEl\)/);
    assert.match(modal, /restorePrismBuilderScrollState\(this\.contentEl, scroll\)/);
    assert.match(modal, /requestAnimationFrame\(\(\) => \{/);
    assert.match(modal, /setTimeout\(\(\) => restorePrismBuilderScrollState\(this\.contentEl, scroll\), 0\)/);
    assert.doesNotMatch(modal, /private captureScrollState|private restoreScrollState/);
  });

  it("archives a repeatable browser gate with M25.54 screenshot parity", () => {
    assert.match(packageJson.scripts?.["capture:ui-dom-scroll-helper"] ?? "", /m25\.55-prism-builder-dom-scroll-helper/);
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
