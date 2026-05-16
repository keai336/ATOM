import type { LifeOSSettings } from "./types";

export const DEFAULT_SETTINGS: LifeOSSettings = {
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false,
  vaultIndexId: "",
  enableExternalAppPackages: true,
  externalAppPackagesPath: "lifeos-apps"
};
