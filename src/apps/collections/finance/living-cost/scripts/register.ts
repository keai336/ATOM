import type { AtomExtensionAPI } from "../../../../../api";
import { createLivingCostApplicationContract } from "../contract";
import { livingCostRuntimeContracts } from "../contracts/runtime";
import { livingCostAppPackage } from "../manifest";

export function registerLivingCostApp(api: AtomExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(livingCostAppPackage),
    api.registerApplicationContract(createLivingCostApplicationContract()),
    ...livingCostRuntimeContracts().map((contract) => api.registerContract(contract))
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
