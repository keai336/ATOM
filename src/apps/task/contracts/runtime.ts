import { CONTRACT_VERSIONS } from "../../../constants";
import type { ContractDefinition } from "../../../contracts/contract-registry";
import { objectConfigContract, readProp } from "../../runtime-contract-helpers";

export function taskRuntimeContracts(): ContractDefinition[] {
  return [objectConfigContract("taskConfig", "task", CONTRACT_VERSIONS.taskConfig, (object) => ({
    status: readProp(object, ["状态", "status"]),
    dueDate: readProp(object, ["截止日", "dueDate"]),
    priority: readProp(object, ["优先级", "priority"]),
    project: readProp(object, ["项目", "project"])
  }))];
}
