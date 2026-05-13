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
      const billingDate = typeof atom.value.billDate === "string" ? atom.value.billDate : null;
      const multiRule = atom.rawText.match(/\bMULTI\s*:\s*([^\s;,，]+)/i)?.[1] ?? null;
      const walletTarget = atom.rawText.match(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/)?.[1] ?? null;
      const repaymentRecords = parseRepaymentRecords(atom.rawText);
      return {
        payload: {
          amount,
          billingDate,
          billDate: billingDate,
          occurredAt: atom.occurredAt ?? null,
          multiRule,
          installment: multiRule,
          repaymentRecords,
          walletTarget,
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
          lifetime: match?.[2] === "@@",
          retired: match?.[2] === "@@",
          retiredDate: match?.[3]?.match(/^\d{4}-\d{2}-\d{2}$/) ? match[3] : null,
          actualDays: match?.[3] && !match[3].match(/^\d{4}-\d{2}-\d{2}$/) ? Number(match[3]) || null : null,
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

  registry.register(objectConfigContract("walletConfig", "wallet", CONTRACT_VERSIONS.walletConfig, (object) => ({
    walletKind: readProp(object, ["类型", "walletType", "type"]),
    creditLimit: numberProp(object, ["信用额度", "信用", "creditLimit"]),
    billingDay: numberProp(object, ["账单日", "billingDay"]),
    repaymentDay: numberProp(object, ["还款日", "repaymentDay"]),
    repaymentTerms: repaymentTermsProp(object),
    initialBalance: numberProp(object, ["初始余额", "initialBalance"])
  })));
  registry.register(objectConfigContract("projectConfig", "project", CONTRACT_VERSIONS.projectConfig, (object) => ({
    status: readProp(object, ["状态", "status"]),
    goal: readProp(object, ["目标", "goal"]),
    budget: numberProp(object, ["预算", "budget"]),
    progress: numberProp(object, ["进度", "progress"])
  })));
  registry.register(objectConfigContract("personConfig", "person", CONTRACT_VERSIONS.personConfig, (object) => ({
    birthday: readProp(object, ["生日", "birthday"]),
    birthdayType: readProp(object, ["生日类型", "birthdayType", "Type"]),
    relation: readProp(object, ["关系", "relation"]),
    importance: numberProp(object, ["重要度", "importance"])
  })));
  registry.register(objectConfigContract("taskConfig", "task", CONTRACT_VERSIONS.taskConfig, (object) => ({
    status: readProp(object, ["状态", "status"]),
    dueDate: readProp(object, ["截止日", "dueDate"]),
    priority: readProp(object, ["优先级", "priority"]),
    project: readProp(object, ["项目", "project"])
  })));

  return registry;
}

function objectConfigContract(
  namespace: string,
  objectType: string,
  version: string,
  config: (object: ObjectRecord) => Record<string, unknown>
) {
  return {
    namespace,
    ownerType: "object" as const,
    version,
    appliesTo: (record: AtomRecord | ObjectRecord) => (record as ObjectRecord).objectType === objectType,
    parse: (record: AtomRecord | ObjectRecord) => {
      const object = record as ObjectRecord;
      return {
        payload: {
          name: object.name,
          aliases: object.aliases,
          supertag: object.supertag,
          props: object.props,
          ...config(object)
        }
      };
    }
  };
}

function parseRepaymentRecords(text: string): string[] {
  const matches = text.match(/\b(?:REPAY|还款)\s*:\s*[^\s;,，]+/gi) ?? [];
  return matches.map((item) => item.replace(/^\b(?:REPAY|还款)\s*:\s*/i, ""));
}

function readProp(object: ObjectRecord, keys: string[]): unknown {
  for (const key of keys) {
    if (object.props[key] !== undefined) return object.props[key];
  }
  return null;
}

function numberProp(object: ObjectRecord, keys: string[]): number | null {
  const value = readProp(object, keys);
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function repaymentTermsProp(object: ObjectRecord): number[] | null {
  const value = readProp(object, ["还款日", "repaymentTerms"]);
  const numbers = Array.isArray(value)
    ? value.map(Number).filter(Number.isFinite)
    : typeof value === "string"
      ? value.split(/[,，\s]+/).map(Number).filter(Number.isFinite)
      : Number.isFinite(Number(value))
        ? [Number(value)]
        : [];
  if (numbers.length >= 3) return numbers.slice(0, 3);
  if (numbers.length === 1) return [15, 14, numbers[0]];
  return null;
}
