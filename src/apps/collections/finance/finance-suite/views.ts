import type { ViewRegistry } from "../../../../view/view-registry";
import { registerFinanceSuiteView } from "./views/finance-suite";

export function registerFinanceSuiteAppViews(registry: ViewRegistry): void {
  registerFinanceSuiteView(registry);
}
