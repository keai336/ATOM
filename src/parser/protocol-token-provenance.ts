import type {
  ContractOwnedProtocolToken,
  ContractProtocolTokenKind,
  ContractSemanticDefinitionInventory,
  ContractSemanticDefinitionSource
} from "../contracts/application-contracts";

export interface ProtocolTokenDefinitionInventoryLike {
  protocolTokens: ContractOwnedProtocolToken[];
}

export interface SemanticProtocolTokenDefinition {
  token: string;
  aliases: string[];
  kind: ContractProtocolTokenKind;
  source?: ContractSemanticDefinitionSource;
  appliesToAtomTypes?: string[];
  description: string;
  migrationTarget?: string;
  contractId: string;
  namespace: string;
  ownerApp: string;
}

export interface SemanticProtocolTokenOccurrence extends SemanticProtocolTokenDefinition {
  alias: string;
  raw: string;
  value?: string;
  start: number;
  end: number;
  evidence: ContractProtocolTokenKind;
}

export function protocolTokenDefinitionsFromSemanticDefinitions(
  inventory: ContractSemanticDefinitionInventory | ProtocolTokenDefinitionInventoryLike
): SemanticProtocolTokenDefinition[] {
  return inventory.protocolTokens
    .map((definition) => ({
      ...definition,
      token: definition.token.trim(),
      aliases: unique((definition.aliases.length ? definition.aliases : [definition.token]).map((alias) => alias.trim()).filter(Boolean))
    }))
    .filter((definition) => definition.token && definition.aliases.length)
    .sort((left, right) => left.token.localeCompare(right.token) || left.contractId.localeCompare(right.contractId));
}

export function extractProtocolTokenOccurrences(
  text: string,
  inventory: ContractSemanticDefinitionInventory | ProtocolTokenDefinitionInventoryLike
): SemanticProtocolTokenOccurrence[] {
  const source = String(text ?? "");
  const occurrences = protocolTokenDefinitionsFromSemanticDefinitions(inventory)
    .flatMap((definition) => extractDefinitionOccurrences(source, definition));
  return uniqueOccurrences(occurrences).sort((left, right) => left.start - right.start || left.end - right.end || left.token.localeCompare(right.token));
}

function extractDefinitionOccurrences(text: string, definition: SemanticProtocolTokenDefinition): SemanticProtocolTokenOccurrence[] {
  const occurrences: SemanticProtocolTokenOccurrence[] = [];
  const aliases = unique(definition.aliases).sort((left, right) => right.length - left.length || left.localeCompare(right));
  for (const alias of aliases) {
    if (definition.kind === "tag") occurrences.push(...extractTagOccurrences(text, definition, alias));
    else if (definition.kind === "protocol-line") occurrences.push(...extractProtocolLineOccurrences(text, definition, alias));
    else occurrences.push(...extractDirectiveOccurrences(text, definition, alias));
  }
  return occurrences;
}

function extractTagOccurrences(
  text: string,
  definition: SemanticProtocolTokenDefinition,
  alias: string
): SemanticProtocolTokenOccurrence[] {
  const normalized = alias.replace(/^#/, "").trim();
  if (!normalized) return [];
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_/-])(#${escapeRegExp(normalized)})(?=$|[^\\p{L}\\p{N}_/-])`, "giu");
  return [...text.matchAll(pattern)].map((match) => {
    const index = match.index ?? 0;
    const prefix = match[1] ?? "";
    const raw = match[2] ?? "";
    return occurrence(definition, raw, index + prefix.length, index + prefix.length + raw.length);
  });
}

function extractDirectiveOccurrences(
  text: string,
  definition: SemanticProtocolTokenDefinition,
  alias: string
): SemanticProtocolTokenOccurrence[] {
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_/-])(${escapeRegExp(alias)})\\s*:\\s*(\\[\\[[^\\n]*?\\]\\]|[^\\s\\n;,，；]*)`, "giu");
  return [...text.matchAll(pattern)].map((match) => {
    const index = match.index ?? 0;
    const prefix = match[1] ?? "";
    const rawAlias = match[2] ?? "";
    const value = normalizeOccurrenceValue(match[3] ?? "");
    const start = index + prefix.length;
    return occurrence(definition, rawAlias, start, index + match[0].length, value);
  });
}

function extractProtocolLineOccurrences(
  text: string,
  definition: SemanticProtocolTokenDefinition,
  alias: string
): SemanticProtocolTokenOccurrence[] {
  const pattern = new RegExp(`(^|\\n)(\\s*(?:[-*+]\\s*)?(?:\\[[ xX/]\\]\\s*)?)(${escapeRegExp(alias)})\\s*:\\s*([^\\n]*)`, "giu");
  return [...text.matchAll(pattern)].map((match) => {
    const index = match.index ?? 0;
    const linePrefix = match[1] ?? "";
    const indent = match[2] ?? "";
    const rawAlias = match[3] ?? "";
    const value = normalizeOccurrenceValue(match[4] ?? "");
    const start = index + linePrefix.length + indent.length;
    return occurrence(definition, rawAlias, start, index + match[0].length, value);
  });
}

function occurrence(
  definition: SemanticProtocolTokenDefinition,
  raw: string,
  start: number,
  end: number,
  value?: string
): SemanticProtocolTokenOccurrence {
  return {
    ...definition,
    alias: raw,
    raw,
    start,
    end,
    evidence: definition.kind,
    ...(value ? { value } : {})
  };
}

function normalizeOccurrenceValue(value: string): string | undefined {
  const normalized = value.trim().replace(/[;；,，]+$/, "").trim();
  return normalized || undefined;
}

function uniqueOccurrences(occurrences: SemanticProtocolTokenOccurrence[]): SemanticProtocolTokenOccurrence[] {
  const byKey = new Map<string, SemanticProtocolTokenOccurrence>();
  for (const occurrence of occurrences) {
    const key = `${occurrence.contractId}\u0000${occurrence.token}\u0000${occurrence.start}\u0000${occurrence.end}`;
    const existing = byKey.get(key);
    if (!existing || occurrence.raw.length > existing.raw.length) byKey.set(key, occurrence);
  }
  return [...byKey.values()];
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
