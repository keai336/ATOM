import {
  TODAY,
  dateValue,
  defaultDaysForPreset,
  endpoint,
  field,
  formatNumber,
  linkValue,
  numberValue,
  selectField,
  tagText,
  textValue,
  type AppActionTemplate
} from "../../../app-action-helpers";

export const livingCostActions: AppActionTemplate[] = [
  {
    id: "living-cost.record",
    appId: "living-cost",
    category: "record",
    mode: "simple",
    label: "记录订阅/生活成本",
    description: "插入带使用天数的账单，不需要手写 LIFE。",
    target: "editor",
    templateId: "living-cost:living-cost.atom",
    fields: [
      selectField("preset", "预设", [
        ["月订阅", "monthly"],
        ["年订阅", "yearly"],
        ["一次性物品", "custom"],
        ["提前退役", "retired"]
      ], "monthly"),
      field("date", "日期", "date", true, TODAY),
      field("description", "描述", "text", true, "订阅服务"),
      field("amount", "金额", "number", true, -30),
      field("wallet", "钱包", "link", true, "样例现金"),
      field("days", "预期覆盖天数", "number", true, 30),
      field("actualDays", "实际使用天数", "number", false, "", "提前退役时填写，例如 14。", { preset: "retired" }),
      field("tags", "标签", "tags", false, "生活成本,订阅")
    ],
    inputs: [
      endpoint("atom", "bill", "账单原子"),
      endpoint("object", "wallet", "钱包对象")
    ],
    outputs: [
      endpoint("atom", "bill", "账单事实"),
      endpoint("resource", "livingCostSummary", "生活成本汇总"),
      endpoint("template", "living-cost:living-cost.atom", "生活成本模板"),
      endpoint("view", "living-cost.main", "生活成本视图")
    ],
    impactPath: ["bill atom", "livingCost extension", "livingCostSummary", "living-cost view"],
    render: (values, context) => {
      const wallet = linkValue(values.wallet, "样例现金");
      const description = textValue(values.description, "订阅服务");
      const days = numberValue(values.days, defaultDaysForPreset(values.preset));
      const actual = textValue(values.actualDays, "");
      const life = actual ? `LIFE:${days}@${actual}` : `LIFE:${days}`;
      const tags = tagText(values.tags, ["生活成本"]);
      return [
        `- ${wallet} ${description} ${tags}`.trim(),
        `  - ${formatNumber(numberValue(values.amount, -30))}`,
        `  - BILL:${dateValue(values.date, context.currentDate)}; ${life}`
      ].join("\n");
    }
  },
  {
    id: "living-cost.view",
    appId: "living-cost",
    category: "view",
    mode: "simple",
    label: "插入生活成本视图",
    description: "插入生活成本分析视图。",
    target: "editor",
    templateId: "living-cost:living-cost.view",
    fields: [field("showAdvanced", "显示高级参数", "checkbox", false, false)],
    inputs: [
      endpoint("resource", "livingCostSummary", "生活成本汇总"),
      endpoint("atom", "bill", "账单原子")
    ],
    outputs: [
      endpoint("template", "living-cost:living-cost.view", "生活成本视图模板"),
      endpoint("view", "living-cost.main", "生活成本视图")
    ],
    impactPath: ["livingCostSummary", "living-cost view", "current note"],
    render: () => "```atom-view\ntype: living-cost\n```\n"
  }
];
