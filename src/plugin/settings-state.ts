import { DEFAULT_SETTINGS, LEGACY_EXTERNAL_APP_PACKAGES_PATHS } from "../settings/defaults";
import type { LifeOSSettings } from "../settings/types";

export function normalizeSettings(loaded: Partial<LifeOSSettings> | null | undefined): LifeOSSettings {
  return {
    maxIndexBatchSize: Math.max(1, Number(loaded?.maxIndexBatchSize) || DEFAULT_SETTINGS.maxIndexBatchSize),
    enableBackgroundIndex: typeof loaded?.enableBackgroundIndex === "boolean" ? loaded.enableBackgroundIndex : DEFAULT_SETTINGS.enableBackgroundIndex,
    debugMode: typeof loaded?.debugMode === "boolean" ? loaded.debugMode : DEFAULT_SETTINGS.debugMode,
    vaultIndexId: typeof loaded?.vaultIndexId === "string" ? loaded.vaultIndexId : DEFAULT_SETTINGS.vaultIndexId,
    enableExternalAppPackages: typeof loaded?.enableExternalAppPackages === "boolean" ? loaded.enableExternalAppPackages : DEFAULT_SETTINGS.enableExternalAppPackages,
    externalAppPackagesPath: normalizeExternalAppPackagesPath(loaded?.externalAppPackagesPath)
  };
}

export function makeVaultIndexId(vaultName: string): string {
  return btoa(unescape(encodeURIComponent(vaultName))).replace(/[^A-Za-z0-9_-]/g, "");
}

function normalizeExternalAppPackagesPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_SETTINGS.externalAppPackagesPath;
  const trimmed = value.trim();
  if (!trimmed || (LEGACY_EXTERNAL_APP_PACKAGES_PATHS as readonly string[]).includes(trimmed)) return DEFAULT_SETTINGS.externalAppPackagesPath;
  return trimmed;
}
