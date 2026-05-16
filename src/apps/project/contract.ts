import { CONTRACT_VERSIONS } from "../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../app-contract-helpers";
import { projectCollectionViewTemplate, projectObjectTemplate, projectProfileViewTemplate } from "./templates";

export function createProjectApplicationContract(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "project",
    label: "Project",
    namespace: "project",
    version: CONTRACT_VERSIONS.projectConfig,
    description: "Project profile, status, progress, and related activity.",
    bindings: {
      objects: [{ objectType: "project", objectRef: "project", supertags: ["项目"], required: true, description: "Project object page." }],
      extensions: [{ namespace: "projectConfig", ownerType: "object", required: true, description: "Project object frontmatter config." }]
    },
    resources: { projections: [appProjection("projectSummary", "object", "Project object summary projection.", input)] },
    templates: [projectObjectTemplate, projectProfileViewTemplate, projectCollectionViewTemplate],
    views: [
      appView("project.collection", "Project collection", "project-compass", "projection", ["project.collection-view"]),
      appView("project.profile", "Project profile", "project-profile", "mixed", ["project.profile-view"])
    ],
    docs: appDocs("Project", "Project pages are object identities; related atoms provide activity.", "---\ntags: [项目]\n---\n# Example Project", [
      appDocField("tags", "array", true, "Must include 项目."),
      appDocField("status", "string", false, "Operational status.")
    ], ["Project summaries are rebuildable from object frontmatter and linked atoms."])
  };
}
