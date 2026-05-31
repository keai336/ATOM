import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism Builder remaining responsibilities", () => {
  const doc = readFileSync("docs/prism-builder-modal-responsibilities.md", "utf8");
  const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const hostAdapter = readFileSync("src/plugin/prism-builder-host-adapter.ts", "utf8");
  const hostWorkflow = readFileSync("src/plugin/prism-builder-host-workflow.ts", "utf8");
  const formRenderer = readFileSync("src/plugin/prism-builder-form-renderer.ts", "utf8");
  const catalogOptions = readFileSync("src/plugin/prism-builder-catalog-options.ts", "utf8");
  const objectScopeRefresh = readFileSync("src/plugin/prism-builder-object-scope-refresh.ts", "utf8");
  const presetBindings = readFileSync("src/plugin/prism-builder-preset-bindings.ts", "utf8");
  const domScrollState = readFileSync("src/plugin/prism-builder-dom-scroll-state.ts", "utf8");
  const paneShellRenderer = readFileSync("src/plugin/prism-builder-pane-shell-renderer.ts", "utf8");
  const previewCatalogState = readFileSync("src/plugin/prism-builder-preview-catalog-state.ts", "utf8");
  const previewExecution = readFileSync("src/plugin/prism-builder-preview-execution.ts", "utf8");
  const previewFlow = readFileSync("src/plugin/prism-builder-preview-flow.ts", "utf8");
  const previewResultController = readFileSync("src/plugin/prism-builder-preview-result-controller.ts", "utf8");
  const previewRenderer = readFileSync("src/plugin/prism-builder-preview-renderer.ts", "utf8");

  it("documents every already-split Prism Builder helper module", () => {
    const modules = [
      "src/plugin/prism-builder-state.ts",
      "src/plugin/prism-builder-preview-controller.ts",
      "src/plugin/prism-builder-facet-inputs.ts",
      "src/plugin/prism-builder-facet-renderer.ts",
      "src/plugin/prism-builder-condition-state.ts",
      "src/plugin/prism-builder-condition-editor.ts",
      "src/plugin/prism-builder-condition-renderer.ts",
      "src/plugin/prism-builder-preview-catalog-state.ts",
      "src/plugin/prism-builder-preview-orchestration.ts",
      "src/plugin/prism-builder-preview-execution.ts",
      "src/plugin/prism-builder-preview-flow.ts",
      "src/plugin/prism-builder-preview-result-controller.ts",
      "src/plugin/prism-builder-preview-renderer.ts",
      "src/plugin/prism-builder-preview-semantics.ts",
      "src/plugin/prism-builder-persistence.ts",
      "src/plugin/prism-builder-footer.ts",
      "src/plugin/prism-builder-catalogs.ts",
      "src/plugin/prism-builder-semantic-conflicts.ts",
      "src/plugin/prism-builder-host-adapter.ts",
      "src/plugin/prism-builder-host-workflow.ts",
      "src/plugin/prism-builder-form-renderer.ts",
      "src/plugin/prism-builder-catalog-options.ts",
      "src/plugin/prism-builder-object-scope-refresh.ts",
      "src/plugin/prism-builder-preset-bindings.ts",
      "src/plugin/prism-builder-pane-scroll-state.ts",
      "src/plugin/prism-builder-dom-scroll-state.ts",
      "src/plugin/prism-builder-pane-shell-renderer.ts"
    ];

    for (const module of modules) {
      assert.match(doc, new RegExp(escapeRegExp(module)));
    }

    const modalImportedModules = modules.filter((item) => ![
      "src/plugin/prism-builder-preview-semantics.ts",
      "src/plugin/prism-builder-preview-orchestration.ts",
      "src/plugin/prism-builder-persistence.ts"
    ].includes(item));
    for (const module of modalImportedModules) {
      assert.match(modal, new RegExp(escapeRegExp(module.replace("src/plugin/", "./").replace(".ts", ""))));
    }

    assert.match(previewRenderer, /\.\/prism-builder-preview-semantics/);
    assert.match(previewResultController, /\.\/prism-builder-preview-orchestration/);
    assert.match(previewCatalogState, /\.\/prism-builder-catalogs/);
  });

  it("keeps the current Modal-owned orchestration responsibilities explicit", () => {
    for (const token of [
      "createPrismBuilderPreviewExecution",
      "runPrismBuilderPreviewFlow",
      "handlePrismBuilderPreviewResult",
      "updatePrismBuilderFieldCatalogState",
      "updatePrismBuilderFacetSuggestionCatalogState",
      "refreshPrismBuilderObjectScopeSuggestions",
      "run.isCurrent",
      "renderPrismBuilderPreviewResult",
      "renderPrismBuilderPreviewError",
      "updateFieldCatalog",
      "updateFacetSuggestionCatalog",
      "refreshObjectScopeSuggestions",
      "prismBuilderSemanticConflictMarker",
      "prismBuilderSemanticConflictChip",
      "semanticWarnings",
      "userPresetWorkflowInput",
      "runPrismBuilderUpdateOrSaveUserPresetWorkflow",
      "runPrismBuilderSaveAsUserPresetWorkflow",
      "runPrismBuilderDeleteUserPresetWorkflow",
      "runPrismBuilderCommitWorkflow",
      "renderPreservingScroll",
      "capturePrismBuilderScrollState",
      "restorePrismBuilderScrollState"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(modal, new RegExp(escapeRegExp(token)));
    }

    for (const token of [
      "input.host.saveSettings",
      "input.host.prompt",
      "input.host.confirm",
      "input.host.commitMarkdown",
      "input.host.notice"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(`${token}()`)));
      assert.match(hostWorkflow, new RegExp(escapeRegExp(token)));
    }
  });

  it("keeps preview parse, source serialization, and executePrism input in the preview execution helper", () => {
    for (const token of [
      "parsePrismParams",
      "serializePrismBlock",
      "executePrism",
      "currentPath",
      "sampleSize",
      "traceSampleSize"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(previewExecution, new RegExp(escapeRegExp(token)));
    }

    assert.match(modal, /renderPrismBuilderPreviewSource/);
    assert.match(modal, /renderPrismBuilderPreviewResult/);
    assert.match(modal, /renderPrismBuilderPreviewError/);

    for (const token of [
      "renderPrismBuilderPreviewSemantics",
      "renderFacetOptions",
      "renderPrismResult",
      "atom-prism-builder-error"
    ]) {
      assert.match(previewRenderer, new RegExp(escapeRegExp(token)));
    }

    for (const token of [
      "input.renderSource(preview.source)",
      "await preview.execute()",
      "executeIsCurrent",
      "handleResult",
      "renderError"
    ]) {
      assert.match(previewFlow, new RegExp(escapeRegExp(token)));
    }

    for (const token of [
      "prismBuilderPreviewResultAction",
      "input.rerenderPreservingScroll()",
      "input.renderPreview(input.result)"
    ]) {
      assert.match(previewResultController, new RegExp(escapeRegExp(token)));
    }

    for (const token of [
      "prismBuilderFieldCatalogFromResult",
      "prismBuilderFacetSuggestionCatalogFromResult",
      "prismBuilderObjectScopeSuggestions",
      "state.fieldOptions",
      "state.tagSuggestions",
      "state.objectScopeSuggestions"
    ]) {
      assert.match(previewCatalogState, new RegExp(escapeRegExp(token)));
    }
  });

  it("keeps Obsidian/browser host effects inside PrismBuilderHostAdapter", () => {
    for (const token of [
      "new Notice",
      "window.prompt",
      "window.confirm",
      "plugin.saveSettings",
      "MarkdownView",
      "replaceSelection",
      "commitBlock"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(hostAdapter, new RegExp(escapeRegExp(token)));
    }
  });

  it("keeps legacy form DOM rendering in the helper while Modal owns state transitions", () => {
    for (const token of [
      "createPrismBuilderFormSection",
      "renderPrismBuilderSelect",
      "renderPrismBuilderText",
      "renderPrismBuilderTextWithSuggestions"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token.replace("createPrismBuilderFormSection", "section/select/text/datalist DOM rendering"))));
      assert.match(modal, new RegExp(escapeRegExp(token)));
      assert.match(formRenderer, new RegExp(escapeRegExp(token)));
    }

    for (const token of [
      "new Setting",
      "setParam()",
      "normalizePrismFacetStoredValue()",
      "renderPreservingScroll()",
      "schedulePreviewRefresh()"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
    }
    assert.match(modal, /new Setting/);
    assert.match(modal, /this\.setParam/);
    assert.match(modal, /normalizePrismFacetStoredValue/);
    assert.doesNotMatch(formRenderer, /new Setting|normalizePrismFacetStoredValue|renderPreservingScroll|schedulePreviewRefresh|setParam/);
  });

  it("keeps field catalog option reads in the helper while Modal owns UI bindings", () => {
    for (const token of [
      "prismBuilderConditionFieldOptions",
      "prismBuilderFieldSelectOptions",
      "prismBuilderNumericFieldSelectOptions",
      "prismBuilderDefaultFilterField",
      "prismBuilderDefaultNumericField",
      "prismBuilderSortSelectOptions",
      "prismBuilderFieldOption"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(modal, new RegExp(escapeRegExp(token)));
      assert.match(catalogOptions, new RegExp(escapeRegExp(token)));
    }

    for (const token of [
      "fallbackPrismFieldCatalog",
      "fallbackPrismNumericFieldCatalog",
      "ensurePrismFieldOption",
      "fieldKindLabel"
    ]) {
      assert.match(catalogOptions, new RegExp(escapeRegExp(token)));
      assert.doesNotMatch(modal, new RegExp(escapeRegExp(token)));
    }
  });

  it("keeps async object suggestion refresh in the helper while Modal owns runtime bindings", () => {
    for (const token of [
      "refreshPrismBuilderObjectScopeSuggestions",
      "queryObjects()",
      "semanticDefinitions",
      "semanticConflictMarker"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(objectScopeRefresh, new RegExp(escapeRegExp(token)));
    }

    assert.match(modal, /refreshPrismBuilderObjectScopeSuggestions/);
    assert.match(modal, /this\.plugin\.runtime\.store\.queryObjects/);
    assert.match(modal, /this\.plugin\.runtime\.applicationContracts\.semanticDefinitions/);
    assert.match(objectScopeRefresh, /updatePrismBuilderObjectScopeSuggestionState/);
    assert.doesNotMatch(modal, /updatePrismBuilderObjectScopeSuggestionState\(this\.catalogState/);
  });

  it("keeps preset selection transitions in the helper while Modal owns registry and render bindings", () => {
    for (const token of [
      "createPrismBuilderPresetBindings",
      "selectAppPreset",
      "selectUserPreset",
      "appOptions",
      "userOptions"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(presetBindings, new RegExp(escapeRegExp(token)));
    }

    assert.match(modal, /createPrismBuilderPresetBindings/);
    assert.match(modal, /this\.plugin\.runtime\.appPackages\.presets/);
    assert.match(modal, /this\.plugin\.runtime\.appPackages\.findPreset/);
    assert.match(modal, /normalize: \(\) => this\.normalize\(\)/);
    assert.match(modal, /rerender: \(\) => this\.renderPreservingScroll\(\)/);
    assert.doesNotMatch(modal, /private loadAppPreset|private loadUserPreset|private appPresetSourceLabel/);
  });

  it("keeps DOM-bound scroll reads and writes in the helper while Modal owns lifecycle timing", () => {
    for (const token of [
      "capturePrismBuilderScrollState",
      "restorePrismBuilderScrollState",
      ".atom-prism-builder-config",
      ".atom-prism-builder-preview"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
      assert.match(domScrollState, new RegExp(escapeRegExp(token)));
    }

    assert.match(modal, /capturePrismBuilderScrollState\(this\.contentEl\)/);
    assert.match(modal, /restorePrismBuilderScrollState\(this\.contentEl, scroll\)/);
    assert.match(modal, /requestAnimationFrame\(\(\) => \{/);
    assert.match(modal, /setTimeout\(\(\) => restorePrismBuilderScrollState\(this\.contentEl, scroll\), 0\)/);
    assert.doesNotMatch(modal, /private captureScrollState|private restoreScrollState/);
    assert.doesNotMatch(modal, /\.atom-prism-builder-config"\)\?\.scrollTop|\.atom-prism-builder-preview"\)\?\.scrollTop/);
  });

  it("keeps stable pane shell DOM in the renderer while Modal owns transitions and scheduling", () => {
    for (const token of [
      "renderPrismBuilderPaneShell",
      "spec.onPaneChange()",
      ".atom-prism-builder-mobile-tabs",
      ".atom-prism-builder-layout"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
    }

    assert.match(paneShellRenderer, /spec\.onPaneChange\(pane\)/);
    assert.doesNotMatch(paneShellRenderer, /switchPrismBuilderPaneScrollTops|renderPreservingScroll|schedulePreviewRefresh|renderPrismBuilderFooter/);
    assert.match(modal, /renderPrismBuilderPaneShell\(contentEl/);
    assert.match(modal, /onPaneChange: \(pane\) => this\.selectPane\(pane\)/);
    assert.match(modal, /switchPrismBuilderPaneScrollTops/);
    assert.match(modal, /schedulePreviewRefresh\(0\)/);
    assert.match(modal, /renderPrismBuilderFooter/);
  });

  it("records future split boundaries without authorizing behavior changes", () => {
    for (const token of [
      "M25.27",
      "M25.28",
      "M25.29",
      "M25.31",
      "M25.32",
      "M25.33",
      "M25.34",
      "M25.39",
      "M25.40",
      "M25.41",
      "M25.42",
      "M25.43",
      "M25.45",
      "M25.46",
      "M25.47",
      "M25.48",
      "M25.54",
      "M25.55",
      "M25.56",
      "plugin UI source only",
      "Do not change PrismSpec schema",
      "Do not change live preview",
      "Do not lose existing block source range replacement",
      "Do not change user preset schema",
      "docs/prism-builder-host-adapter-boundary.md",
      "prism-builder-host-adapter.ts",
      "prism-builder-host-workflow.ts",
      "prism-builder-form-renderer.ts",
      "prism-builder-catalog-options.ts",
      "prism-builder-object-scope-refresh.ts",
      "prism-builder-preset-bindings.ts",
      "prism-builder-pane-scroll-state.ts",
      "prism-builder-dom-scroll-state.ts",
      "prism-builder-pane-shell-renderer.ts",
      "docs/prism-builder-pane-shell-scroll-boundary.md",
      "docs/prism-builder-dom-scroll-helper-boundary.md",
      "docs/prism-builder-pane-shell-renderer-boundary.md",
      "prism-builder-preview-catalog-state.ts",
      "prism-builder-preview-execution.ts",
      "prism-builder-preview-flow.ts",
      "prism-builder-preview-result-controller.ts",
      "prism-builder-preview-renderer.ts",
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
