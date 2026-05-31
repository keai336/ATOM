import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  createPrismBuilderPaneScrollTops,
  switchPrismBuilderPaneScrollTops
} from "../src/plugin/prism-builder-pane-scroll-state";

describe("Prism Builder pane scroll state", () => {
  it("remembers independent outer content scroll positions across mobile pane round trips", () => {
    const initial = createPrismBuilderPaneScrollTops();
    const preview = switchPrismBuilderPaneScrollTops(initial, "config", 160, "preview");
    assert.deepEqual(preview, {
      contentTopByPane: { config: 160, preview: 0 },
      restoreContentTop: 0
    });

    const config = switchPrismBuilderPaneScrollTops(preview.contentTopByPane, "preview", 32, "config");
    assert.deepEqual(config, {
      contentTopByPane: { config: 160, preview: 32 },
      restoreContentTop: 160
    });

    const previewAgain = switchPrismBuilderPaneScrollTops(config.contentTopByPane, "config", 164, "preview");
    assert.deepEqual(previewAgain, {
      contentTopByPane: { config: 164, preview: 32 },
      restoreContentTop: 32
    });
  });

  it("keeps the Modal-owned restoration timing while binding pane switches through the helper", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    assert.match(modal, /createPrismBuilderPaneScrollTops/);
    assert.match(modal, /switchPrismBuilderPaneScrollTops/);
    assert.match(modal, /this\.renderPreservingScroll\(transition\.restoreContentTop\)/);
    assert.match(modal, /if \(contentTop !== undefined\) scroll\.contentTop = contentTop/);
    assert.match(modal, /restorePrismBuilderScrollState\(this\.contentEl, scroll\)/);
    assert.match(modal, /requestAnimationFrame\(\(\) => \{/);
    assert.match(modal, /setTimeout\(\(\) => restorePrismBuilderScrollState\(this\.contentEl, scroll\), 0\)/);
  });
});
