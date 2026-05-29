import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderAvailableFacetSuggestions,
  prismBuilderFacetSuggestionTokenText,
  prismBuilderFacetTokenUpdates,
  prismBuilderHasIncludeFacetValue,
  prismBuilderRemoveFacetValue,
  prismBuilderSelectedFacetChips,
  prismBuilderToggleIncludeFacetValue
} from "../src/plugin/prism-builder-facet-inputs";

describe("Prism builder facet input helpers", () => {
  it("builds selected facet chip models in stable UI order", () => {
    assert.deepEqual(prismBuilderSelectedFacetChips({
      includeTags: "餐饮, 会议",
      excludeTags: "转账",
      includeLinks: "项目A",
      excludeLinks: "钱包A"
    }), [
      { key: "includeTags", label: "#餐饮", value: "餐饮" },
      { key: "includeTags", label: "#会议", value: "会议" },
      { key: "excludeTags", label: "排除 #转账", value: "转账" },
      { key: "includeLinks", label: "[[项目A]]", value: "项目A" },
      { key: "excludeLinks", label: "排除 [[钱包A]]", value: "钱包A" }
    ]);
  });

  it("filters selected suggestions and emits include/exclude token text", () => {
    const tagSuggestions = [
      { label: "餐饮", count: 2 },
      { label: "会议", count: 1 },
      { label: "项目", count: 1 }
    ];
    assert.deepEqual(prismBuilderAvailableFacetSuggestions({ includeTags: "餐饮" }, "includeTags", "tag", tagSuggestions).map((item) => item.label), [
      "会议",
      "项目"
    ]);

    const linkSuggestions = [
      { label: "项目 A", value: "Projects/A" },
      { label: "钱包A", value: "钱包A" }
    ];
    assert.deepEqual(prismBuilderAvailableFacetSuggestions({ excludeLinks: "Projects/A" }, "excludeLinks", "link", linkSuggestions).map((item) => item.value), [
      "钱包A"
    ]);
    assert.equal(prismBuilderFacetSuggestionTokenText("includeTags", "tag", "餐饮"), "#餐饮");
    assert.equal(prismBuilderFacetSuggestionTokenText("excludeLinks", "link", "Projects/A"), "![[Projects/A]]");
  });

  it("applies pasted tag/link token text with default mode and explicit overrides", () => {
    assert.deepEqual(prismBuilderFacetTokenUpdates(
      { includeTags: "餐饮" },
      "includeTags",
      "tag",
      "#餐饮 #会议 !#转账"
    ), {
      includeTags: "餐饮, 会议",
      excludeTags: "转账"
    });

    assert.deepEqual(prismBuilderFacetTokenUpdates(
      { excludeLinks: "钱包A" },
      "excludeLinks",
      "link",
      "[[项目A|项目]] ![[票据A]]"
    ), {
      excludeLinks: "钱包A, 项目A, 票据A"
    });
  });

  it("toggles, removes, and checks include facet values with normalized identity", () => {
    const params = { includeLinks: "Projects/A, 钱包A" };

    assert.equal(prismBuilderToggleIncludeFacetValue(params, "includeLinks", "[[Projects/A]]"), "钱包A");
    assert.equal(prismBuilderToggleIncludeFacetValue(params, "includeLinks", "Person/B"), "Projects/A, 钱包A, Person/B");
    assert.equal(prismBuilderRemoveFacetValue(params, "includeLinks", "[[Projects/A]]"), "钱包A");
    assert.equal(prismBuilderHasIncludeFacetValue(params, "includeLinks", "projects/a"), true);
    assert.equal(prismBuilderHasIncludeFacetValue(params, "includeLinks", "projects/c"), false);
  });
});
