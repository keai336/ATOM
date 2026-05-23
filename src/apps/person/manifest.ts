import type { AppPackageManifest } from "../app-registry";

export const personAppPackage: AppPackageManifest = {
  id: "person",
  title: "人物",
  version: "1",
  description: "人物对象消费链接到自身的事件和账单事实，产出人物画像和人物罗盘。",
  atomRefs: ["event", "bill"],
  objectRefs: ["person"],
  contracts: ["person"],
  consumes: [
    { atomRef: "event", relation: "linkedToSelf", description: "人物只消费链接到自己的事件事实。" },
    { atomRef: "bill", relation: "linkedToSelf", description: "人物只消费链接到自己的账单事实。" },
    { resourceRef: "personSummary", relation: "resourceOfObject", description: "人物画像从人物对象投影读取任务状态等对象级摘要。" }
  ],
  resources: ["personSummary", "personTimeline"],
  views: ["person.profile", "person.collection"],
  templates: ["person.object", "person.profile-view", "person.collection-view"],
  actions: ["person.create", "person.profile", "person.collection"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the person app package with core." },
    { id: "actions", path: "actions.ts", kind: "utility", description: "Declares person-owned user actions." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns person application contract metadata and template bindings." },
    { id: "runtime-contract", path: "contracts/runtime.ts", kind: "runtime-contract", description: "Parses person object config extensions." },
    { id: "view", path: "views.ts", kind: "view", description: "Registers person profile and compass views." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "linked atoms -> person object -> personSummary -> person profile / compass"
};
