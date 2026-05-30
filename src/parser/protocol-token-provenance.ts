import type { ContractSemanticDefinitionInventory } from "../contracts/application-contracts";
import {
  extractProtocolTokenOccurrencesFromDefinitions,
  normalizeProtocolTokenDefinitions,
  type ProtocolTokenDefinitionInventoryLike,
  type SemanticProtocolTokenDefinition,
  type SemanticProtocolTokenOccurrence
} from "./protocol-tokens";

export type {
  ProtocolTokenDefinitionInventoryLike,
  SemanticProtocolTokenDefinition,
  SemanticProtocolTokenOccurrence
} from "./protocol-tokens";

export function protocolTokenDefinitionsFromSemanticDefinitions(
  inventory: ContractSemanticDefinitionInventory | ProtocolTokenDefinitionInventoryLike
): SemanticProtocolTokenDefinition[] {
  return normalizeProtocolTokenDefinitions(inventory);
}

export function extractProtocolTokenOccurrences(
  text: string,
  inventory: ContractSemanticDefinitionInventory | ProtocolTokenDefinitionInventoryLike
): SemanticProtocolTokenOccurrence[] {
  return extractProtocolTokenOccurrencesFromDefinitions(text, protocolTokenDefinitionsFromSemanticDefinitions(inventory));
}
