import type { AppPackageManifest } from "../app-registry";

export const financeAppPackage: AppPackageManifest = {
  id: "finance",
  title: "财务分析",
  version: "1",
  description: "财务应用引用共享账单原子和钱包扩展，聚合收支、净流量和分类趋势。",
  atomRefs: ["bill"],
  objectRefs: ["wallet"],
  contracts: ["finance-analysis", "wallet"],
  consumes: [
    {
      atomRef: "bill",
      extensionRef: "wallet",
      relation: "any",
      description: "财务分析消费账单事实和钱包扩展，不重新定义账单原子。"
    },
    {
      resourceRef: "walletSummary",
      relation: "resourceOfObject",
      description: "财务分析可以消费钱包资源作为上层口径。"
    }
  ],
  resources: ["financeDailySummary", "financeCategorySummary"],
  views: ["finance.analysis"],
  templates: ["finance.view"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the finance app package with core." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns finance application contract metadata and template bindings." },
    { id: "view", path: "views/finance-analysis.ts", kind: "view", description: "Renders finance analysis views." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "bill atom -> wallet extension -> finance summaries -> finance view"
};
