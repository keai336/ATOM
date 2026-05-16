import type { ViewRegistry } from "../../view/view-registry";
import { registerFinanceAnalysisView } from "./views/finance-analysis";

export function registerFinanceAppViews(registry: ViewRegistry): void {
  registerFinanceAnalysisView(registry);
}
