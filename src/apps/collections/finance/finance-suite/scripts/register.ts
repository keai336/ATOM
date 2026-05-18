import type { LifeOSExtensionAPI } from "../../../../../api";
import { createFinanceSuiteApplicationContract } from "../contract";
import { financeSuiteAppPackage } from "../manifest";

export function registerFinanceSuiteApp(api: LifeOSExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(financeSuiteAppPackage),
    api.registerApplicationContract(createFinanceSuiteApplicationContract())
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
