import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { describe, it } from "node:test";

describe("UI CSS affected-surface screenshot prerequisite", () => {
  const baselineDir = "reports/plugin-ui-browser-baseline/m25.59-css-affected-surface-prerequisite";
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
  };
  const script = readFileSync("scripts/smoke-ui-browser.mjs", "utf8");
  const fixture = readFileSync("scripts/fixtures/prism-ui-evidence.html", "utf8");
  const docs = readFileSync("docs/ui-css-affected-surface-screenshot-prerequisite.md", "utf8");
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

  it("exposes the explicit wider-surface capture command and browser checks", () => {
    assert.match(packageJson.scripts?.["capture:ui-affected-surfaces"] ?? "", /m25\.59-css-affected-surface-prerequisite/);
    assert.match(script, /affected\.desktop\.surfaces/);
    assert.match(script, /affected\.mobile\.surfaces/);
    assert.match(script, /affectedSurfaceScreenshotSpecs/);
    assert.match(script, /affectedSurfacesCheck/);
  });

  it("keeps the six representative surfaces visible in the fixture", () => {
    for (const surface of ["diary", "profile", "compass", "wallet", "living", "finance"]) {
      assert.match(fixture, new RegExp(`data-smoke-affected-${surface}`));
    }
    for (const selector of [
      "atom-diary-dashboard",
      "atom-profile-explanation",
      "atom-birthday-list",
      "atom-bill-list",
      "atom-cost-trend-chart",
      "atom-finance-legend"
    ]) {
      assert.match(fixture, new RegExp(selector));
    }
  });

  it("stores desktop and mobile PNG evidence for every affected surface", () => {
    assert.deepEqual(report.summary, { total: 11, passed: 11, failed: 0 });
    const affected = report.screenshots.filter(({ id }) => id.startsWith("affected-"));
    assert.equal(affected.length, 12);
    assert.deepEqual(
      affected.map(({ id }) => id),
      ["desktop", "mobile"].flatMap((viewport) =>
        ["diary", "profile", "compass", "wallet", "living-cost", "finance"].map(
          (surface) => `affected-${surface}-${viewport}`
        )
      )
    );
    for (const screenshot of affected) {
      assert.match(screenshot.file, /^reports\/plugin-ui-browser-baseline\/m25\.59-css-affected-surface-prerequisite\/.+\.png$/);
      assert.equal(statSync(screenshot.file).size, screenshot.bytes);
      assert.ok(screenshot.bytes > 0);
      assert.match(screenshot.sha256, /^[a-f0-9]{64}$/);
      assert.equal(readFileSync(screenshot.file).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    }
  });

  it("documents the prerequisite boundary without authorizing selector movement", () => {
    assert.match(docs, /npm run capture:ui-affected-surfaces/);
    assert.match(docs, /11\/11/);
    assert.match(docs, /12 affected-surface PNG files/);
    assert.match(docs, /does not authorize selector movement/);
    assert.match(docs, /`file:\/\/` local target/);
  });
});
