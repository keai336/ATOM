export interface LifeOSSettings {
  diaryScope: string[];
  eventScope: string[];
  personScope: string[];
  projectScope: string[];
  walletScope: string[];
  taskScope: string[];
  maxIndexBatchSize: number;
  enableBackgroundIndex: boolean;
  debugMode: boolean;
  enableLegacyViews: boolean;
  vaultIndexId: string;
}

