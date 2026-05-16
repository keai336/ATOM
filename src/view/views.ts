import type { ApplicationContractRegistry, ContractExplorerInventory } from "../contracts/application-contracts";
import type { DiagnosticsSnapshot } from "../types";
import type { ViewRegistry } from "./view-registry";
import { registerCalendarHeatmapView } from "./views/calendar-heatmap";
import { registerDiagnosticsViews } from "./views/diagnostics";
import { registerDiaryProfileView } from "./views/diary-profile";
import { registerEmotionChartView } from "./views/emotion-chart";
import { registerEventStreamView } from "./views/event-stream";
import { registerFinanceAnalysisView } from "./views/finance-analysis";
import { registerLivingCostView } from "./views/living-cost";
import { registerObjectProfileView } from "./views/object-profile";
import { registerPersonCompassView } from "./views/person-compass";
import { registerPersonProfileView } from "./views/person-profile";
import { registerProjectCompassView } from "./views/project-compass";
import { registerProjectProfileView } from "./views/project-profile";
import { registerTaskCompassView } from "./views/task-compass";
import { registerTaskProfileView } from "./views/task-profile";
import { registerWalletCollectionView } from "./views/wallet-collection";
import { registerWalletProfileView } from "./views/wallet-profile";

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
  registerWalletCollectionView(registry);
  registerWalletProfileView(registry);
  registerProjectCompassView(registry);
  registerPersonCompassView(registry);
  registerTaskCompassView(registry);
  registerTaskProfileView(registry);
  registerPersonProfileView(registry);
  registerProjectProfileView(registry);
  registerObjectProfileView(registry);
  registerLivingCostView(registry);
  registerFinanceAnalysisView(registry);
  registerDiaryProfileView(registry);
  registerEventStreamView(registry);
  registerCalendarHeatmapView(registry);
  registerEmotionChartView(registry);
}
