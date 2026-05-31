import type { ContractSemanticDefinitionInventory } from "../contracts/application-contracts";
import type { ObjectRecord } from "../types";
import {
  updatePrismBuilderObjectScopeSuggestionState,
  type PrismBuilderPreviewCatalogState
} from "./prism-builder-preview-catalog-state";
import type { PrismBuilderSemanticConflictMarkerFactory } from "./prism-builder-semantic-conflicts";

export interface PrismBuilderObjectScopeRefreshInput {
  state: PrismBuilderPreviewCatalogState;
  queryObjects(): Promise<ObjectRecord[]>;
  semanticDefinitions: ContractSemanticDefinitionInventory;
  semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory;
}

export async function refreshPrismBuilderObjectScopeSuggestions(
  input: PrismBuilderObjectScopeRefreshInput
): Promise<void> {
  let objects: ObjectRecord[] = [];
  try {
    objects = await input.queryObjects();
  } catch {
    // Suggestions are an affordance only; the scope itself is validated by the executor.
  }
  updatePrismBuilderObjectScopeSuggestionState(input.state, {
    objects,
    semanticDefinitions: input.semanticDefinitions,
    semanticConflictMarker: input.semanticConflictMarker
  });
}
