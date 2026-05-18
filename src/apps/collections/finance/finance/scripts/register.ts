import type { LifeOSExtensionAPI } from "../../../../../api";
import { createFinanceApplicationContract } from "../contract";
import { financeAppPackage } from "../manifest";

export function registerFinanceApp(api: LifeOSExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(financeAppPackage),
    api.registerApplicationContract(createFinanceApplicationContract())
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
