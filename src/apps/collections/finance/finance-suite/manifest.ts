import type { AppPackageManifest } from "../../../app-registry";

export const financeSuiteAppPackage: AppPackageManifest = {
  id: "finance-suite",
  title: "财务应用集",
  version: "1",
  description: "财务应用集把钱包、财务分析、生活成本组织成钱域套件；它只维护入口、文档和组织关系，不合并各子应用契约。",
  atomRefs: ["bill"],
  objectRefs: ["wallet"],
  contracts: ["finance-suite"],
  consumes: [
    {
      atomRef: "bill",
      relation: "any",
      description: "套件引用共享账单原子；账单字段、标签层级和行为标签语义仍由账单/财务契约说明。"
    },
    {
      objectRef: "wallet",
      relation: "any",
      description: "套件引用钱包对象；钱包身份、贷款、还款和余额口径仍由钱包应用维护。"
    },
    {
      resourceRef: "walletSummary",
      relation: "resourceOfObject",
      description: "套件可导航到钱包摘要资源，但不重新计算钱包画像。"
    },
    {
      resourceRef: "financeCategorySummary",
      relation: "any",
      description: "套件可导航到财务分类资源；分类层级由财务分析契约解释。"
    },
    {
      resourceRef: "livingCostSummary",
      relation: "any",
      description: "套件可导航到生活成本汇总；分摊规则由生活成本应用解释。"
    }
  ],
  resources: ["financeSuiteIndex"],
  views: ["finance-suite.overview"],
  templates: ["finance-suite.view"],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the finance suite app package with core." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns suite-level metadata and template binding." },
    { id: "view", path: "views/finance-suite.ts", kind: "view", description: "Renders the finance suite overview and app entrypoints." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "bill atom + wallet object -> wallet/finance/living-cost apps -> finance-suite overview"
};
