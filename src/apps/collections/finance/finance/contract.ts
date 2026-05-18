import { PARSER_VERSION } from "../../../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../../../app-contract-helpers";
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
    docs: appDocs("Finance Analysis", "Finance views aggregate wallet bill facts into day and category summaries.", "```lifeos-view\ntype: bill-heatmap\nkind: 账单\ntags: 零食,!转账\nmeasure: amount\n```", [
      appDocField("window", "date range", false, "Optional date window in finance-analysis params."),
      appDocField("kind", "账单 | 专注 | 全部", false, "Activity heatmap source class. Default is 账单 for backward compatibility."),
      appDocField("tags", "string", false, "Comma-separated tag filters. Prefix with ! or - to exclude, for example 零食,!转账."),
      appDocField("link", "string", false, "Linked page/object filter, for example 04 项目/FSWB.md."),
      appDocField("measure", "auto | amount | time | count", false, "Heatmap value mode. auto/default follows kind.")
    ], ["Parameterized finance views should cover common heatmap needs before falling back to lifeos-script.", "UICore calendar heatmap emits its active mode so app-owned source lists can follow 净值/专注 switches."])
  };
}
