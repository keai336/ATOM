export type AppActionCategory = "object" | "record" | "view" | "developer";
export type AppActionMode = "simple" | "advanced" | "developer";
export type AppActionTarget = "editor" | "new-note" | "clipboard";
export type AppActionFieldType = "text" | "number" | "date" | "select" | "multi-select" | "checkbox" | "link" | "tags";
export type AppActionEndpointKind = "atom" | "object" | "extension" | "resource" | "template" | "view" | "preset";

export interface AppActionFieldOption {
  label: string;
  value: string;
}

export interface AppActionField {
  key: string;
  label: string;
  type: AppActionFieldType;
  required?: boolean;
  defaultValue?: unknown;
  help?: string;
  options?: AppActionFieldOption[];
  visibleWhen?: Record<string, unknown>;
}

export interface AppActionRenderContext {
  currentPath?: string;
  currentDate: string;
}

export interface AppActionEndpoint {
  kind: AppActionEndpointKind;
  id: string;
  label?: string;
}

export interface AppActionTemplate {
  id: string;
  appId: string;
  category: AppActionCategory;
  mode: AppActionMode;
  label: string;
  description: string;
  target?: AppActionTarget;
  fields: AppActionField[];
  render(values: Record<string, unknown>, context: AppActionRenderContext): string;
  preview?: (values: Record<string, unknown>, context: AppActionRenderContext) => string;
  templateId?: string;
  impactPath?: string[];
  inputs?: AppActionEndpoint[];
  outputs?: AppActionEndpoint[];
}

export const TODAY = "{{today}}";

export function endpoint(kind: AppActionEndpointKind, id: string, label?: string): AppActionEndpoint {
  return { kind, id, label };
}

export function field(
  key: string,
  label: string,
  type: AppActionFieldType,
  required = false,
  defaultValue?: unknown,
  help?: string,
  visibleWhen?: Record<string, unknown>
): AppActionField {
  return { key, label, type, required, defaultValue, help, visibleWhen };
}

export function selectField(key: string, label: string, options: Array<[string, string]>, defaultValue?: string): AppActionField {
  return {
    key,
    label,
    type: "select",
    required: true,
    defaultValue,
    options: options.map(([optionLabel, value]) => ({ label: optionLabel, value }))
  };
}

export function objectAction(
  id: string,
  appId: string,
  label: string,
  description: string,
  supertag: string,
  extraFields: AppActionField[],
  renderBody: (values: Record<string, unknown>) => string,
  impactPath: string[],
  templateId: string,
  metadata: Pick<AppActionTemplate, "inputs" | "outputs"> = {}
): AppActionTemplate {
  return {
    id,
    appId,
    category: "object",
    mode: "simple",
    label,
    description,
    target: "new-note",
    templateId,
    impactPath,
    fields: [
      field("name", `${supertag}名称`, "text", true, `新${supertag}`, "用于页面标题和对象链接。"),
      ...extraFields
    ],
    render: (values) => renderBody(values),
    ...metadata
  };
}

export function viewAction(
  id: string,
  appId: string,
  label: string,
  description: string,
  viewType: string,
  templateId: string,
  impactPath: string[],
  metadata: Pick<AppActionTemplate, "inputs" | "outputs"> = {}
): AppActionTemplate {
  return {
    id,
    appId,
    category: "view",
    mode: "simple",
    label,
    description,
    target: "editor",
    templateId,
    impactPath,
    fields: [],
    render: () => `\`\`\`atom-view\ntype: ${viewType}\n\`\`\`\n`,
    ...metadata
  };
}

export function defaultAppActionValue(field: AppActionField, currentDate: string): unknown {
  if (field.defaultValue === TODAY) return currentDate;
  if (field.defaultValue !== undefined) return field.defaultValue;
  if (field.type === "checkbox") return false;
  if (field.type === "number") return "";
  return "";
}

export function isAppActionFieldVisible(field: AppActionField, values: Record<string, unknown>): boolean {
  if (!field.visibleWhen) return true;
  return Object.entries(field.visibleWhen).every(([key, value]) => values[key] === value);
}

export function textValue(value: unknown, fallback = ""): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

export function numberValue(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function dateValue(value: unknown, fallback: string): string {
  return textValue(value, fallback).slice(0, 10);
}

export function linkValue(value: unknown, fallback: string): string {
  const text = textValue(value, fallback).replace(/^\[\[|\]\]$/g, "");
  return text ? `[[${text}]]` : "";
}

export function tagText(value: unknown, fallback: string[] = []): string {
  const tags = String(value ?? "")
    .split(/[,，\s]+/)
    .map((tag) => tag.trim().replace(/^#/, ""))
    .filter(Boolean);
  for (const tag of fallback) {
    const normalized = tag.replace(/^#/, "").trim();
    if (normalized && !tags.includes(normalized)) tags.push(normalized);
  }
  return tags.map((tag) => `#${tag}`).join(" ");
}

export function defaultDaysForPreset(value: unknown): number {
  if (value === "yearly") return 365;
  return 30;
}

export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}
