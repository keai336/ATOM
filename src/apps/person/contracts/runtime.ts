import { CONTRACT_VERSIONS } from "../../../constants";
import type { ContractDefinition } from "../../../contracts/contract-registry";
import { numberProp, objectConfigContract, readProp } from "../../runtime-contract-helpers";

export function personRuntimeContracts(): ContractDefinition[] {
  return [objectConfigContract("personConfig", "person", CONTRACT_VERSIONS.personConfig, (object) => ({
    birthday: readProp(object, ["生日", "birthday"]),
    birthdayType: readProp(object, ["生日类型", "birthdayType", "Type"]),
    relation: readProp(object, ["关系", "relation"]),
    importance: numberProp(object, ["重要度", "importance"])
  }))];
}
