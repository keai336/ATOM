export type PrismFacetTokenDimension = "tag" | "link";
export type PrismFacetTokenMode = "include" | "exclude";

export interface PrismFacetToken {
  value: string;
  mode?: PrismFacetTokenMode;
}

export function splitPrismFacetValues(value: string | undefined): string[] {
  return String(value ?? "").split(/[,，、|\n]/).map((item) => item.trim()).filter(Boolean);
}

export function normalizePrismFacetValue(value: string): string {
  return normalizePrismFacetStoredValue(value).toLowerCase();
}

export function normalizePrismFacetStoredValue(value: string): string {
  return value
    .replace(/^\s*!/, "")
    .replace(/^\s*-/, "")
    .replace(/^\s*\[\[/, "")
    .replace(/\]\]\s*$/, "")
    .replace(/\|.*$/, "")
    .replace(/^\s*#/, "")
    .trim();
}

export function prismFacetTokenLabel(value: string, dimension: PrismFacetTokenDimension): string {
  const label = normalizePrismFacetStoredValue(value);
  return dimension === "tag" ? `#${label}` : `[[${label}]]`;
}

export function parsePrismTagTokenText(text: string): PrismFacetToken[] {
  return parseTokenText(text).map((token) => {
    const mode: PrismFacetTokenMode | undefined = /^[!-]/.test(token.trim()) ? "exclude" : undefined;
    return { value: normalizePrismFacetStoredValue(token), mode };
  }).filter((token) => token.value);
}

export function parsePrismLinkTokenText(text: string): PrismFacetToken[] {
  const tokens: PrismFacetToken[] = [];
  const linkPattern = /(!|-)?\s*\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g;
  let consumed = text;
  for (const match of text.matchAll(linkPattern)) {
    const mode: PrismFacetTokenMode | undefined = match[1] ? "exclude" : undefined;
    tokens.push({ value: normalizePrismFacetStoredValue(match[2] ?? ""), mode });
    consumed = consumed.replace(match[0], " ");
  }
  for (const token of parseTokenText(consumed)) {
    const mode: PrismFacetTokenMode | undefined = /^[!-]/.test(token) ? "exclude" : undefined;
    const value = normalizePrismFacetStoredValue(token);
    if (value) tokens.push({ value, mode });
  }
  return tokens.filter((token) => token.value);
}

function parseTokenText(text: string): string[] {
  return text
    .split(/[,，、\n]+|\s+(?=(?:[!-]?#?)?[\p{L}\p{N}_/-])/u)
    .map((item) => item.trim())
    .filter(Boolean);
}
