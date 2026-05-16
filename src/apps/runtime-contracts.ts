import type { ContractDefinition } from "../contracts/contract-registry";
import { livingCostRuntimeContracts } from "./living-cost/contracts/runtime";
import { personRuntimeContracts } from "./person/contracts/runtime";
import { projectRuntimeContracts } from "./project/contracts/runtime";
import { taskRuntimeContracts } from "./task/contracts/runtime";
import { walletRuntimeContracts } from "./wallet/contracts/runtime";

export function createBuiltInAppRuntimeContracts(): ContractDefinition[] {
  return [
    ...walletRuntimeContracts(),
    ...livingCostRuntimeContracts(),
    ...personRuntimeContracts(),
    ...projectRuntimeContracts(),
    ...taskRuntimeContracts()
  ];
}
