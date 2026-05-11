export const PLUGIN_ID = "lifeos-indexeddb-runtime";
export const INDEX_SCHEMA_VERSION = 1;
export const PARSER_VERSION = "0.1.0";

export const CONTRACT_VERSIONS = {
  wallet: "1",
  livingCost: "1",
  source: "1",
  walletConfig: "1",
  projectConfig: "1",
  personConfig: "1",
  taskConfig: "1"
} as const;

export const PROJECTION_VERSIONS = {
  walletSummary: "1",
  personSummary: "1",
  projectSummary: "1",
  taskSummary: "1",
  financeDailySummary: "1",
  financeCategorySummary: "1",
  livingCostSummary: "1"
} as const;

export function contractFingerprint(): string {
  return Object.entries(CONTRACT_VERSIONS)
    .map(([namespace, version]) => `${namespace}@${version}`)
    .sort()
    .join("|");
}
