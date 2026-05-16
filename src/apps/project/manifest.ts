import type { AppPackageManifest } from "../app-registry";

export const projectAppPackage: AppPackageManifest = {
  id: "project",
  title: "项目",
  version: "1",
  description: "项目对象消费链接到自身的事件、账单和任务原子，产出项目画像和项目罗盘。",
  atomRefs: ["event", "bill", "task"],
  objectRefs: ["project"],
  contracts: ["project"],
  consumes: [
    { atomRef: "event", relation: "linkedToSelf", description: "项目只消费链接到自己的事件原子。" },
    { atomRef: "bill", relation: "linkedToSelf", description: "项目只消费链接到自己的账单事实。" },
    { atomRef: "task", relation: "linkedToSelf", description: "项目只消费链接到自己的任务事实。" }
  ],
  resources: ["projectSummary", "projectTimeline"],
  views: ["project.profile", "project.collection"],
  templates: ["project.object", "project.profile-view", "project.collection-view"],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "linked atoms -> project object -> projectSummary -> project profile / compass"
};
