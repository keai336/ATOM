import type { AppPackageManifest } from "../app-registry";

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
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "bill atom -> livingCost extension -> livingCostSummary -> living-cost view"
};
