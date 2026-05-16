import type { ApplicationContractRegistry, ContractExplorerInventory } from "../contracts/application-contracts";
import type { DiagnosticsSnapshot } from "../types";
import { registerFinanceAppViews } from "../apps/finance";
import { registerFinanceSuiteAppViews } from "../apps/finance-suite";
import { registerLivingCostAppViews } from "../apps/living-cost";
import { registerPersonAppViews } from "../apps/person";
import { registerProjectAppViews } from "../apps/project";
import { registerTaskAppViews } from "../apps/task";
import { registerWalletAppViews } from "../apps/wallet";
import type { ViewRegistry } from "./view-registry";
import { registerCalendarHeatmapView } from "./views/calendar-heatmap";
import { registerDiagnosticsViews } from "./views/diagnostics";
import { registerDiaryProfileView } from "./views/diary-profile";
import { registerEmotionChartView } from "./views/emotion-chart";
import { registerEventStreamView } from "./views/event-stream";
import { registerObjectProfileView } from "./views/object-profile";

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
  registerDiaryProfileView(registry);
  registerEventStreamView(registry);
  registerCalendarHeatmapView(registry);
  registerEmotionChartView(registry);
}
