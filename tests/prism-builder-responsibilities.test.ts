import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism Builder remaining responsibilities", () => {
  const doc = readFileSync("docs/prism-builder-modal-responsibilities.md", "utf8");
  const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");

  it("documents every already-split Prism Builder helper module", () => {
    for (const module of [
      "src/plugin/prism-builder-state.ts",
      "src/plugin/prism-builder-preview-controller.ts",
      "src/plugin/prism-builder-facet-inputs.ts",
      "src/plugin/prism-builder-facet-renderer.ts",
      "src/plugin/prism-builder-condition-state.ts",
      "src/plugin/prism-builder-condition-editor.ts",
      "src/plugin/prism-builder-condition-renderer.ts",
      "src/plugin/prism-builder-preview-orchestration.ts",
      "src/plugin/prism-builder-preview-semantics.ts",
      "src/plugin/prism-builder-persistence.ts",
      "src/plugin/prism-builder-footer.ts",
      "src/plugin/prism-builder-catalogs.ts",
      "src/plugin/prism-builder-semantic-conflicts.ts"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(module)));
      assert.match(modal, new RegExp(escapeRegExp(module.replace("src/plugin/", "./").replace(".ts", ""))));
    }
  });

  it("keeps the current Modal-owned responsibilities explicit", () => {
    for (const token of [
      "executePrism",
      "updateFieldCatalog",
      "updateFacetSuggestionCatalog",
      "refreshObjectScopeSuggestions",
      "prismBuilderSemanticConflictMarker",
      "prismBuilderSemanticConflictChip",
      "semanticWarnings",
      "new Notice",
      "window.prompt",
      "window.confirm",
      "plugin.saveSettings",
      "MarkdownView",
      "replaceSelection",
      "commitBlock",
      "renderPreservingScroll",
      "captureScrollState",
      "restoreScrollState"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(modal, new RegExp(escapeRegExp(token)));
    }
  });

  it("records future split boundaries without authorizing behavior changes", () => {
    for (const token of [
      "M25.27",
      "M25.28",
      "M25.29",
      "M25.31",
      "M25.32",
      "docs/test-only",
      "Do not change PrismSpec schema",
      "Do not change live preview",
      "Do not lose existing block source range replacement",
      "Do not change user preset schema",
      "docs/prism-builder-host-adapter-boundary.md",
      "prism-builder-catalogs.ts",
      "prism-builder-semantic-conflicts.ts",
      "prism-builder-preview-orchestration.ts",
      "PrismBuilderHostAdapter",
      "1.3.0-rc.20"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
    }
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
