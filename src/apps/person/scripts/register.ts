import type { AtomExtensionAPI } from "../../../api";
import { createPersonApplicationContract } from "../contract";
import { personRuntimeContracts } from "../contracts/runtime";
import { personAppPackage } from "../manifest";

export function registerPersonApp(api: AtomExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(personAppPackage),
    api.registerApplicationContract(createPersonApplicationContract()),
    ...personRuntimeContracts().map((contract) => api.registerContract(contract))
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
