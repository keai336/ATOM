import type { LifeOSSettings } from "./types";

export const DEFAULT_SETTINGS: LifeOSSettings = {
  diaryScope: ["01 日记"],
  eventScope: ["02 事件"],
  personScope: ["03 人物"],
  projectScope: ["04 项目"],
  walletScope: ["钱包合集.md", "账本.md"],
  taskScope: ["04 项目"],
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false,
  enableLegacyViews: true,
  vaultIndexId: ""
};

