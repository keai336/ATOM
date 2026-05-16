import { appField, appTemplate } from "../../app-contract-helpers";

export const financeBillHeatmapTagTemplate = appTemplate(
  "finance.bill-heatmap-tag",
  "Bill heatmap by tag",
  "Insert a bill heatmap filtered by one tag.",
  "view",
  "```lifeos-view\ntype: bill-heatmap\ntag: {{tag}}\nmeasure: {{measure}}\n```\n",
  [
    appField("tag", "Tag", "string", true, "零食"),
    appField("measure", "Measure", "select", false, "amount")
  ]
);
