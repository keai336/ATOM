import type { LifeOSExtensionAPI } from "../../../api";
import { createTaskApplicationContract } from "../contract";
import { taskRuntimeContracts } from "../contracts/runtime";
import { taskAppPackage } from "../manifest";

export function registerTaskApp(api: LifeOSExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(taskAppPackage),
    api.registerApplicationContract(createTaskApplicationContract()),
    ...taskRuntimeContracts().map((contract) => api.registerContract(contract))
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
