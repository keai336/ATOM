import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { ContractSemanticDefinitionInventory } from "../src/contracts/application-contracts";
import { createPrismBuilderPreviewCatalogState } from "../src/plugin/prism-builder-preview-catalog-state";
import { refreshPrismBuilderObjectScopeSuggestions } from "../src/plugin/prism-builder-object-scope-refresh";
import type { PrismBuilderSemanticConflictMarkerFactory } from "../src/plugin/prism-builder-semantic-conflicts";
import type { ObjectRecord } from "../src/types";

describe("Prism Builder object scope refresh", () => {
  const semanticDefinitions: ContractSemanticDefinitionInventory = {
    objectDefinitions: [{
      objectType: "wallet",
      supertags: ["钱包"],
      description: "Wallet semantic object.",
      contractId: "wallet",
      namespace: "finance",
      ownerApp: "wallet"
    }],
    protocolTokens: []
  };

  const semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory = (value, kinds) => value === "钱包"
    ? {
      semanticConflictCount: 1,
      semanticConflictKinds: kinds,
      semanticConflictOwners: ["wallet"],
      semanticConflictMessages: ["wallet conflict"]
    }
    : {};

  it("queries indexed objects before applying semantic object scope suggestions", async () => {
    const state = createPrismBuilderPreviewCatalogState();
    let queryCount = 0;

    await refreshPrismBuilderObjectScopeSuggestions({
      state,
      queryObjects: async () => {
        queryCount += 1;
        return [
          objectRecord({ objectType: "wallet", supertag: "钱包" }),
          objectRecord({ objectType: "project", supertag: "项目" })
        ];
      },
      semanticDefinitions,
      semanticConflictMarker
    });

    assert.equal(queryCount, 1);
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "钱包")?.count, 1);
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "钱包")?.ownerApp, "wallet");
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "钱包")?.semanticConflictCount, 1);
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "项目")?.count, 1);
  });

  it("retains fallback suggestions when the optional object query fails", async () => {
    const state = createPrismBuilderPreviewCatalogState();

    await refreshPrismBuilderObjectScopeSuggestions({
      state,
      queryObjects: async () => {
        throw new Error("index unavailable");
      },
      semanticDefinitions,
      semanticConflictMarker
    });

    assert.ok(state.objectScopeSuggestions.some((item) => item.label === "任务"));
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "钱包")?.ownerApp, "wallet");
    assert.equal(state.objectScopeSuggestions.find((item) => item.label === "钱包")?.semanticConflictCount, 1);
  });

  it("keeps runtime bindings in Modal while the helper owns query fallback and state apply", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const refresh = readFileSync("src/plugin/prism-builder-object-scope-refresh.ts", "utf8");

    assert.match(modal, /refreshPrismBuilderObjectScopeSuggestions/);
    assert.match(modal, /queryObjects: \(\) => this\.plugin\.runtime\.store\.queryObjects\(\{\}\)/);
    assert.match(modal, /semanticDefinitions: this\.plugin\.runtime\.applicationContracts\.semanticDefinitions\(\)/);
    assert.match(modal, /conflicts: this\.plugin\.runtime\.applicationContracts\.semanticConflicts\(\)/);
    assert.doesNotMatch(modal, /let objects: ObjectRecord\[\]/);
    assert.doesNotMatch(modal, /updatePrismBuilderObjectScopeSuggestionState\(this\.catalogState/);
    assert.match(refresh, /objects = await input\.queryObjects\(\)/);
    assert.match(refresh, /catch \{/);
    assert.match(refresh, /updatePrismBuilderObjectScopeSuggestionState\(input\.state/);
  });
});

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
