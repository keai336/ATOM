import type { AppActionTarget, AppActionTemplate } from "./app-actions";

export const APP_RECIPE_LABEL = "快捷指令";
export const APP_RECIPE_PLURAL_LABEL = "快捷指令";

export type AppRecipeKind = "create" | "fact" | "view";

export interface AppRecipeDescriptor {
  id: string;
  actionId: string;
  appId: string;
  kind: AppRecipeKind;
  target: AppActionTarget;
  label: string;
  description: string;
  templateId?: string;
  action: AppActionTemplate;
}

export interface AppRecipeQuery {
  appId?: string;
  kind?: AppRecipeKind;
  target?: AppActionTarget;
}

export function recipeSummaryLabel(): string {
  return `${APP_RECIPE_LABEL}摘要`;
}

export function recipeSelectionLabel(): string {
  return `${APP_RECIPE_LABEL}选择`;
}

export function appRecipeFromAction(action: AppActionTemplate): AppRecipeDescriptor | null {
  const kind = action.category === "object"
    ? "create"
    : action.category === "record"
      ? "fact"
      : action.category === "view"
        ? "view"
        : null;
  if (!kind) return null;
  const target = action.target ?? (kind === "create" ? "new-note" : "editor");
  return {
    id: action.id,
    actionId: action.id,
    appId: action.appId,
    kind,
    target,
    label: action.label,
    description: action.description,
    templateId: action.templateId,
    action
  };
}

export function appRecipes(actions: AppActionTemplate[], query: AppRecipeQuery = {}): AppRecipeDescriptor[] {
  return actions
    .map(appRecipeFromAction)
    .filter((recipe): recipe is AppRecipeDescriptor => !!recipe)
    .filter((recipe) => !query.appId || recipe.appId === query.appId)
    .filter((recipe) => !query.kind || recipe.kind === query.kind)
    .filter((recipe) => !query.target || recipe.target === query.target);
}

export function findAppRecipe(actions: AppActionTemplate[], actionId: string): AppRecipeDescriptor | null {
  return appRecipes(actions).find((recipe) => recipe.actionId === actionId) ?? null;
}
