import { appField, appTemplate } from "../../../../app-contract-helpers";

export const walletObjectTemplate = appTemplate(
  "wallet.object",
  "Wallet page",
  "Create a wallet object page with a profile view and field notes.",
  "object",
  `---
tags: [{{supertag}}]
type: {{type}}
信用: {{creditLimit}}
还款日: {{repaymentTerms}}
初始余额: {{initialBalance}}
---

# {{name}}

\`\`\`lifeos-view
type: wallet-profile
\`\`\`

## 字段说明与使用场景

- \`tags\`: 系统标签。值为 \`[钱包]\`。这是钱包实体的核心标识，用于系统全局检索钱包对象并注册进账务中心，由底层核心引擎进行统一检索和级联依赖管理。
- \`type\`: 钱包类型。可选值为 \`cash\`（现金）、\`card\`（信用卡）、\`deposit\`（储蓄账户）。在“财务大盘”中，钱包会依据此类型分类展示资产和负债。
- \`信用\` / \`creditLimit\`: 授信额度。在“钱包画像”和“集合视图”中用来计算当前可用额度及额度占用比例，仅在类型为 \`card\` 时生效。
- \`还款日\` / \`repaymentTerms\`: 还款规则。推荐使用三段式数组 \`[账单日, 最迟还款天数, 基准还款日]\`（如 \`[15, 14, 15]\`）。用于驱动自动还款计划生成器，并在当月还款日临近时触发重要提醒。
- \`初始余额\` / \`initialBalance\`: 账户的建档初始余额。钱包视图在结合历史交易明细（BILL 事实流）时，以此余额为起点计算当前实时资产结余。

## 交互说明

- 这是钱包配置页，不是交易记录页。
- 记账或记录资金流水请使用钱包账单插入模板（BILL 事实流）。
- 当前页的资产概览、历史交易明细和自动还款计划均由上面的 \`wallet-profile\` 视图实时驱动展示。
`,
  [
    appField("name", "Name", "string", true, "新钱包"),
    appField("supertag", "Supertag", "string", true, "钱包"),
    appField("type", "Type", "select", true, "cash", ["cash", "card", "deposit"]),
    appField("creditLimit", "Credit Limit", "number", false, 12000),
    appField("repaymentTerms", "Repayment Terms", "string", false, "[15, 14, 15]"),
    appField("initialBalance", "Initial Balance", "number", false, 0)
  ],
  "new-note",
  { actionId: "wallet.create", mode: "simple", category: "object" }
);
