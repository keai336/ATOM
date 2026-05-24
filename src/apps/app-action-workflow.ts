import type { AppActionCategory, AppActionEndpoint, AppActionMode, AppActionTarget, AppActionTemplate } from "./app-actions";
import { recipeSummaryLabel } from "./app-recipes";

export interface AppActionWorkflowSummary {
  categoryLabel: string;
  targetLabel: string;
  templateLabel: string;
  inputLabels: string[];
  outputLabels: string[];
}

export interface TemplateInsertFlowPlan {
  title: string;
  backLabel?: string;
  showDeveloperMeta: boolean;
  sections: TemplateInsertFlowSection[];
}

export interface TemplateInsertFlowSection {
  id: "selection" | "summary" | "fields" | "preview" | "cta";
  label: string;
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

export function isDirectCreateAction(action: AppActionTemplate | null | undefined): boolean {
  return action?.category === "object" && action.target === "new-note";
}

const DIRECT_CREATE_ACTION_IDS = new Set(["wallet.create", "person.create", "project.create", "task.create"]);

export function isDirectCreateActionId(actionId: string): boolean {
  return DIRECT_CREATE_ACTION_IDS.has(actionId);
}

export function describeTemplateInsertFlow(options: {
  isCreate: boolean;
  mode: "app" | "contract";
  actionMode: AppActionMode;
  selectedActionId: string;
  selectedInsertCategory: "fact" | "view" | "";
}): TemplateInsertFlowPlan {
  const hasSelection = Boolean(options.selectedActionId || options.selectedInsertCategory);
  const title = options.isCreate
    ? hasSelection
      ? "配置创建快捷指令"
      : "atom 创建快捷指令"
    : hasSelection
      ? options.selectedInsertCategory === "fact"
        ? "配置原子事实快捷指令"
        : options.selectedInsertCategory === "view"
          ? "配置共享视图快捷指令"
          : "配置快捷指令"
      : "atom 插入快捷指令";

  const backLabel = hasSelection
    ? options.isCreate
      ? "返回选择"
      : options.selectedInsertCategory
        ? "返回向导"
        : "返回"
    : undefined;

  const sections: TemplateInsertFlowSection[] = [
    { id: "selection", label: hasSelection ? "选择与切换" : "选择入口" },
    { id: "summary", label: recipeSummaryLabel() },
    { id: "fields", label: "参数填写" },
    { id: "preview", label: "预览确认" },
    { id: "cta", label: "执行" }
  ];

  if (options.mode === "contract" && !options.selectedActionId && !options.selectedInsertCategory) {
    sections[0] = { id: "selection", label: "选择模板类型" };
  }

  return {
    title,
    backLabel,
    showDeveloperMeta: options.actionMode === "developer",
    sections
  };
}
