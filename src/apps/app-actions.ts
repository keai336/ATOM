export type AppActionCategory = "object" | "record" | "view" | "developer";
export type AppActionMode = "simple" | "advanced" | "developer";
export type AppActionTarget = "editor" | "new-note" | "clipboard";
export type AppActionFieldType = "text" | "number" | "date" | "select" | "multi-select" | "checkbox" | "link" | "tags";

export interface AppActionFieldOption {
  label: string;
  value: string;
}

export interface AppActionField {
  key: string;
  label: string;
  type: AppActionFieldType;
  required?: boolean;
  defaultValue?: unknown;
  help?: string;
  options?: AppActionFieldOption[];
  visibleWhen?: Record<string, unknown>;
}

export interface AppActionRenderContext {
  currentPath?: string;
  currentDate: string;
}

export interface AppActionTemplate {
  id: string;
  appId: string;
  category: AppActionCategory;
  mode: AppActionMode;
  label: string;
  description: string;
  target?: AppActionTarget;
  fields: AppActionField[];
  render(values: Record<string, unknown>, context: AppActionRenderContext): string;
  preview?: (values: Record<string, unknown>, context: AppActionRenderContext) => string;
  templateId?: string;
}

const TODAY = "{{today}}";

export function getDefaultAppActionTemplates(): AppActionTemplate[] {
  return [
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
        selectField("walletType", "类型", [
          ["现金", "cash"],
          ["借记卡", "debit"],
          ["信用卡", "credit"],
          ["贷款", "loan"]
        ], "cash"),
        field("initialBalance", "初始余额", "number", false, 0),
        field("creditLimit", "信用额度", "number", false, 0, "信用卡或贷款钱包可填写。"),
        field("billingDay", "账单日", "number", false, 14),
        field("repaymentDay", "还款日", "number", false, 15),
        field("includeProfile", "插入钱包画像", "checkbox", false, true)
      ],
      render: (values) => {
        const name = textValue(values.name, "新钱包");
        const type = textValue(values.walletType, "cash");
        const creditLimit = numberValue(values.creditLimit, 0);
        const billingDay = numberValue(values.billingDay, 14);
        const repaymentDay = numberValue(values.repaymentDay, 15);
        const initialBalance = numberValue(values.initialBalance, 0);
        const includeProfile = booleanValue(values.includeProfile, true);
        const lines = [
          "---",
          "tags: [钱包]",
          `type: ${type}`,
          `信用: ${creditLimit}`,
          `账单日: ${billingDay}`,
          `还款日: [15, ${billingDay}, ${repaymentDay}]`,
          `初始余额: ${initialBalance}`,
          "---",
          "",
          `# ${name}`,
          ""
        ];
        if (includeProfile) {
          lines.push("```atom-view", "type: wallet-profile", "```", "");
        }
        lines.push("## 说明", "", "- 这里记录这个钱包的用途、还款规则和别名。", "- 账单请使用“记一笔账”动作插入。", "");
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
      id: "activity.event",
      appId: "events",
      category: "record",
      mode: "simple",
      label: "记录事件",
      description: "记录事件、关联对象、专注时间和心情值。",
      target: "editor",
      fields: [
        field("date", "日期/时间", "date", true, TODAY),
        field("description", "描述", "text", true, "完成一项事务"),
        field("related", "关联对象", "link", false, ""),
        field("tags", "标签", "tags", false, ""),
        field("focusMinutes", "专注时间", "number", false, 0),
        field("mood", "心情值", "number", false, 0)
      ],
      render: (values, context) => {
        const focus = numberValue(values.focusMinutes, 0);
        const mood = numberValue(values.mood, 0);
        const valueLines: string[] = [];
        if (focus > 0 || mood > 0) {
          if (mood > 0) {
            valueLines.push(`  - ${focus}, ${mood}`);
          } else {
            valueLines.push(`  - ${focus}`);
          }
        }
        return [
          `- ${dateValue(values.date, context.currentDate)} ${textValue(values.description, "完成一项事务")} ${linkValue(values.related, "")} ${tagText(values.tags)}`.trim(),
          ...valueLines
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
      render: () => "```atom-view\ntype: living-cost\n```\n"
    },
    {
      id: "activity.diary-profile",
      appId: "events",
      category: "view",
      mode: "simple",
      label: "插入日记画像",
      description: "插入当前日记或指定日记的画像视图。",
      target: "editor",
      templateId: "activity:activity.diary-profile.view",
      fields: [
        selectField("scope", "范围", [
          ["当前日记", "current"],
          ["指定日记路径", "path"]
        ], "current"),
        field("path", "日记路径", "text", false, "", "为空时使用当前文件。", { scope: "path" })
      ],
      render: (values) => {
        const path = textValue(values.path, "");
        const lines = ["```atom-view", "type: diary-profile"];
        if (textValue(values.scope, "current") === "path" && path) lines.push(`path: ${path}`);
        lines.push("```", "");
        return lines.join("\n");
      }
    }
  ];
}

export function findAppActionTemplate(id: string): AppActionTemplate | null {
  return getDefaultAppActionTemplates().find((action) => action.id === id) ?? null;
}

export function appActionsForApp(appId: string): AppActionTemplate[] {
  const normalized = appId.trim().toLowerCase();
  return getDefaultAppActionTemplates().filter((action) => action.appId.toLowerCase() === normalized);
}

export function defaultAppActionValue(field: AppActionField, currentDate: string): unknown {
  if (field.defaultValue === TODAY) return currentDate;
  if (field.defaultValue !== undefined) return field.defaultValue;
  if (field.type === "checkbox") return false;
  if (field.type === "number") return "";
  return "";
}

export function isAppActionFieldVisible(field: AppActionField, values: Record<string, unknown>): boolean {
  if (!field.visibleWhen) return true;
  return Object.entries(field.visibleWhen).every(([key, value]) => values[key] === value);
}

function field(
  key: string,
  label: string,
  type: AppActionFieldType,
  required = false,
  defaultValue?: unknown,
  help?: string,
  visibleWhen?: Record<string, unknown>
): AppActionField {
  return { key, label, type, required, defaultValue, help, visibleWhen };
}

function selectField(key: string, label: string, options: Array<[string, string]>, defaultValue?: string): AppActionField {
  return {
    key,
    label,
    type: "select",
    required: true,
    defaultValue,
    options: options.map(([optionLabel, value]) => ({ label: optionLabel, value }))
  };
}

function textValue(value: unknown, fallback = ""): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function numberValue(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function dateValue(value: unknown, fallback: string): string {
  return textValue(value, fallback).slice(0, 10);
}

function linkValue(value: unknown, fallback: string): string {
  const text = textValue(value, fallback).replace(/^\[\[|\]\]$/g, "");
  return text ? `[[${text}]]` : "";
}

function tagText(value: unknown, fallback: string[] = []): string {
  const tags = String(value ?? "")
    .split(/[,，\s]+/)
    .map((tag) => tag.trim().replace(/^#/, ""))
    .filter(Boolean);
  for (const tag of fallback) {
    const normalized = tag.replace(/^#/, "").trim();
    if (normalized && !tags.includes(normalized)) tags.push(normalized);
  }
  return tags.map((tag) => `#${tag}`).join(" ");
}

function defaultDaysForPreset(value: unknown): number {
  if (value === "yearly") return 365;
  return 30;
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}
