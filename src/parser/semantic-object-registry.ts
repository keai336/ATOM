import type { ContractOwnedSemanticObjectDefinition, ContractSemanticDefinitionInventory } from "../contracts/application-contracts";
import { ObjectTypeRegistry, type ObjectTypeDefinition } from "./registries";

export interface SemanticObjectDefinitionInventoryLike {
  objectDefinitions: ContractOwnedSemanticObjectDefinition[];
}

export function objectTypeDefinitionsFromSemanticDefinitions(
  inventory: ContractSemanticDefinitionInventory | SemanticObjectDefinitionInventoryLike
): ObjectTypeDefinition[] {
  const byType = new Map<string, ObjectTypeDefinition>();
  for (const definition of inventory.objectDefinitions) {
    const objectType = definition.objectType.trim();
    const supertags = normalizeSupertags(definition.supertags);
    if (!objectType || !supertags.length) continue;
    const existing = byType.get(objectType);
    byType.set(objectType, existing ? {
      ...existing,
      supertags: unique([...existing.supertags, ...supertags])
    } : {
      objectType,
      supertags,
      version: parserCompatObjectVersion(objectType)
    });
  }
  return [...byType.values()].sort((left, right) => left.objectType.localeCompare(right.objectType));
}

export function createObjectRegistryFromSemanticDefinitions(
  inventory: ContractSemanticDefinitionInventory | SemanticObjectDefinitionInventoryLike
): ObjectTypeRegistry {
  const registry = new ObjectTypeRegistry();
  for (const definition of objectTypeDefinitionsFromSemanticDefinitions(inventory)) registry.register(definition);
  return registry;
}

export function parserCompatObjectVersion(objectType: string): string {
  return `${objectType}Object@1`;
}

function normalizeSupertags(values: string[]): string[] {
  return unique(values.map((value) => value.trim().replace(/^#/, "")).filter(Boolean));
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
