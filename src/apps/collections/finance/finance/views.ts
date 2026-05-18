import type { ViewRegistry } from "../../../../view/view-registry";
import { registerBillHeatmapView } from "./views/bill-heatmap";
import { registerFinanceAnalysisView } from "./views/finance-analysis";

export function registerFinanceAppViews(registry: ViewRegistry): void {
  registerFinanceAnalysisView(registry);
  registerBillHeatmapView(registry);
}
