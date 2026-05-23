import type { AtomExtensionAPI } from "../../../../../api";
import { createFinanceApplicationContract } from "../contract";
import { financeAppPackage } from "../manifest";

export function registerFinanceApp(api: AtomExtensionAPI): () => void {
  const disposers = [
    api.registerAppPackage(financeAppPackage),
    api.registerApplicationContract(createFinanceApplicationContract())
  ];
  return () => disposers.reverse().forEach((dispose) => dispose());
}
