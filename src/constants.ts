export const PLUGIN_ID = "lifeos-indexeddb-runtime";
export const INDEX_SCHEMA_VERSION = 2;
export const PARSER_VERSION = "0.1.13";

export const CONTRACT_VERSIONS = {
  wallet: "2",
  livingCost: "2",
  source: "1",
  walletConfig: "3",
  projectConfig: "1",
  personConfig: "2",
  taskConfig: "1"
} as const;

export const PROJECTION_VERSIONS = {
  walletSummary: "8",
  personSummary: "7",
  projectSummary: "6",
  taskSummary: "6",
  financeDailySummary: "5",
  financeCategorySummary: "1",
  livingCostSummary: "6"
} as const;

export function contractFingerprint(): string {
  return Object.entries(CONTRACT_VERSIONS)
    .map(([namespace, version]) => `${namespace}@${version}`)
    .sort()
    .join("|");
}
