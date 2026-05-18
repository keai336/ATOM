import type { ContractDefinition } from "../contracts/contract-registry";
import { personRuntimeContracts } from "./person/contracts/runtime";
import { projectRuntimeContracts } from "./project/contracts/runtime";
import { taskRuntimeContracts } from "./task/contracts/runtime";
import { livingCostRuntimeContracts, walletRuntimeContracts } from "./collections/finance";

export function createBuiltInAppRuntimeContracts(): ContractDefinition[] {
  return [
    ...walletRuntimeContracts(),
    ...livingCostRuntimeContracts(),
    ...personRuntimeContracts(),
    ...projectRuntimeContracts(),
    ...taskRuntimeContracts()
  ];
}
