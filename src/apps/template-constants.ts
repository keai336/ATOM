import type { ContractTemplateField } from "../contracts/application-contracts";

export type TemplateInsertMode = "contract" | "app";

export interface TemplateInsertSpec {
  id: string;
  label: string;
  description: string;
  kind: string;
  target: "editor" | "new-note" | "clipboard";
  fields?: ContractTemplateField[];
  preview?: string;
  appTitle?: string;
  contractLabel?: string;
}

export interface QuickActionItem {
  id: string;
  type: "app-action" | "custom";
  label: string;
  description: string;
  kindBadge: string;
}

export interface QuickActionAppGroup {
  appId: string;
  title: string;
  icon: string;
  items: QuickActionItem[];
}

export const CREATE_GROUPS: QuickActionAppGroup[] = [
  {
    appId: "finance",
    title: "💰 账务中心",
    icon: "💰",
    items: [
      {
        id: "wallet.create",
        type: "custom",
        label: "新建钱包",
        kindBadge: "新建页面",
        description: "在库中新建一个钱包配置实体（如信用卡、现金账户），设定初始余额与强还款日约定规则。"
      }
    ]
  },
  {
    appId: "person",
    title: "👤 人物与关系",
    icon: "👤",
    items: [
      {
        id: "person.create",
        type: "custom",
        label: "新建人物",
        kindBadge: "新建页面",
        description: "创建一位人物的配置实体页，设定其生日（支持农历/公历换算）、重要度以及级联活动关系。"
      }
    ]
  },
  {
    appId: "project",
    title: "📦 项目管理",
    icon: "📦",
    items: [
      {
        id: "project.create",
        type: "custom",
        label: "新建项目",
        kindBadge: "新建页面",
        description: "创建一个项目的配置实体页，设定项目状态、宏观目标愿景、项目预算以及跟踪其实时进度。"
      }
    ]
  },
  {
    appId: "contract",
    title: "🧭 契约系统",
    icon: "🧭",
    items: [
      {
        id: "contract-object",
        type: "custom",
        label: "创建契约对象页",
        kindBadge: "新建页面",
        description: "新建一个原子或契约的实体文件页，开始享受级联契约约约定强配置语义约束。"
      }
    ]
  }
];

export const INSERT_GROUPS: QuickActionAppGroup[] = [
  {
    appId: "finance",
    title: "💰 账务中心",
    icon: "💰",
    items: [
      {
        id: "wallet.bill",
        type: "app-action",
        label: "记一笔账",
        kindBadge: "插入事实",
        description: "在当前日记或文件的光标位置记录一条原子化的单笔交易事实流（BILL）。"
      },
      {
        id: "living-cost.record",
        type: "app-action",
        label: "记录订阅与生活成本",
        kindBadge: "插入事实",
        description: "插入带有使用周期与天数限制的生活成本订阅账目，免去手写复杂的 LIFE 约束。"
      },
      {
        id: "living-cost.view",
        type: "app-action",
        label: "插入生活成本视图",
        kindBadge: "插入视图",
        description: "在当前文件光标位置插入一个 living-cost 视图代码块，直观展示日常与订阅的收支走势。"
      }
    ]
  },
  {
    appId: "activity",
    title: "📅 日记与活动",
    icon: "📅",
    items: [
      {
        id: "activity.event",
        type: "app-action",
        label: "记录单次事件",
        kindBadge: "插入事实",
        description: "在当前文件插入单次事件的原子数据，支持专注时间以及心情指数的追踪。"
      },
      {
        id: "activity.diary-profile",
        type: "app-action",
        label: "插入日记画像视图",
        kindBadge: "插入视图",
        description: "在当前日记或文章中插入包含任务完成、收支流动与事件统计的动态看板视图。"
      }
    ]
  },
  {
    appId: "contract",
    title: "🧭 契约系统",
    icon: "🧭",
    items: [
      {
        id: "insert-contract-template",
        type: "custom",
        label: "插入契约模板",
        kindBadge: "插入模板",
        description: "在光标处插入原子或契约的底层规范元数据声明与 Markdown 结构占位符。"
      },
      {
        id: "insert-contract-view",
        type: "custom",
        label: "插入共享系统视图",
        kindBadge: "插入视图",
        description: "在光标处插入原子或契约的财务大盘、汇总趋势等共享式系统 atom-view 看板块。"
      }
    ]
  }
];

export function getGradientForTemplate(id: string): { from: string; to: string } {
  if (id.includes("wallet")) return { from: "hsl(215, 60%, 48%)", to: "hsl(260, 65%, 45%)" }; // 极客深蓝
  if (id.includes("living") || id.includes("finance")) return { from: "hsl(140, 55%, 38%)", to: "hsl(170, 60%, 35%)" }; // 祖母绿
  if (id.includes("diary") || id.includes("person")) return { from: "hsl(340, 65%, 48%)", to: "hsl(15, 75%, 50%)" }; // 火珊瑚渐变
  return { from: "hsl(280, 50%, 45%)", to: "hsl(320, 55%, 45%)" }; // 经典洋红
}

export function translateFieldKey(key: string): string {
  const dict: Record<string, string> = {
    initialBalance: "初始余额",
    name: "卡片名称",
    owner: "持有人",
    days: "持续天数",
    limit: "额度上限",
    tag: "归属标签",
    category: "交易类别",
    description: "描述信息",
    currency: "货币类型",
    expectedCost: "预期开销",
    target: "目标路径"
  };
  return dict[key] ?? key;
}

export function resolvedTemplate(contractId: string, template: { id: string; label: string; description: string; kind: string; target: "editor" | "new-note" | "clipboard"; fields?: ContractTemplateField[]; preview?: string }): TemplateInsertSpec {
  return {
    ...template,
    id: `${contractId}:${template.id}`,
    kind: template.kind
  };
}

export function defaultModalFieldValue(value: unknown): unknown {
  if (value === "{{today}}") {
    return currentDateString();
  }
  return value ?? "";
}

export function currentDateString(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
