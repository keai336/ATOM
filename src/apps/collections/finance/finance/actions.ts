import { endpoint, viewAction, type AppActionTemplate } from "../../../app-action-helpers";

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
  })
];
