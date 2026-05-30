import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { handlePrismBuilderPreviewResult } from "../src/plugin/prism-builder-preview-result-controller";
import type { PrismExecutionResultV1 } from "../src/prism/prism-spec";

describe("Prism Builder preview result controller", () => {
  const result = { facetBuckets: [] } as unknown as PrismExecutionResultV1;

  it("rerenders immediately when the field catalog changes", () => {
    const calls: string[] = [];
    const action = handlePrismBuilderPreviewResult({
      result,
      updateFieldCatalog: (previewResult) => {
        assert.equal(previewResult, result);
        calls.push("field");
        return true;
      },
      updateFacetSuggestionCatalog: () => {
        calls.push("facet");
        return true;
      },
      rerenderPreservingScroll: () => calls.push("rerender"),
      renderPreview: () => calls.push("render")
    });

    assert.deepEqual(action, { kind: "rerender", reason: "field-catalog" });
    assert.deepEqual(calls, ["field", "rerender"]);
  });

  it("rerenders for facet catalog changes after stable fields", () => {
    const calls: string[] = [];
    const action = handlePrismBuilderPreviewResult({
      result,
      updateFieldCatalog: () => {
        calls.push("field");
        return false;
      },
      updateFacetSuggestionCatalog: (previewResult) => {
        assert.equal(previewResult, result);
        calls.push("facet");
        return true;
      },
      rerenderPreservingScroll: () => calls.push("rerender"),
      renderPreview: () => calls.push("render")
    });

    assert.deepEqual(action, { kind: "rerender", reason: "facet-catalog" });
    assert.deepEqual(calls, ["field", "facet", "rerender"]);
  });

  it("renders the preview only when catalogs are stable", () => {
    const calls: string[] = [];
    const action = handlePrismBuilderPreviewResult({
      result,
      updateFieldCatalog: () => {
        calls.push("field");
        return false;
      },
      updateFacetSuggestionCatalog: () => {
        calls.push("facet");
        return false;
      },
      rerenderPreservingScroll: () => calls.push("rerender"),
      renderPreview: (previewResult) => {
        assert.equal(previewResult, result);
        calls.push("render");
      }
    });

    assert.deepEqual(action, { kind: "render-preview" });
    assert.deepEqual(calls, ["field", "facet", "render"]);
  });

  it("keeps Modal as callback owner for renderer helpers and scroll restoration", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const controller = readFileSync("src/plugin/prism-builder-preview-result-controller.ts", "utf8");

    assert.match(modal, /handlePrismBuilderPreviewResult/);
    assert.match(modal, /updateFieldCatalog: \(previewResult\) => this\.updateFieldCatalog\(previewResult\)/);
    assert.match(modal, /updateFacetSuggestionCatalog: \(previewResult\) => this\.updateFacetSuggestionCatalog\(previewResult\)/);
    assert.match(modal, /rerenderPreservingScroll: \(\) => this\.renderPreservingScroll\(\)/);
    assert.match(modal, /renderPreview: \(previewResult\) => renderPrismBuilderPreviewResult\(renderHosts/);

    assert.match(controller, /prismBuilderPreviewResultAction/);
    assert.match(controller, /input\.rerenderPreservingScroll\(\)/);
    assert.match(controller, /input\.renderPreview\(input\.result\)/);
    assert.doesNotMatch(controller, /renderPrismBuilderPreviewResult/);
    assert.doesNotMatch(controller, /this\.renderPreservingScroll/);
  });
});
