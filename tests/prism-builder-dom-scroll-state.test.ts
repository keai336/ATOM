import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  capturePrismBuilderScrollState,
  restorePrismBuilderScrollState
} from "../src/plugin/prism-builder-dom-scroll-state";

describe("Prism Builder DOM scroll state", () => {
  it("captures and restores outer content plus both inner panes", () => {
    const config = { scrollTop: 180 };
    const preview = { scrollTop: 64 };
    const content = scrollContent(24, {
      ".atom-prism-builder-config": config,
      ".atom-prism-builder-preview": preview
    });

    const scroll = capturePrismBuilderScrollState(content);
    assert.deepEqual(scroll, {
      contentTop: 24,
      configTop: 180,
      previewTop: 64
    });

    content.scrollTop = 0;
    config.scrollTop = 0;
    preview.scrollTop = 0;
    restorePrismBuilderScrollState(content, scroll);

    assert.equal(content.scrollTop, 24);
    assert.equal(config.scrollTop, 180);
    assert.equal(preview.scrollTop, 64);
  });

  it("falls back to zero and restores safely while pane nodes are absent", () => {
    const content = scrollContent(32, {});
    assert.deepEqual(capturePrismBuilderScrollState(content), {
      contentTop: 32,
      configTop: 0,
      previewTop: 0
    });

    restorePrismBuilderScrollState(content, {
      contentTop: 48,
      configTop: 120,
      previewTop: 80
    });
    assert.equal(content.scrollTop, 48);
  });

  it("keeps three-stage lifecycle timing in the Modal while the helper owns DOM selectors", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const helper = readFileSync("src/plugin/prism-builder-dom-scroll-state.ts", "utf8");

    assert.match(modal, /capturePrismBuilderScrollState\(this\.contentEl\)/);
    assert.match(modal, /restorePrismBuilderScrollState\(this\.contentEl, scroll\)/);
    assert.match(modal, /requestAnimationFrame\(\(\) => \{/);
    assert.match(modal, /setTimeout\(\(\) => restorePrismBuilderScrollState\(this\.contentEl, scroll\), 0\)/);
    assert.doesNotMatch(modal, /\.atom-prism-builder-config"\)\?\.scrollTop/);
    assert.doesNotMatch(modal, /\.atom-prism-builder-preview"\)\?\.scrollTop/);
    assert.match(helper, /\.atom-prism-builder-config/);
    assert.match(helper, /\.atom-prism-builder-preview/);
  });
});

function scrollContent(scrollTop: number, panes: Record<string, { scrollTop: number }>): HTMLElement {
  return {
    scrollTop,
    querySelector: (selector: string) => panes[selector] ?? null
  } as unknown as HTMLElement;
}
