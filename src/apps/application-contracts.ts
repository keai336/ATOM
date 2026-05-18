import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import { createFinanceApplicationContract, createFinanceSuiteApplicationContract, createLivingCostApplicationContract, createWalletApplicationContract } from "./collections/finance";
import { createActivityApplicationContract } from "./events";
import { createPersonApplicationContract } from "./person/contract";
import { createProjectApplicationContract } from "./project/contract";
import { createTaskApplicationContract } from "./task/contract";

export function createBuiltInAppApplicationContracts(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition[] {
  return [
    createWalletApplicationContract(input),
    createLivingCostApplicationContract(input),
    createPersonApplicationContract(input),
    createProjectApplicationContract(input),
    createTaskApplicationContract(input),
    createFinanceApplicationContract(input),
    createFinanceSuiteApplicationContract(input),
    createActivityApplicationContract(input)
  ];
}
