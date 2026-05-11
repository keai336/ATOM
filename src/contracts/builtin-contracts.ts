import { CONTRACT_VERSIONS } from "../constants";
import type { AtomRecord, ObjectRecord } from "../types";
import { ContractRegistry } from "./contract-registry";

export function createDefaultContractRegistry(): ContractRegistry {
  const registry = new ContractRegistry();

  registry.register({
    namespace: "wallet",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.wallet,
    appliesTo: (record) => (record as AtomRecord).atomType === "bill",
    parse: (record) => {
      const atom = record as AtomRecord;
      const amount = typeof atom.value.amount === "number" ? atom.value.amount : null;
      const billDate = typeof atom.value.billDate === "string" ? atom.value.billDate : null;
      const installment = atom.rawText.match(/\bMULTI\s*:\s*([^\s;,，]+)/i)?.[1] ?? null;
      return {
        payload: {
          amount,
          billDate,
          occurredAt: atom.occurredAt ?? null,
          installment,
          links: atom.displayParts.filter((part) => part.type === "link").map((part) => part.target)
        }
      };
    }
  });

  registry.register({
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
          retired: match?.[2] === "@@",
          actual: match?.[3] ?? null
        }
      };
    }
  });

  registry.register({
    namespace: "source",
    ownerType: "atom",
    version: CONTRACT_VERSIONS.source,
    appliesTo: (record) => /\bSOURCE\s*:\s*\[\[/i.test((record as AtomRecord).rawText),
    parse: (record) => {
      const source = (record as AtomRecord).rawText.match(/\bSOURCE\s*:\s*\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/i)?.[1] ?? null;
      return { payload: { source } };
    }
  });

  for (const definition of [
    ["walletConfig", "wallet", CONTRACT_VERSIONS.walletConfig],
    ["projectConfig", "project", CONTRACT_VERSIONS.projectConfig],
    ["personConfig", "person", CONTRACT_VERSIONS.personConfig],
    ["taskConfig", "task", CONTRACT_VERSIONS.taskConfig]
  ] as const) {
    registry.register({
      namespace: definition[0],
      ownerType: "object",
      version: definition[2],
      appliesTo: (record) => (record as ObjectRecord).objectType === definition[1],
      parse: (record) => {
        const object = record as ObjectRecord;
        return {
          payload: {
            name: object.name,
            aliases: object.aliases,
            supertag: object.supertag,
            props: object.props
          }
        };
      }
    });
  }

  return registry;
}

