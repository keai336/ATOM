import { appTemplate } from "../../app-contract-helpers";

export const eventStreamViewTemplate = appTemplate(
  "activity.event-stream.view",
  "Event stream view",
  "Insert the global event stream view for recent event atoms.",
  "view",
  "```atom-view\ntype: event-stream\n```\n"
);
