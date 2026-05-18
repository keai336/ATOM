import { appField, appTemplate } from "../../../../app-contract-helpers";

export const walletObjectContentTemplate = appTemplate(
  "wallet.object.content",
  "Wallet object content",
  "Insert the wallet object body and field notes into an existing wallet page.",
  "object",
  `# {{name}}

\`\`\`lifeos-view
type: wallet-profile
\`\`\`

## 字段说明

- \`类型\` / \`walletType\` / \`type\`: 钱包类型，用于分类和展示。
- \`信用\` / \`creditLimit\`: 授信额度，钱包画像和集合会使用。
- \`还款日\` / \`repaymentDay\` / \`repaymentTerms\`: 还款规则，推荐使用三段式数组 \`[15, 14, 15]\`。
- \`账单日\` / \`billingDay\`: 旧式兼容字段，只有在保留简写规则时才需要。
- \`初始余额\` / \`initialBalance\`: 建档时的起始余额。

## 说明

- 这是钱包对象页，不是账单页。
- 账单请使用钱包账单插入模板。
- 当前页的概览、交易和还款计划由 \`wallet-profile\` 视图提供。
`,
  [appField("name", "Name", "string", true, "新钱包")]
);
