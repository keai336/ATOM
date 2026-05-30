import type { ObjectIdentityMatchBasis } from "../core/object-identity";
import type {
  ContractSemanticConflictKind,
  ContractSemanticDefinitionInventory
} from "../contracts/application-contracts";
import { protocolTokenDefinitionsFromSemanticDefinitions, type SemanticProtocolTokenDefinition } from "../parser/protocol-token-provenance";
import {
  collectPrismFieldCatalog,
  ensurePrismFieldOption,
  sortPrismFieldCatalog,
  type PrismFieldCatalogOption,
  type PrismFieldMetadataRegistry
} from "../prism/prism-field-catalog";
import type { PrismExecutionResultV1, PrismFacetBucketV1 } from "../prism/prism-spec";
import { normalizePrismFacetStoredValue } from "../prism/prism-token-input";
import type { ObjectRecord } from "../types";

export interface PrismBuilderLinkSuggestion {
  label: string;
  value: string;
  count: number;
  targetPath?: string;
  role?: string;
  objectSourcePath?: string;
  objectType?: string;
  supertag?: string;
  objectMatchBasis?: ObjectIdentityMatchBasis;
  objectCandidateCount?: number;
}

export interface PrismBuilderSemanticConflictMarker {
  semanticConflictCount?: number;
  semanticConflictKinds?: ContractSemanticConflictKind[];
  semanticConflictOwners?: string[];
  semanticConflictMessages?: string[];
}

export interface PrismBuilderTagSuggestion extends PrismBuilderSemanticConflictMarker {
  label: string;
  count: number;
  token?: string;
  ownerApp?: string;
  namespace?: string;
  contractId?: string;
  kind?: SemanticProtocolTokenDefinition["kind"];
  source?: SemanticProtocolTokenDefinition["source"];
}

export interface PrismBuilderObjectScopeSuggestion extends PrismBuilderSemanticConflictMarker {
  label: string;
  count: number;
  objectType?: string;
  supertag?: string;
  ownerApp?: string;
  namespace?: string;
  contractId?: string;
  source?: string;
}

export type PrismBuilderSemanticConflictMarkerFactory = (
  value: string | undefined,
  kinds: ContractSemanticConflictKind[]
) => PrismBuilderSemanticConflictMarker;

export interface PrismBuilderFieldCatalogResult {
  fieldOptions: PrismFieldCatalogOption[];
  numericFieldOptions: PrismFieldCatalogOption[];
  fieldSignature: string;
  changed: boolean;
}

export function prismBuilderFieldCatalogFromResult(input: {
  result: PrismExecutionResultV1;
  projectionFieldMetadata: PrismFieldMetadataRegistry;
  valueField?: string;
  conditionFields?: string[];
  previousSignature?: string;
}): PrismBuilderFieldCatalogResult {
  const records = input.result.trace.scoped.records.length ? input.result.trace.scoped.records : input.result.trace.selected.records;
  const options = collectPrismFieldCatalog(records, input.projectionFieldMetadata);
  const numeric = options.filter((option) => option.kind === "number" || option.numericCount > 0);
  const required = new Set([
    input.valueField,
    ...(input.conditionFields ?? [])
  ].filter((value): value is string => !!value));
  for (const field of required) {
    if (!options.some((option) => option.field === field)) {
      options.push(...ensurePrismFieldOption([], field, input.projectionFieldMetadata));
    }
    if (!numeric.some((option) => option.field === field) && field === input.valueField) {
      numeric.push(...ensurePrismFieldOption([], field, input.projectionFieldMetadata));
    }
  }
  sortPrismFieldCatalog(options);
  sortPrismFieldCatalog(numeric);
  const fieldSignature = JSON.stringify({
    fields: options.map((option) => [option.field, option.kind, option.count, option.numericCount, option.dateCount]),
    numeric: numeric.map((option) => [option.field, option.kind, option.count, option.numericCount])
  });
  return {
    fieldOptions: options,
    numericFieldOptions: numeric,
    fieldSignature,
    changed: fieldSignature !== input.previousSignature
  };
}

export interface PrismBuilderFacetSuggestionCatalogResult {
  tagSuggestions: PrismBuilderTagSuggestion[];
  linkSuggestions: PrismBuilderLinkSuggestion[];
  facetSignature: string;
  changed: boolean;
}

export function prismBuilderFacetSuggestionCatalogFromResult(input: {
  result: PrismExecutionResultV1;
  semanticDefinitions: ContractSemanticDefinitionInventory;
  semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory;
  previousSignature?: string;
}): PrismBuilderFacetSuggestionCatalogResult {
  const tagRows = input.result.facetBuckets
    .filter((bucket) => bucket.dimension === "tag")
    .map((bucket) => ({ label: bucket.label, count: bucket.count }))
    .slice(0, 60);
  const tagSuggestions = prismBuilderMergeProtocolTagSuggestions(
    tagRows,
    prismBuilderProtocolTagSuggestions(input.semanticDefinitions, input.semanticConflictMarker)
  );
  const linkSuggestions = input.result.facetBuckets
    .filter((bucket) => bucket.dimension === "link")
    .map((bucket) => prismBuilderLinkSuggestionFromBucket(bucket))
    .slice(0, 60);
  const facetSignature = JSON.stringify({ tags: tagSuggestions, links: linkSuggestions });
  return {
    tagSuggestions,
    linkSuggestions,
    facetSignature,
    changed: facetSignature !== input.previousSignature
  };
}

