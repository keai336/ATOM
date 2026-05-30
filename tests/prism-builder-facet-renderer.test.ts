import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderFacetInputValues,
  prismBuilderFacetSuggestionButtonSpecs,
  prismBuilderFacetSuggestionDatalistValue,
  prismBuilderNextFacetSuggestionIndex
} from "../src/plugin/prism-builder-facet-renderer";

describe("Prism builder facet renderer helpers", () => {
  it("reads selected facet values using persisted comma syntax", () => {
    assert.deepEqual(prismBuilderFacetInputValues({ includeTags: "food, rent" }, "includeTags"), ["food", "rent"]);
    assert.deepEqual(prismBuilderFacetInputValues({ includeLinks: "[[Wallet]], Project" }, "includeLinks"), ["[[Wallet]]", "Project"]);
  });

  it("formats datalist values for tag and link suggestions", () => {
    assert.equal(prismBuilderFacetSuggestionDatalistValue("tag", { label: "记账/BILL" }), "#记账/BILL");
    assert.equal(prismBuilderFacetSuggestionDatalistValue("link", { label: "钱包", value: "Finance/钱包.md" }), "[[Finance/钱包.md]]");
  });

  it("builds filtered suggestion button specs with include and exclude tokens", () => {
    const suggestions = [
      { label: "food", count: 4 },
      { label: "rent", count: 2 }
    ];

    assert.deepEqual(prismBuilderFacetSuggestionButtonSpecs(
      { includeTags: "food" },
      "includeTags",
      "tag",
      suggestions,
      (suggestion) => `#${suggestion.label} (${suggestion.count})`
    ), [
      { text: "#rent (2)", token: "#rent" }
    ]);
    assert.deepEqual(prismBuilderFacetSuggestionButtonSpecs(
      {},
      "excludeTags",
      "tag",
      suggestions.slice(0, 1),
      (suggestion) => `#${suggestion.label}`
    ), [
      { text: "#food", token: "!#food" }
    ]);
  });

  it("wraps active suggestion indices for keyboard navigation", () => {
    assert.equal(prismBuilderNextFacetSuggestionIndex(-1, 1, 3), 0);
    assert.equal(prismBuilderNextFacetSuggestionIndex(0, -1, 3), 2);
    assert.equal(prismBuilderNextFacetSuggestionIndex(2, 1, 3), 0);
    assert.equal(prismBuilderNextFacetSuggestionIndex(0, 1, 0), -1);
  });
});
