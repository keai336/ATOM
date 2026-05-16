import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import { createFinanceApplicationContract } from "./finance/contract";
import { createFinanceSuiteApplicationContract } from "./finance-suite/contract";
import { createLivingCostApplicationContract } from "./living-cost/contract";
import { createPersonApplicationContract } from "./person/contract";
import { createProjectApplicationContract } from "./project/contract";
import { createTaskApplicationContract } from "./task/contract";
import { createWalletApplicationContract } from "./wallet/contract";

export function createBuiltInAppApplicationContracts(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition[] {
  return [
    createWalletApplicationContract(input),
    createLivingCostApplicationContract(input),
    createPersonApplicationContract(input),
    createProjectApplicationContract(input),
    createTaskApplicationContract(input),
    createFinanceApplicationContract(input),
    createFinanceSuiteApplicationContract(input)
  ];
}
