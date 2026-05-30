import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { prismBuilderPreviewResultAction } from "../src/plugin/prism-builder-preview-orchestration";
import type { PrismExecutionResultV1 } from "../src/prism/prism-spec";

describe("Prism Builder preview orchestration", () => {
  const result = { facetBuckets: [] } as unknown as PrismExecutionResultV1;

  it("rerenders immediately when the field catalog changes", () => {
    const calls: string[] = [];
    const action = prismBuilderPreviewResultAction({
      result,
      updateFieldCatalog: (previewResult) => {
        assert.equal(previewResult, result);
        calls.push("field");
        return true;
      },
      updateFacetSuggestionCatalog: () => {
        calls.push("facet");
        return true;
      }
    });

    assert.deepEqual(action, { kind: "rerender", reason: "field-catalog" });
    assert.deepEqual(calls, ["field"]);
  });

  it("rerenders for facet catalog changes after stable fields", () => {
    const calls: string[] = [];
    const action = prismBuilderPreviewResultAction({
      result,
      updateFieldCatalog: () => {
        calls.push("field");
        return false;
      },
      updateFacetSuggestionCatalog: (previewResult) => {
        assert.equal(previewResult, result);
        calls.push("facet");
        return true;
      }
    });

    assert.deepEqual(action, { kind: "rerender", reason: "facet-catalog" });
    assert.deepEqual(calls, ["field", "facet"]);
  });

  it("continues to render preview when catalogs are unchanged", () => {
    const action = prismBuilderPreviewResultAction({
      result,
      updateFieldCatalog: () => false,
      updateFacetSuggestionCatalog: () => false
    });

    assert.deepEqual(action, { kind: "render-preview" });
  });
});
