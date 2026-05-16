import { createBuiltInAppRuntimeContracts } from "../apps/runtime-contracts";
import { CONTRACT_VERSIONS } from "../constants";
import type { AtomRecord } from "../types";
import { ContractRegistry } from "./contract-registry";

export function createDefaultContractRegistry(): ContractRegistry {
  const registry = new ContractRegistry();

  for (const definition of createBuiltInAppRuntimeContracts()) registry.register(definition);

  registry.register({
    namespace: "source",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.source,
    appliesTo: (record) => /\bSOURCE\s*:\s*\[\[/i.test((record as AtomRecord).rawText),
    parse: (record) => {
      const raw = (record as AtomRecord).rawText.match(/\bSOURCE\s*:\s*(\[\[[^\]]+\]\])/i)?.[1] ?? null;
      const source = raw?.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
      return {
        payload: {
          raw,
          evidenceLinks: source ? [{ target: source[1], label: source[2] ?? source[1] }] : []
        }
      };
    }
  });

  return registry;
}
