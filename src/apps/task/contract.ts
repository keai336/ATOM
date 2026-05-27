import { CONTRACT_VERSIONS } from "../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../contracts/application-contracts";
import { appDocField, appDocs, appProjection, appView } from "../app-contract-helpers";
import { taskCollectionViewTemplate, taskObjectTemplate, taskProfileViewTemplate } from "./templates";

export function createTaskApplicationContract(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "task",
    label: "Task",
    namespace: "task",
    version: CONTRACT_VERSIONS.taskConfig,
    description: "Task profile, status, due date, and related activity.",
    bindings: {
      objects: [{ objectType: "task", objectRef: "task", supertags: ["任务"], required: true, description: "Task object page." }],
      extensions: [{ namespace: "taskConfig", ownerType: "object", required: true, description: "Task object frontmatter config." }]
    },
    resources: { projections: [appProjection("taskSummary", "object", "Task object summary projection.", input)] },
    templates: [taskObjectTemplate, taskProfileViewTemplate, taskCollectionViewTemplate],
    views: [
      appView("task.collection", "Task collection", "task-compass", "projection", ["task.collection-view"]),
      appView("task.profile", "Task profile", "task-profile", "mixed", ["task.profile-view"])
    ],
    docs: appDocs("Task", "Task pages are object identities; related atoms provide activity.", "---\ntags: [任务]\n---\n# Example Task", [
      appDocField("tags", "array", true, "Must include 任务."),
      appDocField("status", "string", false, "Operational status.")
    ], ["Task summaries are rebuildable from object frontmatter and linked atoms."]),
    semanticDefinitions: {
      objectDefinitions: [{
        objectType: "task",
        supertags: ["任务"],
        source: "parser-compat",
        description: "Task object identity recognized from frontmatter tags.",
        migrationTarget: "Parser should consume app-owned task object definitions instead of owning the default task supertag."
      }]
    }
  };
}
