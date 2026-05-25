import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("settings mobile UI", () => {
  const styles = readFileSync("styles.css", "utf8");
  const settingsSource = readFileSync("src/settings/SettingsTab.ts", "utf8");

  it("styles settings tabs as wrapping touch targets", () => {
    assert.match(settingsSource, /atom-settings-tabs-container/);
    assert.match(settingsSource, /atom-settings-tab-btn/);
    assert.match(styles, /\.atom-settings-tabs-container[\s\S]*flex-wrap: wrap/);
    assert.match(styles, /\.atom-settings-tab-btn[\s\S]*min-height: 40px[\s\S]*white-space: normal/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-settings-tabs-container[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-settings-tab-btn[\s\S]*min-height: 44px/);
  });

  it("keeps the settings app graph inside mobile viewport constraints", () => {
    assert.match(styles, /\.atom-settings-app-surface,[\s\S]*\.atom-settings-contract-surface[\s\S]*overflow: hidden/);
    assert.match(settingsSource, /atom-settings-health-strip/);
    assert.match(settingsSource, /atom-settings-contract-cards/);
    assert.match(settingsSource, /Prism 预设/);
    assert.doesNotMatch(settingsSource, /createEl\("table"/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-settings-app-surface \.atom-app-overview-toolbar input\[type="search"\][\s\S]*width: 100%/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-settings-app-surface \.atom-app-graph-metrics[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-app-graph-inspector[\s\S]*position: static/);
    assert.match(styles, /\.atom-settings-contract-card-summary[\s\S]*grid-template-columns: minmax\(0, 1fr\) auto/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-settings-contract-card-summary[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
  });

  it("updates the settings health strip through the runtime status subscription", () => {
    assert.match(settingsSource, /unsubscribeStatus/);
    assert.match(settingsSource, /plugin\.runtime\.subscribeStatus/);
    assert.match(settingsSource, /panel\.toggleClass/);
    assert.match(settingsSource, /hide\(\): void/);
  });
});
