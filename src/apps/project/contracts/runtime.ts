import { CONTRACT_VERSIONS } from "../../../constants";
import type { ContractDefinition } from "../../../contracts/contract-registry";
import type { ObjectRecord } from "../../../types";
import { numberProp, objectConfigContract, readProp } from "../../runtime-contract-helpers";

export function projectRuntimeContracts(): ContractDefinition[] {
  return [objectConfigContract("projectConfig", "project", CONTRACT_VERSIONS.projectConfig, (object) => ({
    status: readProp(object, ["状态", "status"]),
    goal: readProp(object, ["目标", "goal"]),
    budget: numberProp(object, ["预算", "budget"]),
    progress: numberProp(object, ["进度", "progress"]),
    projectTag: textProp(object, ["项目标签", "projectTag", "项目分类", "projectCategory", "分类", "category"]),
    expectedEffort: numberProp(object, ["期望努力值", "expectedEffort", "努力值"]),
    expectedCost: numberProp(object, ["期望投入值", "expectedCost", "期望投入", "预算", "budget"])
  }))];
}

function textProp(object: ObjectRecord, keys: string[]): string | null {
  const value = readProp(object, keys);
  if (Array.isArray(value)) {
    const text = value.map(normalizeText).find(Boolean);
    return text || null;
  }
  const text = normalizeText(value);
  return text || null;
}

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/^#/, "")
    .replace(/\.md$/i, "")
    .trim();
}
