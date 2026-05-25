import type { ApplicationContractRegistry, ContractExplorerInventory } from "../contracts/application-contracts";
import type { DiagnosticsSnapshot } from "../types";
import { registerFinanceAppViews, registerFinanceSuiteAppViews, registerLivingCostAppViews, registerWalletAppViews } from "../apps/collections/finance";
import { registerEventsAppViews } from "../apps/events";
import { registerPersonAppViews } from "../apps/person";
import { registerProjectAppViews } from "../apps/project";
import { registerTaskAppViews } from "../apps/task";
import type { ViewRegistry } from "./view-registry";
import { registerDiagnosticsViews } from "./views/diagnostics";
import { registerObjectProfileView } from "./views/object-profile";
import { registerPrismView } from "./views/prism";

export function registerDefaultViews(
  registry: ViewRegistry,
  diagnostics: () => Promise<DiagnosticsSnapshot>,
  actions: {
    rebuild?: () => Promise<void>;
    clear?: () => Promise<void>;
    contracts?: () => ApplicationContractRegistry;
    inventory?: () => ContractExplorerInventory;
  } = {}
): void {
  registerDiagnosticsViews(registry, diagnostics, actions);
  registerWalletAppViews(registry);
  registerProjectAppViews(registry);
  registerPersonAppViews(registry);
  registerTaskAppViews(registry);
  registerObjectProfileView(registry);
  registerLivingCostAppViews(registry);
  registerFinanceAppViews(registry);
  registerFinanceSuiteAppViews(registry);
  registerEventsAppViews(registry);
  registerPrismView(registry);
}
