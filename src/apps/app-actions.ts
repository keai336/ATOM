import type { AppActionTemplate } from "./app-action-helpers";
import { builtInAppActions } from "./builtin-app-actions";

export * from "./app-action-helpers";

export function getDefaultAppActionTemplates(): AppActionTemplate[] {
  return builtInAppActions();
}

export function findAppActionTemplate(id: string): AppActionTemplate | null {
  const normalized = id.trim().toLowerCase();
  return getDefaultAppActionTemplates().find((action) => action.id.toLowerCase() === normalized) ?? null;
}

export function appActionsForApp(appId: string): AppActionTemplate[] {
  const normalized = appId.trim().toLowerCase();
  return getDefaultAppActionTemplates().filter((action) => action.appId.toLowerCase() === normalized);
}
