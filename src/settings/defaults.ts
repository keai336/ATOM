import type { LifeOSSettings } from "./types";

export const PLUGIN_DIR_TOKEN = "<plugin-dir>";
export const DEFAULT_EXTERNAL_APP_PACKAGES_PATH = `${PLUGIN_DIR_TOKEN}/apps`;
export const LEGACY_EXTERNAL_APP_PACKAGES_PATHS = ["lifeos-apps", "atom-apps"] as const;

export const DEFAULT_SETTINGS: LifeOSSettings = {
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false,
  vaultIndexId: "",
  enableExternalAppPackages: true,
  externalAppPackagesPath: DEFAULT_EXTERNAL_APP_PACKAGES_PATH
};
