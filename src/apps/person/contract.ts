import { CONTRACT_VERSIONS } from "../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../app-contract-helpers";
import { personCollectionViewTemplate, personObjectTemplate, personProfileViewTemplate } from "./templates";

export function createPersonApplicationContract(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "person",
    label: "Person",
    namespace: "person",
    version: CONTRACT_VERSIONS.personConfig,
    description: "Person profile and relationship activity.",
    bindings: {
      objects: [{ objectType: "person", objectRef: "person", supertags: ["人物"], required: true, description: "Person object page." }],
      extensions: [{ namespace: "personConfig", ownerType: "object", required: true, description: "Person object frontmatter config." }]
    },
    resources: { projections: [appProjection("personSummary", "object", "Person object summary projection.", input)] },
    templates: [personObjectTemplate, personProfileViewTemplate, personCollectionViewTemplate],
    views: [
      appView("person.collection", "Person collection", "person-compass", "projection", ["person.collection-view"]),
      appView("person.profile", "Person profile", "person-profile", "mixed", ["person.profile-view"])
    ],
    docs: appDocs("Person", "Person pages are object identities; related atoms provide activity.", "---\ntags: [人物]\n---\n# Example Person", [
      appDocField("tags", "array", true, "Must include 人物."),
      appDocField("status", "string", false, "Operational status.")
    ], ["Person summaries are rebuildable from object frontmatter and linked atoms."]),
    semanticDefinitions: {
      objectDefinitions: [{
        objectType: "person",
        supertags: ["人物", "人"],
        source: "parser-compat",
        description: "Person object identity recognized from frontmatter tags.",
        migrationTarget: "Parser should consume app-owned person object definitions instead of owning the default person supertags."
      }]
    }
  };
}
