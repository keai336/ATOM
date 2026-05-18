import type { LifeOSExtensionAPI } from "../../../../../api";
import { createWalletApplicationContract } from "../contract";
import { walletAppPackage } from "../manifest";
import { walletRuntimeContracts } from "../contracts/runtime";

export function registerWalletApp(api: LifeOSExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(walletAppPackage),
    api.registerApplicationContract(createWalletApplicationContract()),
    ...walletRuntimeContracts().map((contract) => api.registerContract(contract))
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
