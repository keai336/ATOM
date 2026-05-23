import type { AppPackageManifest } from "../../../app-registry";

export const livingCostAppPackage: AppPackageManifest = {
  id: "living-cost",
  title: "生活成本",
  version: "1",
  description: "生活成本应用引用共享账单原子和 livingCost 扩展，产出摊销和日成本视图。",
  atomRefs: ["bill"],
  objectRefs: [],
  contracts: ["living-cost"],
  consumes: [
    {
      atomRef: "bill",
      extensionRef: "livingCost",
      relation: "extensionOfAtom",
      description: "生活成本消费账单原子的 livingCost 扩展，不重复定义账单原子。"
    }
  ],
  resources: ["livingCostSummary"],
  views: ["living-cost.main"],
  templates: ["living-cost.atom", "living-cost.view"],
  actions: ["living-cost.record", "living-cost.view"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the living-cost app package with core." },
    { id: "actions", path: "actions.ts", kind: "utility", description: "Declares living-cost-owned user actions." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns living-cost application contract metadata and template bindings." },
    { id: "runtime-contract", path: "contracts/runtime.ts", kind: "runtime-contract", description: "Parses LIFE metadata from bill atoms." },
    { id: "view", path: "views/living-cost.ts", kind: "view", description: "Renders the living-cost application view." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "bill atom -> livingCost extension -> livingCostSummary -> living-cost view"
};
