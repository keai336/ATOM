import { CONTRACT_VERSIONS } from "../../../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../../../app-contract-helpers";
import { LIVING_COST_SUMMARY_FIELDS } from "./domain/living-cost-projection-fields";
import { livingCostAtomTemplate, livingCostViewTemplate } from "./templates";

export function createLivingCostApplicationContract(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "living-cost",
    label: "Living Cost",
    namespace: "livingCost",
    version: CONTRACT_VERSIONS.livingCost,
    description: "Living-cost day allocation attached to bill atoms.",
    bindings: {
      atoms: [{ type: "bill", atomRef: "bill", required: true, description: "Bill atom containing LIFE directive." }],
      extensions: [{ namespace: "livingCost", ownerType: "atom", required: true, description: "Parsed LIFE days and retirement state." }]
    },
    resources: {
      projections: [appProjection("livingCostSummary", "global", "Global living-cost cost-per-day summary.", input, LIVING_COST_SUMMARY_FIELDS)],
      metrics: [{ key: "livingCost.days", unit: "count", description: "Total allocated living days." }]
    },
    templates: [livingCostAtomTemplate, livingCostViewTemplate],
    views: [appView("living-cost.main", "Living cost", "living-cost", "projection", ["living-cost.view"])],
    docs: appDocs("Living Cost", "LIFE directives distribute spending over usable days.", "BILL: 2026-05-15 -30 [[样例现金]] LIFE:1 #生活成本", [
      appDocField("days", "number", true, "Number of days this spend should cover.")
    ], ["Living-cost summaries are derived from wallet atoms with LIFE metadata."]),
    semanticDefinitions: {
      protocolTokens: [{
        token: "LIFE",
        aliases: ["LIFE"],
        kind: "directive",
        source: "runtime-contract",
        appliesToAtomTypes: ["bill"],
        description: "Living-cost service-period directive interpreted by the living-cost runtime contract.",
        migrationTarget: "Parser should preserve neutral LIFE protocol text while living-cost contract owns service-period semantics."
      }]
    }
  };
}
