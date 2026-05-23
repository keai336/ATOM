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
        const multiRule = atom.rawText.match(/\bMULTI\s*:\s*[^\s,，]+/i)?.[0]?.replace(/[;,，]+$/, "") ?? null;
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
      creditLimit: numberProp(object, ["信用", "信用额度", "creditLimit"]),
      repaymentTerms: repaymentTermsProp(object),
      initialBalance: numberProp(object, ["初始余额", "initialBalance"])
    }))
  ];
}

function parseRepaymentRecords(text: string): string[] {
  const legacyRecords = text.match(/\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?/g) ?? [];
  const prefixedRecords = text.match(/\b(?:REPAY|还款)\s*:\s*[^\s;,，]+/gi) ?? [];
  return [
    ...legacyRecords,
    ...prefixedRecords.map((item) => item.replace(/^\b(?:REPAY|还款)\s*:\s*/i, ""))
  ];
}

function repaymentTermsProp(object: ObjectRecord): number[] | null {
  const value = readProp(object, ["还款日", "repaymentTerms", "repaymentDay"]);
  const numbers = Array.isArray(value)
    ? value.map(Number).filter(Number.isFinite)
    : typeof value === "string"
      ? value.replace(/^\s*\[|\]\s*$/g, "").split(/[,，\s]+/).map(Number).filter(Number.isFinite)
      : Number.isFinite(Number(value))
        ? [Number(value)]
        : [];
  if (numbers.length >= 3) return numbers.slice(0, 3);
  if (numbers.length === 1) {
    const billingDay = Number(readProp(object, ["账单日", "billingDay"]));
    return [15, Number.isFinite(billingDay) ? billingDay : 14, numbers[0]];
  }
  return null;
}
