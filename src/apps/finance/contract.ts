import { PARSER_VERSION } from "../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../app-contract-helpers";
import { financeBillHeatmapLinkTemplate, financeBillHeatmapTagTemplate, financeViewTemplate } from "./templates";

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
    templates: [financeViewTemplate, financeBillHeatmapTagTemplate, financeBillHeatmapLinkTemplate],
    views: [
      appView("finance.analysis", "Finance analysis", "finance-analysis", "projection", ["finance.view"]),
      appView("finance.bill-heatmap", "Bill heatmap", "bill-heatmap", "query", ["finance.bill-heatmap-tag", "finance.bill-heatmap-link"])
    ],
    docs: appDocs("Finance Analysis", "Finance views aggregate wallet bill facts into day and category summaries.", "```lifeos-view\ntype: bill-heatmap\ntag: 零食\nmeasure: amount\n```", [
      appDocField("window", "date range", false, "Optional date window in finance-analysis params."),
      appDocField("tag", "string", false, "Bill heatmap tag filter, for example 零食."),
      appDocField("link", "string", false, "Bill heatmap linked page/object filter, for example 04 项目/FSWB.md."),
      appDocField("measure", "amount | count", false, "Bill heatmap value mode. Default is amount.")
    ], ["Parameterized finance views should cover common heatmap needs before falling back to lifeos-script."])
  };
}
