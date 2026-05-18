import type { ViewRegistry } from "../../../../view/view-registry";
import { registerLivingCostView } from "./views/living-cost";

export function registerLivingCostAppViews(registry: ViewRegistry): void {
  registerLivingCostView(registry);
}
