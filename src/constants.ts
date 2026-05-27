export const PLUGIN_ID = "atom";
export const INDEX_SCHEMA_VERSION = 4;
export const PARSER_VERSION = "1.0.2";

export const CONTRACT_VERSIONS = {
  wallet: "2",
  livingCost: "2",
  source: "1",
  walletConfig: "3",
  projectConfig: "2",
  personConfig: "2",
  taskConfig: "1"
} as const;

export const PROJECTION_VERSIONS = {
  walletSummary: "10",
  personSummary: "8",
  projectSummary: "12",
  taskSummary: "7",
  financeDailySummary: "7",
  financeCategorySummary: "3",
  livingCostSummary: "7"
} as const;

export function contractFingerprint(): string {
  return Object.entries(CONTRACT_VERSIONS)
    .map(([namespace, version]) => `${namespace}@${version}`)
    .sort()
    .join("|");
}
