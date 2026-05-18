import { appTemplate } from "../../../../app-contract-helpers";

export const livingCostViewTemplate = appTemplate(
  "living-cost.view",
  "Living-cost view",
  "Insert the living-cost view block.",
  "view",
  "```lifeos-view\ntype: living-cost\n```\n",
  [],
  "editor",
  { actionId: "living-cost.view", mode: "simple", category: "view" }
);
