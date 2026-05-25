import type { AppPackageManifest } from "../app-registry";
import { projectPrismPresets } from "./presets";

export const projectAppPackage: AppPackageManifest = {
  id: "project",
  title: "项目",
  version: "1",
  description: "项目对象消费链接到自身的事件和账单事实，产出项目画像和项目罗盘。",
  atomRefs: ["event", "bill"],
  objectRefs: ["project"],
  contracts: ["project"],
  consumes: [
    { atomRef: "event", relation: "linkedToSelf", description: "项目只消费链接到自己的事件事实。" },
    { atomRef: "bill", relation: "linkedToSelf", description: "项目只消费链接到自己的账单事实。" },
    { resourceRef: "projectSummary", relation: "resourceOfObject", description: "项目画像从项目对象投影读取任务状态等对象级摘要。" }
  ],
  resources: ["projectSummary", "projectTimeline"],
  views: ["project.profile", "project.collection"],
  templates: ["project.object", "project.profile-view", "project.collection-view"],
  prismPresets: projectPrismPresets,
  actions: ["project.create", "project.profile", "project.collection", "project.prism-current-activity-tags"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the project app package with core." },
    { id: "actions", path: "actions.ts", kind: "utility", description: "Declares project-owned user actions." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns project application contract metadata and template bindings." },
    { id: "runtime-contract", path: "contracts/runtime.ts", kind: "runtime-contract", description: "Parses project object config extensions." },
    { id: "view", path: "views.ts", kind: "view", description: "Registers project profile and compass views." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "linked atoms -> project object -> projectSummary -> project profile / compass / tag Prism preset"
};
