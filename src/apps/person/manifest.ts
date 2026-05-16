import type { AppPackageManifest } from "../app-registry";

export const personAppPackage: AppPackageManifest = {
  id: "person",
  title: "人物",
  version: "1",
  description: "人物对象消费链接到自身的事件、账单和任务原子，产出人物画像和人物罗盘。",
  atomRefs: ["event", "bill", "task"],
  objectRefs: ["person"],
  contracts: ["person"],
  consumes: [
    { atomRef: "event", relation: "linkedToSelf", description: "人物只消费链接到自己的事件原子。" },
    { atomRef: "bill", relation: "linkedToSelf", description: "人物只消费链接到自己的账单事实。" },
    { atomRef: "task", relation: "linkedToSelf", description: "人物只消费链接到自己的任务事实。" }
  ],
  resources: ["personSummary", "personTimeline"],
  views: ["person.profile", "person.collection"],
  templates: ["person.object", "person.profile-view", "person.collection-view"],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "linked atoms -> person object -> personSummary -> person profile / compass"
};
