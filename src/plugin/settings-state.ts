import { DEFAULT_SETTINGS } from "../settings/defaults";
import type { LifeOSSettings } from "../settings/types";
import type { UserPrismPresetV1 } from "../prism/prism-presets";
import { validateUserPrismPreset } from "../prism/prism-presets";

export function normalizeSettings(loaded: Partial<LifeOSSettings> | null | undefined): LifeOSSettings {
  return {
    maxIndexBatchSize: Math.max(1, Number(loaded?.maxIndexBatchSize) || DEFAULT_SETTINGS.maxIndexBatchSize),
    enableBackgroundIndex: typeof loaded?.enableBackgroundIndex === "boolean" ? loaded.enableBackgroundIndex : DEFAULT_SETTINGS.enableBackgroundIndex,
    debugMode: typeof loaded?.debugMode === "boolean" ? loaded.debugMode : DEFAULT_SETTINGS.debugMode,
    vaultIndexId: typeof loaded?.vaultIndexId === "string" ? loaded.vaultIndexId : DEFAULT_SETTINGS.vaultIndexId,
    enableExternalAppPackages: typeof loaded?.enableExternalAppPackages === "boolean" ? loaded.enableExternalAppPackages : DEFAULT_SETTINGS.enableExternalAppPackages,
    externalAppPackagesPath: normalizeExternalAppPackagesPath(loaded?.externalAppPackagesPath),
    userPrismPresets: normalizeUserPrismPresets(loaded?.userPrismPresets)
  };
}

export function makeVaultIndexId(vaultName: string): string {
  return btoa(unescape(encodeURIComponent(vaultName))).replace(/[^A-Za-z0-9_-]/g, "");
}

function normalizeExternalAppPackagesPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_SETTINGS.externalAppPackagesPath;
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_SETTINGS.externalAppPackagesPath;
  return trimmed;
}

function normalizeUserPrismPresets(value: unknown): UserPrismPresetV1[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const presets: UserPrismPresetV1[] = [];
  for (const candidate of value) {
    if (validateUserPrismPreset(candidate).length) continue;
    const preset = candidate as UserPrismPresetV1;
    const id = preset.id.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    presets.push({
      ...preset,
      id,
      label: preset.label.trim(),
      createdAt: Number(preset.createdAt),
      updatedAt: Number(preset.updatedAt)
    });
  }
  return presets.sort((left, right) => right.updatedAt - left.updatedAt || left.label.localeCompare(right.label, "zh-CN"));
}
