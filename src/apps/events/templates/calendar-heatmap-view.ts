import { appField, appTemplate } from "../../app-contract-helpers";

export const calendarHeatmapViewTemplate = appTemplate(
  "calendar-heatmap.calendar-heatmap.view",
  "Calendar heatmap view",
  "Insert an activity calendar heatmap. Use tags such as !转账 to exclude noise.",
  "view",
  "```lifeos-view\ntype: calendar-heatmap\nkind: {{kind}}\nmeasure: {{measure}}\ntags: {{tags}}\n```\n",
  [
    appField("kind", "Kind", "select", false, "全部", ["账单", "专注", "全部"]),
    appField("measure", "Measure", "select", false, "auto", ["auto", "amount", "time", "count"]),
    {
      ...appField("tags", "Tags", "string", false, "!转账"),
      description: "Space-separated tag filter. Prefix ! to exclude a tag, for example !转账."
    }
  ]
);