export function prismBuilderLinkSuggestionFromBucket(bucket: PrismFacetBucketV1): PrismBuilderLinkSuggestion {
  const links = bucket.items.flatMap((item) => item.facetLinks).filter((link) => link.key === bucket.key);
  const link = links.find((candidate) => candidate.objectSourcePath) ?? links[0];
  const stableValue = link?.objectSourcePath || link?.targetPath || bucket.label;
  return {
    label: bucket.label,
    value: normalizePrismFacetStoredValue(stableValue),
    count: bucket.count,
    targetPath: link?.targetPath,
    role: link?.role,
    objectSourcePath: link?.objectSourcePath,
    objectType: link?.objectType,
    supertag: link?.supertag,
    objectMatchBasis: link?.objectMatchBasis,
    objectCandidateCount: link?.objectCandidateCount
  };
}

export function prismBuilderMergeProtocolTagSuggestions(
  rows: PrismBuilderTagSuggestion[],
  protocolSuggestions: PrismBuilderTagSuggestion[]
): PrismBuilderTagSuggestion[] {
  const byLabel = new Map<string, PrismBuilderTagSuggestion>();
  for (const row of rows) {
    const label = normalizePrismFacetStoredValue(row.label);
    if (!label) continue;
    byLabel.set(label, { ...row, label });
  }
  for (const suggestion of protocolSuggestions) {
    const existing = byLabel.get(suggestion.label);
    byLabel.set(suggestion.label, existing ? { ...suggestion, count: existing.count } : suggestion);
  }
  return [...byLabel.values()]
    .sort((left, right) => right.count - left.count || Number(Boolean(right.ownerApp)) - Number(Boolean(left.ownerApp)) || left.label.localeCompare(right.label, "zh-CN"))
    .slice(0, 80);
}

export function prismBuilderProtocolTagSuggestions(
  semanticDefinitions: ContractSemanticDefinitionInventory,
  semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory
): PrismBuilderTagSuggestion[] {
  const byLabel = new Map<string, PrismBuilderTagSuggestion>();
  const definitions = protocolTokenDefinitionsFromSemanticDefinitions(semanticDefinitions);
  for (const definition of definitions.filter((item) => item.kind === "tag")) {
    for (const alias of definition.aliases) {
      const label = normalizePrismFacetStoredValue(alias);
      if (!label) continue;
      byLabel.set(label, {
        label,
        count: 0,
        token: definition.token,
        ownerApp: definition.ownerApp,
        namespace: definition.namespace,
        contractId: definition.contractId,
        kind: definition.kind,
        source: definition.source,
        ...semanticConflictMarker(label, ["protocol-token", "protocol-alias"])
      });
    }
  }
  return [...byLabel.values()];
}

export function prismBuilderObjectScopeSuggestions(input: {
  objects: Pick<ObjectRecord, "objectType" | "supertag">[];
  semanticDefinitions: ContractSemanticDefinitionInventory;
  fallbackSuggestions: PrismBuilderObjectScopeSuggestion[];
  semanticConflictMarker: PrismBuilderSemanticConflictMarkerFactory;
}): PrismBuilderObjectScopeSuggestion[] {
  const byLabel = new Map<string, PrismBuilderObjectScopeSuggestion>();
  const upsert = (value: string | undefined, patch: Partial<PrismBuilderObjectScopeSuggestion> = {}) => {
    const label = normalizePrismFacetStoredValue(value ?? "");
    if (!label) return;
    const existing = byLabel.get(label) ?? { label, count: 0 };
    byLabel.set(label, { ...existing, ...patch, label, count: patch.count ?? existing.count });
  };
  for (const object of input.objects) {
    for (const value of [object.supertag, object.objectType]) {
      const label = normalizePrismFacetStoredValue(value ?? "");
      if (!label) continue;
      const existing = byLabel.get(label);
      upsert(label, { count: (existing?.count ?? 0) + 1, objectType: object.objectType, supertag: object.supertag });
    }
  }
  for (const definition of input.semanticDefinitions.objectDefinitions) {
    for (const label of [definition.objectType, ...definition.supertags]) {
      upsert(label, {
        objectType: definition.objectType,
        supertag: definition.supertags[0],
        ownerApp: definition.ownerApp,
        namespace: definition.namespace,
        contractId: definition.contractId,
        source: definition.source,
        ...input.semanticConflictMarker(label, ["object-type", "object-supertag"])
      });
    }
  }
  for (const fallback of input.fallbackSuggestions) {
    if (!byLabel.has(fallback.label)) {
      upsert(fallback.label, fallback);
    }
  }
  return [...byLabel.values()]
    .sort((left, right) => right.count - left.count || Number(Boolean(right.ownerApp)) - Number(Boolean(left.ownerApp)) || left.label.localeCompare(right.label, "zh-CN"))
    .slice(0, 40);
}
