import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

describe("UI CSS browser screenshot baseline", () => {
  const baselineDir = "reports/plugin-ui-browser-baseline/m25.49-css-pane-prerequisite";
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
  };
  const script = readFileSync("scripts/smoke-ui-browser.mjs", "utf8");
  const docs = readFileSync("docs/ui-css-browser-screenshot-baseline.md", "utf8");
  const report = JSON.parse(readFileSync(`${baselineDir}/report.json`, "utf8")) as {
    summary: { total: number; passed: number; failed: number };
    screenshots: Array<{
      id: string;
      checkId: string;
      phase: string;
      viewport: { width: number; height: number };
      file: string;
      bytes: number;
      sha256: string;
    }>;
  };

  it("exposes an explicit baseline capture command without changing default smoke behavior", () => {
    assert.equal(packageJson.scripts?.["smoke:ui"], "node scripts/smoke-ui-browser.mjs");
    assert.match(packageJson.scripts?.["capture:ui-css-baseline"] ?? "", /--screenshot-dir reports\/plugin-ui-browser-baseline\/m25\.49-css-pane-prerequisite/);
    assert.match(script, /--screenshot-dir/);
    assert.match(script, /createHash\("sha256"\)/);
    assert.match(script, /\.atom-prism-builder-modal/);
  });

  it("stores the desktop config and mobile config/preview fixture evidence", () => {
    assert.deepEqual(report.summary, { total: 9, passed: 9, failed: 0 });
    assert.deepEqual(
      report.screenshots.map(({ id, checkId, phase, viewport }) => ({ id, checkId, phase, viewport })),
      [
        {
          id: "prism-builder-desktop-config",
          checkId: "builder.desktop.scroll",
          phase: "before",
          viewport: { width: 1280, height: 640 }
        },
        {
          id: "prism-builder-mobile-config",
          checkId: "builder.mobile.panes",
          phase: "before",
          viewport: { width: 430, height: 860 }
        },
        {
          id: "prism-builder-mobile-preview",
          checkId: "builder.mobile.panes",
          phase: "after",
          viewport: { width: 430, height: 860 }
        }
      ]
    );

    for (const screenshot of report.screenshots) {
      assert.match(screenshot.file, /^reports\/plugin-ui-browser-baseline\/m25\.49-css-pane-prerequisite\/.+\.png$/);
      assert.equal(statSync(screenshot.file).size, screenshot.bytes);
      assert.ok(screenshot.bytes > 0);
      assert.match(screenshot.sha256, /^[a-f0-9]{64}$/);
      assert.equal(readFileSync(screenshot.file).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    }
  });

  it("documents the fixture-level and release-level evidence boundary", () => {
    assert.match(docs, /npm run capture:ui-css-baseline/);
    assert.match(docs, /fixture-level browser evidence/);
    assert.match(docs, /npm run audit:ui-screenshots -- --strict/);
    assert.match(docs, /Pane-shell or scroll-restoration maintenance/);
    assert.match(docs, /npm run capture:ui-dom-scroll-helper/);
    assert.match(docs, /all three screenshot hashes identical to M25\.54/);
    assert.match(docs, /npm run capture:ui-pane-shell-renderer/);
    assert.match(docs, /all three screenshot hashes identical to M25\.55/);
    assert.match(docs, /npm run capture:ui-affected-surfaces/);
    assert.match(docs, /desktop\/mobile fixture evidence for diary, profile, compass, wallet, living-cost, and finance surfaces/);
    assert.match(docs, /npm run capture:ui-app-profile-finance-segmentation/);
    assert.match(docs, /12 affected-surface screenshot hashes identical to M25\.59/);
  });
});
