import { appField, appTemplate } from "../../app-contract-helpers";

export const financeBillHeatmapLinkTemplate = appTemplate(
  "finance.bill-heatmap-link",
  "Bill heatmap by link",
  "Insert a bill heatmap filtered by linked object or page.",
  "view",
  "```lifeos-view\ntype: bill-heatmap\nlink: {{link}}\nmeasure: {{measure}}\n```\n",
  [
    appField("link", "Link", "string", true, "04 项目/FSWB.md"),
    appField("measure", "Measure", "select", false, "amount")
  ]
);
