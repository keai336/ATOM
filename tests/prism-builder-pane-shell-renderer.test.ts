import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { renderPrismBuilderPaneShell } from "../src/plugin/prism-builder-pane-shell-renderer";
import { FakeElement } from "./test-utils";

describe("Prism Builder pane shell renderer", () => {
  it("renders the existing header, tabs, layout, and preview hosts in stable order", () => {
    const content = new FakeElement();
    const paneChanges: string[] = [];
    const shell = renderPrismBuilderPaneShell(content as unknown as HTMLElement, {
      title: "编辑棱镜视图",
      sourceLabel: "我的预设",
      dirty: true,
      pane: "config",
      onPaneChange: (pane) => paneChanges.push(pane),
      renderSemanticSummary: (container) => container.createDiv({ cls: "atom-prism-builder-global-summary" }),
      renderConfig: (container) => container.createDiv({ cls: "config-marker" })
    });

    assert.deepEqual(content.children.map((child) => [...child.classes][0]), [
      "atom-prism-builder-header",
      "atom-prism-builder-mobile-tabs",
      "atom-prism-builder-global-summary",
      "atom-prism-builder-layout"
    ]);
    assert.equal(content.findByTag("h2")?.textContent, "编辑棱镜视图");
    assert.equal(content.findByClass("atom-prism-builder-schema")?.textContent, "prism@1 · 我的预设（已修改）");
    assert.ok(content.findByClass("atom-prism-builder-layout")?.classes.has("is-config"));
    assert.ok(content.findByClass("atom-prism-builder-config")?.findByClass("config-marker"));
    assert.equal(content.findByClass("atom-prism-builder-section-title")?.textContent, "结果预览");
    assert.equal(content.findByTag("summary")?.textContent, "Markdown");
    assert.equal(shell.facetsHost, content.findByClass("atom-prism-builder-facet-options"));
    assert.equal(shell.previewMetaHost, content.findByClass("atom-prism-builder-preview-meta"));
    assert.equal(shell.previewHost, content.findByClass("atom-prism-builder-result"));
    assert.equal(shell.sourceHost, content.findByTag("pre"));

    const tabs = content.findByClass("atom-prism-builder-mobile-tabs");
    assert.ok(tabs);
    assert.equal(tabs.children.length, 2);
    assert.ok(tabs.children[0].classes.has("is-active"));
    assert.ok(!tabs.children[1].classes.has("is-active"));
    tabs.children[1].click();
    assert.deepEqual(paneChanges, ["preview"]);
  });

  it("keeps pane state transitions and scroll restoration in the Modal", () => {
    const renderer = readFileSync("src/plugin/prism-builder-pane-shell-renderer.ts", "utf8");
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");

    assert.match(renderer, /spec\.onPaneChange\(pane\)/);
    assert.doesNotMatch(renderer, /switchPrismBuilderPaneScrollTops|renderPreservingScroll|capturePrismBuilderScrollState|restorePrismBuilderScrollState/);
    assert.match(modal, /onPaneChange: \(pane\) => this\.selectPane\(pane\)/);
    assert.match(modal, /private selectPane\(pane: PrismBuilderPane\): void/);
    assert.match(modal, /switchPrismBuilderPaneScrollTops\(this\.paneContentTops, this\.pane, this\.contentEl\.scrollTop, pane\)/);
    assert.match(modal, /this\.renderPreservingScroll\(transition\.restoreContentTop\)/);
  });
});
