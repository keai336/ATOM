import type { PrismSpecV1 } from "./prism-spec";
import { serializePrismBlock } from "./prism-serializer";
import { validatePrismSpec } from "./prism-validator";

export const PRISM_PRESET_SCHEMA_V1 = "prism-preset@1" as const;
export const USER_PRISM_PRESET_SCHEMA_V1 = "user-prism-preset@1" as const;

export type PrismPresetOverrideV1 = "scope" | "filters" | "visual" | "title";

export interface PrismPresetV1 {
  schema: typeof PRISM_PRESET_SCHEMA_V1;
  id: string;
  appId: string;
  label: string;
  description: string;
  spec: PrismSpecV1;
  allowedOverrides?: PrismPresetOverrideV1[];
}

export interface UserPrismPresetV1 {
  schema: typeof USER_PRISM_PRESET_SCHEMA_V1;
  id: string;
  label: string;
  origin?: {
    kind: "blank" | "app-preset" | "view-block";
    appId?: string;
    presetId?: string;
  };
  spec: PrismSpecV1;
  createdAt: number;
  updatedAt: number;
}

const ALLOWED_OVERRIDES = new Set<PrismPresetOverrideV1>(["scope", "filters", "visual", "title"]);

export function renderPrismPresetBlock(preset: PrismPresetV1): string {
  const warnings = validatePrismPreset(preset, preset.appId);
  if (warnings.length) throw new Error(warnings.join(" "));
  return serializePrismBlock(preset.spec);
}

export function validatePrismPreset(value: unknown, expectedAppId?: string): string[] {
  if (!value || typeof value !== "object") return ["Prism preset must be an object."];
  const preset = value as Partial<PrismPresetV1>;
  const prefix = `preset ${String(preset.id ?? "").trim() || "<missing>"}`;
  const warnings: string[] = [];
  if (preset.schema !== PRISM_PRESET_SCHEMA_V1) warnings.push(`${prefix}: unsupported schema.`);
  if (!isNonEmptyString(preset.id)) warnings.push(`${prefix}: id is required.`);
  if (!isNonEmptyString(preset.appId)) warnings.push(`${prefix}: appId is required.`);
  if (expectedAppId && preset.appId !== expectedAppId) warnings.push(`${prefix}: appId must match owning app ${expectedAppId}.`);
  if (!isNonEmptyString(preset.label)) warnings.push(`${prefix}: label is required.`);
  if (!isNonEmptyString(preset.description)) warnings.push(`${prefix}: description is required.`);
  if (!hasPrismSpecShape(preset.spec)) {
    warnings.push(`${prefix}: spec must be a PrismSpecV1 object.`);
  } else {
    for (const diagnostic of validatePrismSpec(preset.spec)) {
      if (diagnostic.severity === "error") warnings.push(`${prefix}: ${diagnostic.message}`);
    }
  }
  if (preset.allowedOverrides !== undefined) {
    if (!Array.isArray(preset.allowedOverrides)) {
      warnings.push(`${prefix}: allowedOverrides must be an array.`);
    } else {
      for (const override of preset.allowedOverrides) {
        if (!ALLOWED_OVERRIDES.has(override)) warnings.push(`${prefix}: unsupported override ${String(override)}.`);
      }
    }
  }
  return warnings;
}

export function validateUserPrismPreset(value: unknown): string[] {
  if (!value || typeof value !== "object") return ["User Prism preset must be an object."];
  const preset = value as Partial<UserPrismPresetV1>;
  const prefix = `user preset ${String(preset.id ?? "").trim() || "<missing>"}`;
  const warnings: string[] = [];
  if (preset.schema !== USER_PRISM_PRESET_SCHEMA_V1) warnings.push(`${prefix}: unsupported schema.`);
  if (!isNonEmptyString(preset.id)) warnings.push(`${prefix}: id is required.`);
  if (!isNonEmptyString(preset.label)) warnings.push(`${prefix}: label is required.`);
  if (!hasPrismSpecShape(preset.spec)) {
    warnings.push(`${prefix}: spec must be a PrismSpecV1 object.`);
  } else {
    for (const diagnostic of validatePrismSpec(preset.spec)) {
      if (diagnostic.severity === "error") warnings.push(`${prefix}: ${diagnostic.message}`);
    }
  }
  if (!Number.isFinite(Number(preset.createdAt))) warnings.push(`${prefix}: createdAt is required.`);
  if (!Number.isFinite(Number(preset.updatedAt))) warnings.push(`${prefix}: updatedAt is required.`);
  return warnings;
}

function hasPrismSpecShape(value: unknown): value is PrismSpecV1 {
  if (!value || typeof value !== "object") return false;
  const spec = value as Partial<PrismSpecV1>;
  return !!spec.source && typeof spec.source === "object"
    && !!spec.transform && typeof spec.transform === "object"
    && !!spec.measure && typeof spec.measure === "object"
    && !!spec.visual && typeof spec.visual === "object";
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
