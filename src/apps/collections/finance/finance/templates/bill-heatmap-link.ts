import { appField, appTemplate } from "../../../../app-contract-helpers";

export const financeBillHeatmapLinkTemplate = appTemplate(
  "finance.bill-heatmap-link",
  "Bill heatmap by link",
  "Insert a parameterized activity heatmap filtered by linked object or page.",
  "view",
  "```lifeos-view\ntype: bill-heatmap\nkind: {{kind}}\nlink: {{link}}\nmeasure: {{measure}}\n```\n",
  [
    appField("kind", "Kind", "select", false, "账单", ["账单", "专注", "全部"]),
    appField("link", "Link", "string", true, "04 项目/FSWB.md"),
    appField("measure", "Measure", "select", false, "amount", ["auto", "amount", "time", "count"])
  ]
);
