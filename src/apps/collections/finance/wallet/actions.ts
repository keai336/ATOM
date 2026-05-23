import {
  TODAY,
  booleanValue,
  dateValue,
  endpoint,
  field,
  formatNumber,
  linkValue,
  numberValue,
  tagText,
  textValue,
  viewAction,
  type AppActionTemplate
} from "../../../app-action-helpers";

export const walletActions: AppActionTemplate[] = [
  {
    id: "wallet.create",
    appId: "wallet",
    category: "object",
    mode: "simple",
    label: "新建钱包",
    description: "创建钱包对象页，并按需插入钱包画像。",
    target: "new-note",
    templateId: "wallet:wallet.object",
    fields: [
      field("name", "钱包名称", "text", true, "新钱包", "用于页面标题和钱包链接。"),
      field("creditLimit", "信用额度", "number", false, 0, "用于计算可用额度。"),
      field("repaymentTerms", "还款日", "text", false, "[15, 14, 15]", "三段式规则：[账单起算日, 账单日, 还款日]。"),
      field("includeProfile", "插入钱包画像", "checkbox", false, true)
    ],
    inputs: [endpoint("object", "wallet", "钱包对象")],
    outputs: [
      endpoint("object", "wallet", "钱包对象页"),
      endpoint("template", "wallet:wallet.object", "钱包对象模板"),
      endpoint("view", "wallet.profile", "钱包画像"),
      endpoint("view", "wallet.collection", "钱包集合")
    ],
    impactPath: ["wallet object", "walletSummary", "wallet-profile", "wallet-collection"],
    render: (values) => {
      const name = textValue(values.name, "新钱包");
      const creditLimit = numberValue(values.creditLimit, 0);
      const repaymentTerms = textValue(values.repaymentTerms, "[15, 14, 15]");
      const includeProfile = booleanValue(values.includeProfile, true);
      const lines = [
        "---",
        "tags: [钱包]",
        `信用: ${creditLimit}`,
        `还款日: ${repaymentTerms}`,
        "---",
        "",
        `# ${name}`,
        ""
      ];
      if (includeProfile) {
        lines.push("```atom-view", "type: wallet-profile", "```", "");
      }
      lines.push("## 说明", "", "- 这里记录这个钱包的用途、授信额度和还款规则。", "- 账单请使用“记一笔账”动作插入。", "");
      return lines.join("\n");
    }
  },
  {
    id: "wallet.bill",
    appId: "wallet",
    category: "record",
    mode: "simple",
    label: "记一笔账",
    description: "插入一条钱包账单记录。",
    target: "editor",
    templateId: "wallet:wallet.bill.minimal",
    fields: [
      field("date", "日期", "date", true, TODAY),
      field("description", "描述", "text", true, "日常支出"),
      field("amount", "金额", "number", true, -10),
      field("wallet", "钱包", "link", true, "样例现金"),
      field("tags", "标签", "tags", false, "记账"),
      field("isTransfer", "转账", "checkbox", false, false)
    ],
    inputs: [
      endpoint("atom", "bill", "账单原子"),
      endpoint("object", "wallet", "钱包对象")
    ],
    outputs: [
      endpoint("atom", "bill", "账单事实"),
      endpoint("resource", "walletSummary", "钱包汇总"),
      endpoint("template", "wallet:wallet.bill.minimal", "账单模板"),
      endpoint("view", "wallet.collection", "钱包集合")
    ],
    impactPath: ["bill atom", "wallet extension", "walletSummary", "finance/living-cost views"],
    render: (values, context) => {
      const wallet = linkValue(values.wallet, "样例现金");
      const description = textValue(values.description, "日常支出");
      const amount = formatNumber(numberValue(values.amount, -10));
      const date = dateValue(values.date, context.currentDate);
      const tags = tagText(values.tags, ["记账", booleanValue(values.isTransfer, false) ? "转账" : ""].filter(Boolean));
      return [
        `- ${wallet} ${description} ${tags}`.trim(),
        `  - ${amount}`,
        `  - BILL:${date}`
      ].join("\n");
    }
  },
  viewAction("wallet.view", "wallet", "插入钱包总览", "插入钱包集合视图。", "wallet-collection", "wallet:wallet.view", ["walletSummary", "wallet-collection", "current note"], {
    inputs: [
      endpoint("resource", "walletSummary", "钱包汇总"),
      endpoint("object", "wallet", "钱包对象")
    ],
    outputs: [
      endpoint("template", "wallet:wallet.view", "钱包视图模板"),
      endpoint("view", "wallet.collection", "钱包集合")
    ]
  })
];
