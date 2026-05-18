import { CONTRACT_VERSIONS } from "../../../../../constants";
import type { ContractDefinition } from "../../../../../contracts/contract-registry";
import type { AtomRecord, ObjectRecord } from "../../../../../types";
import { numberProp, objectConfigContract, readProp } from "../../../../runtime-contract-helpers";

export function walletRuntimeContracts(): ContractDefinition[] {
  return [
    {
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
    },
    objectConfigContract("walletConfig", "wallet", CONTRACT_VERSIONS.walletConfig, (object) => ({
      walletKind: readProp(object, ["类型", "walletType", "type"]),
      creditLimit: numberProp(object, ["信用", "creditLimit"]),
      billingDay: numberProp(object, ["账单日", "billingDay"]),
      repaymentDay: numberProp(object, ["还款日", "repaymentDay"]),
      repaymentTerms: repaymentTermsProp(object),
      initialBalance: numberProp(object, ["初始余额", "initialBalance"])
    }))
  ];
}

function parseRepaymentRecords(text: string): string[] {
  const matches = text.match(/\b(?:REPAY|还款)\s*:\s*[^\s;,，]+/gi) ?? [];
  return matches.map((item) => item.replace(/^\b(?:REPAY|还款)\s*:\s*/i, ""));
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
