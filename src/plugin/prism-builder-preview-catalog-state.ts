import type { ContractSemanticDefinitionInventory } from "../contracts/application-contracts";
import type { PrismFieldCatalogOption, PrismFieldMetadataRegistry } from "../prism/prism-field-catalog";
import type { PrismExecutionResultV1 } from "../prism/prism-spec";
import type { ObjectRecord } from "../types";
import {
  prismBuilderFacetSuggestionCatalogFromResult,
  prismBuilderFieldCatalogFromResult,
  prismBuilderObjectScopeSuggestions,
  type PrismBuilderLinkSuggestion,
  type PrismBuilderObjectScopeSuggestion,
  type PrismBuilderSemanticConflictMarkerFactory,
  type PrismBuilderTagSuggestion
} from "./prism-builder-catalogs";

export interface PrismBuilderPreviewCatalogState {
  fieldOptions: PrismFieldCatalogOption[];
  numericFieldOptions: PrismFieldCatalogOption[];
  projectionFieldMetadata: PrismFieldMetadataRegistry;
  fieldSignature: string;
  tagSuggestions: PrismBuilderTagSuggestion[];
  linkSuggestions: PrismBuilderLinkSuggestion[];
  objectScopeSuggestions: PrismBuilderObjectScopeSuggestion[];
  facetSignature: string;
}

export function createPrismBuilderPreviewCatalogState(): PrismBuilderPreviewCatalogState {
  return {
    fieldOptions: [],
    numericFieldOptions: [],
    projectionFieldMetadata: {},
    fieldSignature: "",
    tagSuggestions: [],
    linkSuggestions: [],
    objectScopeSuggestions: [
      { label: "钱包", count: 0 },
      { label: "项目", count: 0 },
      { label: "人物", count: 0 },
      { label: "任务", count: 0 }
    ],
    facetSignature: ""
  };
}

export function updatePrismBuilderFieldCatalogState(
  state: PrismBuilderPreviewCatalogState,
  input: {
    result: PrismExecutionResultV1;
    valueField?: string;
    conditionFields?: string[];
  }
): boolean {
  const catalog = prismBuilderFieldCatalogFromResult({
    result: input.result,
    projectionFieldMetadata: state.projectionFieldMetadata,
    valueField: input.valueField,
    conditionFields: input.conditionFields,
    previousSignature: state.fieldSignature
  });
  if (!catalog.changed) return false;
  state.fieldOptions = catalog.fieldOptions;
  state.numericFieldOptions = catalog.numericFieldOptions;
  state.fieldSignature = catalog.fieldSignature;
  return true;
}

export function updatePrismBuilderFacetSuggestionCatalogState(
  state: PrismBuilderPreviewCatalogState,
  input: {
    result: PrismExecutionResultV1;
    semanticDefinitions: ContractSemanticDefinitionInventory;
    semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory;
  }
): boolean {
  const catalog = prismBuilderFacetSuggestionCatalogFromResult({
    result: input.result,
    semanticDefinitions: input.semanticDefinitions,
    semanticConflictMarker: input.semanticConflictMarker,
    previousSignature: state.facetSignature
  });
  if (!catalog.changed) return false;
  state.tagSuggestions = catalog.tagSuggestions;
  state.linkSuggestions = catalog.linkSuggestions;
  state.facetSignature = catalog.facetSignature;
  return true;
}

export function updatePrismBuilderObjectScopeSuggestionState(
  state: PrismBuilderPreviewCatalogState,
  input: {
    objects: ObjectRecord[];
    semanticDefinitions: ContractSemanticDefinitionInventory;
    semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory;
  }
): void {
  state.objectScopeSuggestions = prismBuilderObjectScopeSuggestions({
    objects: input.objects,
    semanticDefinitions: input.semanticDefinitions,
    fallbackSuggestions: state.objectScopeSuggestions,
    semanticConflictMarker: input.semanticConflictMarker
  });
}
