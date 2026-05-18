import type { ContractTemplateContext, ContractTemplateSpec } from "../../../contracts/application-contracts";

export const diaryProfileViewTemplate: ContractTemplateSpec = {
  id: "activity.diary-profile.view",
  label: "Diary profile view",
  description: "Insert a diary profile view. Leave path empty to profile the current diary file, or set a diary path for cross-page review.",
  kind: "view",
  target: "editor",
  fields: [{
    name: "path",
    label: "Diary path",
    type: "string",
    required: false,
    default: "",
    description: "Optional. Example: 01 日记/2026-05-18 周一.md. Empty means current file."
  }],
  preview: "```lifeos-view\ntype: diary-profile\n```\n",
  action: { actionId: "activity.diary-profile", mode: "simple", category: "view" },
  render: (params: Record<string, unknown>, _context: ContractTemplateContext): string => {
    const path = String(params.path ?? "").trim();
    const lines = ["```lifeos-view", "type: diary-profile"];
    if (path) lines.push(`path: ${path}`);
    lines.push("```", "");
    return lines.join("\n");
  }
};
