import { PARSER_VERSION } from "../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../app-contract-helpers";
import { financeViewTemplate } from "./templates";

export function createFinanceApplicationContract(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "finance-analysis",
    label: "Finance Analysis",
    namespace: "finance",
    version: `finance@${PARSER_VERSION}`,
    description: "Finance analysis resources derived from wallet transaction projections.",
    bindings: {
      extensions: [{ namespace: "wallet", ownerType: "atom", required: true, description: "Wallet transaction facts." }]
    },
    resources: {
      projections: [
        appProjection("financeDailySummary", "time-window", "Daily finance totals.", input),
        appProjection("financeCategorySummary", "global", "Category finance totals.", input)
      ]
    },
    templates: [financeViewTemplate],
    views: [appView("finance.analysis", "Finance analysis", "finance-analysis", "projection", ["finance.view"])],
    docs: appDocs("Finance Analysis", "Finance views aggregate wallet bill facts into day and category summaries.", "```lifeos-view\ntype: finance-analysis\n```", [
      appDocField("window", "date range", false, "Optional date window in view params.")
    ], ["Finance analysis never writes its own semantic source state."])
  };
}
