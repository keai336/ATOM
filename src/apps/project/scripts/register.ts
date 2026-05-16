import type { LifeOSExtensionAPI } from "../../../api";
import { createProjectApplicationContract } from "../contract";
import { projectRuntimeContracts } from "../contracts/runtime";
import { projectAppPackage } from "../manifest";

export function registerProjectApp(api: LifeOSExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(projectAppPackage),
    api.registerApplicationContract(createProjectApplicationContract()),
    ...projectRuntimeContracts().map((contract) => api.registerContract(contract))
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
