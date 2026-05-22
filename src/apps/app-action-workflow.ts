import type { AppActionCategory, AppActionEndpoint, AppActionTarget, AppActionTemplate } from "./app-actions";

export interface AppActionWorkflowSummary {
  categoryLabel: string;
  targetLabel: string;
  templateLabel: string;
  inputLabels: string[];
  outputLabels: string[];
}

const CATEGORY_LABELS: Record<AppActionCategory, string> = {
  object: "新建页面",
  record: "写入事实",
  view: "插入视图",
  developer: "开发者"
};

const TARGET_LABELS: Record<AppActionTarget, string> = {
  editor: "当前光标",
  "new-note": "新页面",
  clipboard: "剪贴板"
};

export function appActionCategoryLabel(category: AppActionCategory): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function appActionTargetLabel(target: AppActionTarget | undefined): string {
  return TARGET_LABELS[target ?? "editor"] ?? "当前光标";
}

export function appActionEndpointLabel(endpoint: AppActionEndpoint, includeId = false): string {
  const label = endpoint.label ?? endpoint.id;
  return includeId ? `${label} (${endpoint.kind}:${endpoint.id})` : label;
}

export function summarizeAppActionWorkflow(action: AppActionTemplate, includeIds = false): AppActionWorkflowSummary {
  return {
    categoryLabel: appActionCategoryLabel(action.category),
    targetLabel: appActionTargetLabel(action.target),
    templateLabel: action.templateId ?? "运行时渲染",
    inputLabels: (action.inputs ?? []).map((endpoint) => appActionEndpointLabel(endpoint, includeIds)),
    outputLabels: (action.outputs ?? []).map((endpoint) => appActionEndpointLabel(endpoint, includeIds))
  };
}

export function actionMatchesInsertCategory(action: AppActionTemplate, category: "fact" | "view"): boolean {
  return category === "fact" ? action.category === "record" : action.category === "view";
}
