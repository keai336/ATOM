import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ContractSemanticDefinitionInventory } from "../src/contracts/application-contracts";
import {
  prismBuilderFacetSuggestionCatalogFromResult,
  prismBuilderFieldCatalogFromResult,
  prismBuilderLinkSuggestionFromBucket,
  prismBuilderObjectScopeSuggestions
} from "../src/plugin/prism-builder-catalogs";
import type { PrismBuilderSemanticConflictMarkerFactory } from "../src/plugin/prism-builder-semantic-conflicts";
import type { PrismExecutionResultV1, PrismFacetedAtomV1, PrismFacetBucketV1 } from "../src/prism/prism-spec";
import type { ObjectRecord } from "../src/types";

describe("Prism Builder catalog helpers", () => {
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

  it("builds field and numeric catalogs with required value and condition fields", () => {
    const projectionFieldMetadata = {
      customAmount: {
        field: "customAmount",
        kind: "number",
        label: "Custom amount",
        source: "projection-payload",
        stability: "projection"
      }
    } as const;
    const first = prismBuilderFieldCatalogFromResult({
      result: resultWith({
        scoped: [record({ value: { amount: 12 } })],
        selected: [record({ value: { amount: 12, ignoredSelectedOnly: 1 } })]
      }),
      projectionFieldMetadata,
      valueField: "customAmount",
      conditionFields: ["mood"]
    });

    assert.equal(first.changed, true);
    assert.ok(first.fieldOptions.some((option) => option.field === "amount" && option.numericCount === 1));
    assert.ok(first.fieldOptions.some((option) => option.field === "mood"));
    assert.ok(first.numericFieldOptions.some((option) => option.field === "customAmount" && option.kind === "number"));
    assert.equal(first.fieldOptions.some((option) => option.field === "ignoredSelectedOnly" && option.count > 0), false);

    const second = prismBuilderFieldCatalogFromResult({
      result: resultWith({ scoped: [record({ value: { amount: 12 } })] }),
      projectionFieldMetadata,
      previousSignature: first.fieldSignature,
      valueField: "customAmount",
      conditionFields: ["mood"]
    });
    assert.equal(second.changed, false);
  });

  it("builds facet suggestions from buckets and app-owned protocol tags", () => {
    const linkBucket = bucket({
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
          supertag: "项目",
          objectMatchBasis: "targetPath",
          objectCandidateCount: 2
        }]
      })]
    });
    const catalog = prismBuilderFacetSuggestionCatalogFromResult({
      result: resultWith({
        facetBuckets: [
          bucket({ dimension: "tag", key: "餐饮", label: "#餐饮", count: 3 }),
          linkBucket
        ]
      }),
      semanticDefinitions,
      semanticConflictMarker,
      previousSignature: ""
    });

    assert.equal(catalog.changed, true);
    assert.deepEqual(catalog.tagSuggestions.map((item) => item.label), ["餐饮", "记账", "BILL"]);
    assert.equal(catalog.tagSuggestions.find((item) => item.label === "BILL")?.ownerApp, "wallet");
    assert.deepEqual(catalog.linkSuggestions[0], {
      label: "Alpha",
      value: "Projects/Alpha.md",
      count: 2,
      targetPath: "Alpha",
      role: "object",
      objectSourcePath: "Projects/Alpha.md",
      objectType: "project",
      supertag: "项目",
      objectMatchBasis: "targetPath",
      objectCandidateCount: 2
    });

    assert.deepEqual(prismBuilderLinkSuggestionFromBucket(linkBucket).value, "Projects/Alpha.md");
  });

  it("builds object scope suggestions from indexed objects, semantic definitions, and fallbacks", () => {
    const suggestions = prismBuilderObjectScopeSuggestions({
      objects: [
        objectRecord({ objectType: "wallet", supertag: "钱包" }),
        objectRecord({ objectType: "wallet", supertag: "钱包" }),
        objectRecord({ objectType: "project", supertag: "项目" })
      ],
      semanticDefinitions,
      fallbackSuggestions: [{ label: "人物", count: 0 }],
      semanticConflictMarker
    });

    assert.deepEqual(suggestions.slice(0, 3).map((item) => [item.label, item.count]), [
      ["钱包", 2],
      ["wallet", 2],
      ["项目", 1]
    ]);
    assert.equal(suggestions.find((item) => item.label === "钱包")?.ownerApp, "wallet");
    assert.equal(suggestions.find((item) => item.label === "钱包")?.semanticConflictCount, 1);
    assert.ok(suggestions.some((item) => item.label === "人物"));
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
