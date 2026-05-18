import { appField, appTemplate } from "../../app-contract-helpers";

export const emotionChartViewTemplate = appTemplate(
  "emotion-chart.emotion-chart.view",
  "Emotion chart view",
  "Insert an emotion trend chart over event atoms.",
  "view",
  "```lifeos-view\ntype: emotion-chart\ndays: {{days}}\n```\n",
  [
    {
      ...appField("days", "Days", "number", false, 30),
      description: "Number of recent days to include in the chart."
    }
  ]
);
