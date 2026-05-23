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
