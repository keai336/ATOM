import type {
  ContractSemanticConflict,
  ContractSemanticConflictKind
} from "../contracts/application-contracts";
import { normalizePrismFacetStoredValue } from "../prism/prism-token-input";

export interface PrismBuilderSemanticConflictMarker {
  semanticConflictCount?: number;
  semanticConflictKinds?: ContractSemanticConflictKind[];
  semanticConflictOwners?: string[];
  semanticConflictMessages?: string[];
}

export type PrismBuilderSemanticConflictMarkerFactory = (
  value: string | undefined,
  kinds: ContractSemanticConflictKind[]
) => PrismBuilderSemanticConflictMarker;

export function prismBuilderSemanticConflictMarker(input: {
  value: string | undefined;
  kinds: ContractSemanticConflictKind[];
  conflicts: ContractSemanticConflict[];
}): PrismBuilderSemanticConflictMarker {
  const key = prismBuilderSemanticConflictKey(input.value);
  if (!key) return {};
  const conflicts = input.conflicts.filter((conflict) => conflict.key === key && input.kinds.includes(conflict.kind));
  if (!conflicts.length) return {};
  return {
    semanticConflictCount: conflicts.length,
    semanticConflictKinds: uniqueSorted(conflicts.map((conflict) => conflict.kind)),
    semanticConflictOwners: uniqueSorted(conflicts.flatMap((conflict) => conflict.ownerApps)),
    semanticConflictMessages: conflicts.map((conflict) => conflict.message)
  };
}

export function prismBuilderSemanticConflictChip(marker: PrismBuilderSemanticConflictMarker): string {
  if (!marker.semanticConflictCount) return "";
  const owners = marker.semanticConflictOwners?.slice(0, 3).join("/") || "owner";
  return `语义冲突:${owners}`;
}

export function prismBuilderSemanticConflictKey(value: string | undefined): string {
  return normalizePrismFacetStoredValue(value ?? "").toLowerCase();
}

function uniqueSorted<T extends string>(values: T[]): T[] {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}
