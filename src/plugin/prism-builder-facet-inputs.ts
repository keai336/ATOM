import {
  normalizePrismFacetStoredValue,
  normalizePrismFacetValue,
  parsePrismLinkTokenText,
  parsePrismTagTokenText,
  splitPrismFacetValues,
  type PrismFacetTokenDimension
} from "../prism/prism-token-input";

export type PrismBuilderFacetKey = "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks";
export type PrismBuilderIncludeFacetKey = "includeTags" | "includeLinks";
export type PrismBuilderFacetDimension = PrismFacetTokenDimension;

export type PrismBuilderFacetParams = Partial<Record<PrismBuilderFacetKey, string>>;

export interface PrismBuilderSelectedFacetChip {
  key: PrismBuilderFacetKey;
  label: string;
  value: string;
}

export interface PrismBuilderFacetSuggestionLike {
  label: string;
  value?: string;
}

export function prismBuilderSelectedFacetChips(params: PrismBuilderFacetParams): PrismBuilderSelectedFacetChip[] {
  return [
    ...splitFacetValues(params.includeTags).map((value): PrismBuilderSelectedFacetChip => ({ key: "includeTags", label: `#${value}`, value })),
    ...splitFacetValues(params.excludeTags).map((value): PrismBuilderSelectedFacetChip => ({ key: "excludeTags", label: `排除 #${value}`, value })),
    ...splitFacetValues(params.includeLinks).map((value): PrismBuilderSelectedFacetChip => ({ key: "includeLinks", label: `[[${value}]]`, value })),
    ...splitFacetValues(params.excludeLinks).map((value): PrismBuilderSelectedFacetChip => ({ key: "excludeLinks", label: `排除 [[${value}]]`, value }))
  ];
}

export function prismBuilderAvailableFacetSuggestions<T extends PrismBuilderFacetSuggestionLike>(
  params: PrismBuilderFacetParams,
  key: PrismBuilderFacetKey,
  dimension: PrismBuilderFacetDimension,
  suggestions: T[],
  limit = 8
): T[] {
  const selected = new Set(splitFacetValues(params[key]).map(normalizePrismFacetValue));
  return suggestions
    .filter((suggestion) => !selected.has(normalizePrismFacetValue(prismBuilderFacetSuggestionValue(dimension, suggestion))))
    .slice(0, limit);
}

export function prismBuilderFacetSuggestionValue(dimension: PrismBuilderFacetDimension, suggestion: PrismBuilderFacetSuggestionLike): string {
  return dimension === "tag" ? suggestion.label : suggestion.value ?? suggestion.label;
}

export function prismBuilderFacetSuggestionTokenText(
  key: PrismBuilderFacetKey,
  dimension: PrismBuilderFacetDimension,
  value: string
): string {
  const prefix = key.startsWith("exclude") ? "!" : "";
  return dimension === "tag" ? `${prefix}#${value}` : `${prefix}[[${value}]]`;
}

export function prismBuilderFacetTokenUpdates(
  params: PrismBuilderFacetParams,
  key: PrismBuilderFacetKey,
  dimension: PrismBuilderFacetDimension,
  text: string
): Partial<Record<PrismBuilderFacetKey, string>> {
  const tokens = dimension === "tag" ? parsePrismTagTokenText(text) : parsePrismLinkTokenText(text);
  if (!tokens.length) return {};
  const includeKey: PrismBuilderIncludeFacetKey = dimension === "tag" ? "includeTags" : "includeLinks";
  const excludeKey: Exclude<PrismBuilderFacetKey, PrismBuilderIncludeFacetKey> = dimension === "tag" ? "excludeTags" : "excludeLinks";
  const defaultMode = key.startsWith("exclude") ? "exclude" : "include";
  const values: Record<PrismBuilderFacetKey, string[]> = {
    includeTags: splitFacetValues(params.includeTags),
    excludeTags: splitFacetValues(params.excludeTags),
    includeLinks: splitFacetValues(params.includeLinks),
    excludeLinks: splitFacetValues(params.excludeLinks)
  };
  const changed = new Set<PrismBuilderFacetKey>();
  for (const token of tokens) {
    const targetKey = (token.mode ?? defaultMode) === "exclude" ? excludeKey : includeKey;
    if (appendFacetValue(values[targetKey], token.value)) changed.add(targetKey);
  }
  return Object.fromEntries([...changed].map((changedKey) => [changedKey, values[changedKey].join(", ")])) as Partial<Record<PrismBuilderFacetKey, string>>;
}

export function prismBuilderToggleIncludeFacetValue(
  params: PrismBuilderFacetParams,
  key: PrismBuilderIncludeFacetKey,
  value: string
): string {
  const values = splitFacetValues(params[key]);
  const normalized = normalizePrismFacetValue(value);
  return values.some((item) => normalizePrismFacetValue(item) === normalized)
    ? values.filter((item) => normalizePrismFacetValue(item) !== normalized).join(", ")
    : [...values, value].join(", ");
}

export function prismBuilderRemoveFacetValue(
  params: PrismBuilderFacetParams,
  key: PrismBuilderFacetKey,
  value: string
): string {
  const normalized = normalizePrismFacetValue(value);
  return splitFacetValues(params[key]).filter((item) => normalizePrismFacetValue(item) !== normalized).join(", ");
}

export function prismBuilderHasIncludeFacetValue(
  params: PrismBuilderFacetParams,
  key: PrismBuilderIncludeFacetKey,
  value: string
): boolean {
  const normalized = normalizePrismFacetValue(value);
  return splitFacetValues(params[key]).some((item) => normalizePrismFacetValue(item) === normalized);
}

function appendFacetValue(values: string[], value: string): boolean {
  const normalized = normalizePrismFacetValue(value);
  if (!normalized || values.some((item) => normalizePrismFacetValue(item) === normalized)) return false;
  values.push(normalizePrismFacetStoredValue(value));
  return true;
}

function splitFacetValues(value: string | undefined): string[] {
  return splitPrismFacetValues(value);
}
