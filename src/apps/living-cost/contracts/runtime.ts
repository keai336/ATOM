import { CONTRACT_VERSIONS } from "../../../constants";
import type { ContractDefinition } from "../../../contracts/contract-registry";
import type { AtomRecord } from "../../../types";

export function livingCostRuntimeContracts(): ContractDefinition[] {
  return [{
    namespace: "livingCost",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.livingCost,
    appliesTo: (record) => /\bLIFE\s*:/i.test((record as AtomRecord).rawText),
    parse: (record) => {
      const atom = record as AtomRecord;
      const match = atom.rawText.match(/\bLIFE\s*:\s*(\d+)(@@|@([^\s;,，]*))?/i);
      return {
        payload: {
          days: match ? Number(match[1]) : null,
          lifetime: match?.[2] === "@@",
          retired: match?.[2] === "@@",
          retiredDate: match?.[3]?.match(/^\d{4}-\d{2}-\d{2}$/) ? match[3] : null,
          actualDays: match?.[3] && !match[3].match(/^\d{4}-\d{2}-\d{2}$/) ? Number(match[3]) || null : null,
          actual: match?.[3] ?? null
        }
      };
    }
  }];
}
