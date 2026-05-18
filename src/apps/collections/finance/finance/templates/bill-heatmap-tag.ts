import { appField, appTemplate } from "../../../../app-contract-helpers";

export const financeBillHeatmapTagTemplate = appTemplate(
  "finance.bill-heatmap-tag",
  "Bill heatmap by tag",
  "Insert a parameterized activity heatmap filtered by tags. Prefix a tag with ! to exclude it after protocol tags, for example 零食,!转账.",
  "view",
  "```lifeos-view\ntype: bill-heatmap\nkind: {{kind}}\ntags: {{tags}}\nmeasure: {{measure}}\n```\n",
  [
    appField("kind", "Kind", "select", false, "账单", ["账单", "专注", "全部"]),
    {
      name: "tags",
      label: "Tags",
      type: "string",
      required: true,
      default: "零食,!转账",
      description: "Comma-separated include/exclude tags. Prefix excluded tags with !, for example 零食,!转账."
    },
    appField("measure", "Measure", "select", false, "amount", ["auto", "amount", "time", "count"])
  ]
);
