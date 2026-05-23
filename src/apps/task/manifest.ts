import type { AppPackageManifest } from "../app-registry";

export const taskAppPackage: AppPackageManifest = {
  id: "task",
  title: "任务",
  version: "1",
  description: "任务对象消费链接到自身的事件和账单事实，产出任务画像、任务罗盘和任务状态资源。",
  atomRefs: ["event", "bill"],
  objectRefs: ["task"],
  contracts: ["task"],
  consumes: [
    { atomRef: "event", relation: "linkedToSelf", description: "任务只消费链接到自己的事件事实。" },
    { atomRef: "bill", relation: "linkedToSelf", description: "任务只消费链接到自己的账单事实。" },
    { resourceRef: "taskSummary", relation: "resourceOfObject", description: "任务状态来自任务对象配置和任务摘要投影，不定义 task atom。" }
  ],
  resources: ["taskSummary", "taskTimeline"],
  views: ["task.profile", "task.collection"],
  templates: ["task.object", "task.profile-view", "task.collection-view"],
  actions: ["task.create", "task.profile", "task.collection"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the task app package with core." },
    { id: "actions", path: "actions.ts", kind: "utility", description: "Declares task-owned user actions." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns task application contract metadata and template bindings." },
    { id: "runtime-contract", path: "contracts/runtime.ts", kind: "runtime-contract", description: "Parses task object config extensions." },
    { id: "view", path: "views.ts", kind: "view", description: "Registers task profile and compass views." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "linked atoms -> task object -> taskSummary -> task profile / compass"
};
