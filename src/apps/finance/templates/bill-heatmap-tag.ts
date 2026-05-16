import { appField, appTemplate } from "../../app-contract-helpers";

export const financeBillHeatmapTagTemplate = appTemplate(
  "finance.bill-heatmap-tag",
  "Bill heatmap by tag",
  "Insert a parameterized activity heatmap filtered by tags.",
  "view",
  "```lifeos-view\ntype: bill-heatmap\nkind: {{kind}}\ntags: {{tags}}\nmeasure: {{measure}}\n```\n",
  [
    appField("kind", "Kind", "select", false, "账单"),
    appField("tags", "Tags", "string", true, "零食"),
    appField("measure", "Measure", "select", false, "auto")
  ]
);
