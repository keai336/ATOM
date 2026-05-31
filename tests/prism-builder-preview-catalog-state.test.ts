import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { ContractSemanticDefinitionInventory } from "../src/contracts/application-contracts";
import {
  createPrismBuilderPreviewCatalogState,
  updatePrismBuilderFacetSuggestionCatalogState,
  updatePrismBuilderFieldCatalogState,
  updatePrismBuilderObjectScopeSuggestionState
} from "../src/plugin/prism-builder-preview-catalog-state";
import type { PrismBuilderSemanticConflictMarkerFactory } from "../src/plugin/prism-builder-semantic-conflicts";
import type { PrismExecutionResultV1, PrismFacetedAtomV1, PrismFacetBucketV1 } from "../src/prism/prism-spec";
import type { ObjectRecord } from "../src/types";

describe("Prism Builder preview catalog state", () => {
  const semanticDefinitions: ContractSemanticDefinitionInventory = {
    objectDefinitions: [{
      objectType: "wallet",
      supertags: ["钱包"],
      description: "Wallet semantic object.",
      contractId: "wallet",
      namespace: "finance",
      ownerApp: "wallet"
    }],
    protocolTokens: [{
      token: "#记账",
      aliases: ["#记账", "#BILL"],
      kind: "tag",
      description: "Bill protocol tag.",
      contractId: "wallet",
      namespace: "finance",
      ownerApp: "wallet"
    }]
  };

  const semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory = (value, kinds) => {
    if (value === "钱包") {
      return {
        semanticConflictCount: 1,
        semanticConflictKinds: kinds,
        semanticConflictOwners: ["wallet"],
        semanticConflictMessages: ["wallet conflict"]
      };
    }
    return {};
  };

  it("applies field catalog state only when the signature changes", () => {
    const state = createPrismBuilderPreviewCatalogState();
    state.projectionFieldMetadata = {
      customAmount: {
        field: "customAmount",
        kind: "number",
        label: "Custom amount",
        source: "projection-payload",
        stability: "projection"
      }
    };

    const first = updatePrismBuilderFieldCatalogState(state, {
      result: resultWith({ scoped: [record({ value: { amount: 12 } })] }),
      valueField: "customAmount",
      conditionFields: ["mood"]
    });
    assert.equal(first, true);
    assert.ok(state.fieldOptions.some((option) => option.field === "amount"));
    assert.ok(state.fieldOptions.some((option) => option.field === "mood"));
    assert.ok(state.numericFieldOptions.some((option) => option.field === "customAmount"));

    const second = updatePrismBuilderFieldCatalogState(state, {
      result: resultWith({ scoped: [record({ value: { amount: 12 } })] }),
      valueField: "customAmount",
      conditionFields: ["mood"]
    });
    assert.equal(second, false);
  });

  it("applies facet suggestions and preserves signature-based rerender behavior", () => {
    const state = createPrismBuilderPreviewCatalogState();
    const result = resultWith({
      facetBuckets: [
        bucket({ dimension: "tag", key: "餐饮", label: "#餐饮", count: 3 }),
        bucket({
          dimension: "link",
          key: "Projects/Alpha",
          label: "Alpha",
          count: 2,
          items: [record({
            facetLinks: [{
              key: "Projects/Alpha",
              label: "Alpha",
              targetPath: "Alpha",
              targetName: "Alpha",
              role: "object",
              objectSourcePath: "Projects/Alpha.md",
              objectType: "project",
              supertag: "项目"
            }]
          })]
        })
      ]
    });

    assert.equal(updatePrismBuilderFacetSuggestionCatalogState(state, {
      result,
      semanticDefinitions,
      semanticConflictMarker
    }), true);
    assert.deepEqual(state.tagSuggestions.map((item) => item.label), ["餐饮", "记账", "BILL"]);
    assert.equal(state.linkSuggestions[0]?.value, "Projects/Alpha.md");

    assert.equal(updatePrismBuilderFacetSuggestionCatalogState(state, {
      result,
      semanticDefinitions,
      semanticConflictMarker
    }), false);
  });

  it("updates object scope suggestions from indexed objects while retaining fallbacks", () => {
    const state = createPrismBuilderPreviewCatalogState();
    updatePrismBuilderObjectScopeSuggestionState(state, {
      objects: [
        objectRecord({ objectType: "wallet", supertag: "钱包" }),
        objectRecord({ objectType: "project", supertag: "项目" })
      ],
      semanticDefinitions,
      semanticConflictMarker
    });

    assert.ok(state.objectScopeSuggestions.some((item) => item.label === "钱包" && item.count === 1));
    assert.ok(state.objectScopeSuggestions.some((item) => item.label === "任务"));
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "钱包")?.semanticConflictCount, 1);
  });

  it("keeps Modal as the async and UI wiring owner while catalog state owns apply helpers", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const state = readFileSync("src/plugin/prism-builder-preview-catalog-state.ts", "utf8");
    const refresh = readFileSync("src/plugin/prism-builder-object-scope-refresh.ts", "utf8");

    assert.match(modal, /createPrismBuilderPreviewCatalogState/);
    assert.match(modal, /updatePrismBuilderFieldCatalogState\(this\.catalogState/);
    assert.match(modal, /updatePrismBuilderFacetSuggestionCatalogState\(this\.catalogState/);
    assert.match(modal, /refreshPrismBuilderObjectScopeSuggestions/);
    assert.match(modal, /this\.plugin\.runtime\.store\.queryObjects/);
    assert.doesNotMatch(modal, /updatePrismBuilderObjectScopeSuggestionState\(this\.catalogState/);
    assert.doesNotMatch(modal, /prismBuilderFieldCatalogFromResult/);
    assert.doesNotMatch(modal, /prismBuilderFacetSuggestionCatalogFromResult/);
    assert.doesNotMatch(modal, /prismBuilderObjectScopeSuggestions/);

    assert.match(state, /prismBuilderFieldCatalogFromResult/);
    assert.match(state, /prismBuilderFacetSuggestionCatalogFromResult/);
    assert.match(state, /prismBuilderObjectScopeSuggestions/);
    assert.match(refresh, /updatePrismBuilderObjectScopeSuggestionState\(input\.state/);
  });
});

function resultWith(input: {
  scoped?: PrismFacetedAtomV1[];
  selected?: PrismFacetedAtomV1[];
  facetBuckets?: PrismFacetBucketV1[];
}): PrismExecutionResultV1 {
  const scoped = input.scoped ?? [];
  const selected = input.selected ?? scoped;
  const facetBuckets = input.facetBuckets ?? [];
  return {
    spec: {} as PrismExecutionResultV1["spec"],
    records: scoped,
    buckets: [],
    facetBuckets,
    trace: {
      selected: { count: selected.length, records: selected },
      scoped: { count: scoped.length, records: scoped },
      filtered: { count: scoped.length, records: scoped },
      facetBuckets,
      transformed: [],
      diagnostics: [],
      recordTraces: []
    }
  };
}

function bucket(input: Partial<PrismFacetBucketV1> & Pick<PrismFacetBucketV1, "dimension" | "key" | "label" | "count">): PrismFacetBucketV1 {
  return {
    items: [],
    ...input
  };
}

function record(input: Partial<PrismFacetedAtomV1> = {}): PrismFacetedAtomV1 {
  return {
    atomId: "atom-1",
    atomType: "bill",
    sourcePath: "Diary/2026-05-30.md",
    text: "",
    cleanText: "",
    displayText: "",
    displayParts: [],
    value: {},
    rawText: "",
    sourceHash: "hash",
    parserVersion: "1.0.2",
    facetTags: [],
    facetLinks: [],
    ...input
  };
}

function objectRecord(input: Pick<ObjectRecord, "objectType" | "supertag">): ObjectRecord {
  return {
    objectId: `${input.objectType}:${input.supertag}`,
    objectType: input.objectType,
    supertag: input.supertag,
    sourcePath: `${input.objectType}.md`,
    name: input.objectType,
    aliases: [],
    props: {},
    sourceHash: "hash"
  };
}
