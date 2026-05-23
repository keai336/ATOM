import type { AtomExtensionAPI } from "../../../../../api";
import { createFinanceSuiteApplicationContract } from "../contract";
import { financeSuiteAppPackage } from "../manifest";

export function registerFinanceSuiteApp(api: AtomExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(financeSuiteAppPackage),
    api.registerApplicationContract(createFinanceSuiteApplicationContract())
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
