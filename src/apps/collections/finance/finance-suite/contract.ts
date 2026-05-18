import { PARSER_VERSION } from "../../../../constants";
import type { ContractRegistryInput, LifeOSApplicationContractDefinition } from "../../../../contracts/application-contracts";
import { appDocField, appDocs, appView } from "../../../app-contract-helpers";
import { financeSuiteViewTemplate } from "./templates";

export function createFinanceSuiteApplicationContract(_input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition {
  return {
    id: "finance-suite",
    label: "Finance Suite",
    namespace: "financeSuite",
    version: `financeSuite@${PARSER_VERSION}`,
    description: "Suite-level contract that organizes wallet, finance analysis, and living-cost apps without merging their app contracts.",
    bindings: {
      atoms: [{
        type: "bill",
        atomRef: "bill",
        required: true,
        description: "Shared bill facts. Protocol tags such as 记账、转账、贷款、还款 are behavior tags; business tags after protocol tags form category levels."
      }],
      objects: [{
        objectType: "wallet",
        objectRef: "wallet",
        supertags: ["钱包"],
        required: false,
        description: "Wallet object identities are referenced by the suite but still owned by the wallet app."
      }]
    },
    resources: {
      metrics: [{
        key: "financeSuiteIndex",
        unit: "string",
        description: "Suite entry index and documentation resource. Child app resources remain owned by their own apps."
      }]
    },
    templates: [financeSuiteViewTemplate],
    views: [
      appView("finance-suite.overview", "Finance suite overview", "finance-suite", "mixed", ["finance-suite.view"])
    ],
    docs: appDocs(
      "Finance Suite",
      "财务应用集是一个上层组织包：它把钱包、财务分析、账单热力图、生活成本放在同一个入口和文档范式下，但不把这些契约合并成一个大契约。",
      "```lifeos-view\ntype: finance-suite\n```",
      [
        appDocField("type", "finance-suite", true, "插入财务应用集入口视图。"),
        appDocField("tags", "string", false, "子应用如 bill-heatmap 使用的标签筛选参数；协议标签之后的第一个业务标签是一级分类。"),
        appDocField("link", "string", false, "子应用如 bill-heatmap 使用的链接筛选参数。")
      ],
      [
        "套件层只维护入口、说明、关系图和外部应用组织范式。",
        "钱包、财务分析、生活成本各自维护自己的契约、模板、资源和视图脚本。",
        "标签层级约定属于财务分析/账单契约：行为标签先解释，后续业务标签按层级聚合。"
      ]
    )
  };
}
