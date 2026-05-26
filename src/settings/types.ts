import type { UserPrismPresetV1 } from "../prism/prism-presets";

export interface LifeOSSettings {
  maxIndexBatchSize: number;
  enableBackgroundIndex: boolean;
  debugMode: boolean;
  vaultIndexId: string;
  enableExternalAppPackages: boolean;
  externalAppPackagesPath: string;
  userPrismPresets?: UserPrismPresetV1[];
}
