import { CONTRACT_VERSIONS } from "../../../../../constants";
import type { ContractDefinition } from "../../../../../contracts/contract-registry";
import type { AtomRecord } from "../../../../../types";

export function livingCostRuntimeContracts(): ContractDefinition[] {
  return [{
    namespace: "livingCost",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.livingCost,
    appliesTo: (record) => /\bLIFE\s*:/i.test((record as AtomRecord).rawText),
    parse: (record) => {
      const atom = record as AtomRecord;
      const match = atom.rawText.match(/\bLIFE\s*:\s*(\d+)(@@|@([^\s;,，]*))?/i);
      const days = match ? Number(match[1]) : null;
      const suffix = match?.[2] ?? null;
      const value = match?.[3]?.trim() ?? null;
      const retiredDate = value ? normalizeRetiredDate(value) : null;
      const actualDays = suffix === "@@"
        ? days
        : value && /^\d+$/.test(value) && !retiredDate ? Number(value)
          : null;
      return {
        payload: {
          days,
          lifetime: suffix === "@@",
          retired: false,
          retiredDate,
          actualDays,
          actual: suffix === "@@" ? String(days ?? "") : value
        }
      };
    }
  }];
}

function normalizeRetiredDate(value: string): string | null {
  const normalized = value.trim().replace(/\//g, "-");
  if (/^\d{8}$/.test(normalized)) {
    return `${normalized.slice(0, 4)}-${normalized.slice(4, 6)}-${normalized.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return normalized;
  return null;
}
