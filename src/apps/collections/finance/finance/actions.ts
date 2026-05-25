import { endpoint, viewAction, type AppActionTemplate } from "../../../app-action-helpers";
import { renderPrismPresetBlock } from "../../../../prism/prism-presets";
import { financePrismPresets } from "./presets";

export const financeActions: AppActionTemplate[] = [
  viewAction("finance.view", "finance", "插入财务大盘", "插入财务分析视图。", "finance-analysis", "finance-analysis:finance.view", ["bill atom", "finance projections", "finance-analysis"], {
    inputs: [
      endpoint("resource", "financeDailySummary", "财务日汇总"),
      endpoint("resource", "financeCategorySummary", "财务分类汇总"),
      endpoint("atom", "bill", "账单原子")
    ],
    outputs: [
      endpoint("template", "finance-analysis:finance.view", "财务分析模板"),
      endpoint("view", "finance.analysis", "财务大盘")
    ]
  }),
  {
    id: "finance.prism-expense-tags",
    appId: "finance",
    category: "view",
    mode: "simple",
    label: "插入支出标签排行",
    description: "插入由财务应用维护的支出标签 Prism 聚合视图。",
    target: "editor",
    fields: [],
    inputs: [endpoint("atom", "bill", "账单原子")],
    outputs: [endpoint("preset", "finance.prism-expense-tags", "支出标签 Prism 预设")],
    impactPath: ["bill atom", "expense and transfer policy", "tag facet", "finance Prism preset", "rank view"],
    render: () => renderPrismPresetBlock(financePrismPresets[0])
  }
];
