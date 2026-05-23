import { appField, appTemplate } from "../../../../app-contract-helpers";

export const walletObjectTemplate = appTemplate(
  "wallet.object",
  "Wallet page",
  "Create a wallet object page with a profile view and compact repayment fields.",
  "object",
  `---
tags: [{{supertag}}]
信用: {{creditLimit}}
还款日: {{repaymentTerms}}
---

# {{name}}

\`\`\`atom-view
type: wallet-profile
\`\`\`

## 字段说明与使用场景

- \`tags\`: 系统标签。值为 \`[钱包]\`。这是钱包实体的核心标识，用于系统全局检索钱包对象并注册进账务中心，由底层核心引擎进行统一检索和级联依赖管理。
- \`信用\` / \`creditLimit\`: 授信额度。在“钱包画像”和“集合视图”中用来计算当前可用额度。
- \`还款日\` / \`repaymentTerms\`: 还款规则。推荐使用三段式数组 \`[账单起算日, 账单日, 还款日]\`（如 \`[15, 14, 15]\`）。用于驱动 \`#贷款\` 账单的自动还款计划。

## 交互说明

- 这是钱包配置页，不是交易记录页。
- 记账或记录资金流水请使用钱包账单插入模板（BILL 事实流）。
- 当前页的资产概览、历史交易明细和自动还款计划均由上面的 \`wallet-profile\` 视图实时驱动展示。
`,
  [
    appField("name", "Name", "string", true, "新钱包"),
    appField("supertag", "Supertag", "string", true, "钱包"),
    appField("creditLimit", "Credit Limit", "number", false, 12000),
    appField("repaymentTerms", "Repayment Terms", "string", false, "[15, 14, 15]")
  ],
  "new-note",
  { actionId: "wallet.create", mode: "simple", category: "object" }
);
