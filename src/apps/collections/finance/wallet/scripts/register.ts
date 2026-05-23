import type { AtomExtensionAPI } from "../../../../../api";
import { createWalletApplicationContract } from "../contract";
import { walletAppPackage } from "../manifest";
import { walletRuntimeContracts } from "../contracts/runtime";

export function registerWalletApp(api: AtomExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(walletAppPackage),
    api.registerApplicationContract(createWalletApplicationContract()),
    ...walletRuntimeContracts().map((contract) => api.registerContract(contract))
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
