import { CONTRACT_VERSIONS } from "../../../constants";
import type { ContractDefinition } from "../../../contracts/contract-registry";
import { numberProp, objectConfigContract, readProp } from "../../runtime-contract-helpers";

export function projectRuntimeContracts(): ContractDefinition[] {
  return [objectConfigContract("projectConfig", "project", CONTRACT_VERSIONS.projectConfig, (object) => ({
    status: readProp(object, ["状态", "status"]),
    goal: readProp(object, ["目标", "goal"]),
    budget: numberProp(object, ["预算", "budget"]),
    progress: numberProp(object, ["进度", "progress"])
  }))];
}
