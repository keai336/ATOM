import type { PrismFieldCatalogOption } from "./prism-field-catalog";
import type { PrismBuilderCondition, PrismBuilderConditionOperator } from "./prism-condition-builder";

export function prismBuilderOperatorOptions(option: PrismFieldCatalogOption): Array<[PrismBuilderConditionOperator, string]> {
  switch (option.kind) {
    case "number":
      return [
        ["=", "等于"],
        ["!=", "不等于"],
        [">", "大于"],
        [">=", "大于等于"],
        ["<", "小于"],
        ["<=", "小于等于"],
        ["between", "介于区间"],
        ["isEmpty", "为空"],
        ["isNotEmpty", "不为空"]
      ];
    case "date":
      return [
        ["on", "日期为"],
        ["before", "早于"],
        ["after", "晚于"],
        ["between", "日期区间"],
        ["thisMonth", "本月"],
        ["lastDays", "最近 N 天"],
        ["isEmpty", "为空"],
        ["isNotEmpty", "不为空"]
      ];
    case "enum":
    case "boolean":
      return [
        ["=", "等于"],
        ["!=", "不等于"],
        ["in", "属于任一"],
        ["notIn", "不属于这些"],
        ["isEmpty", "为空"],
        ["isNotEmpty", "不为空"]
      ];
    case "path":
      return [
        ["=", "等于"],
        ["!=", "不等于"],
        ["contains", "包含路径"],
        ["startsWith", "路径开头是"],
        ["underFolder", "位于文件夹下"],
        ["isEmpty", "为空"],
        ["isNotEmpty", "不为空"]
      ];
    case "text":
    default:
      return [
        ["contains", "包含文本"],
        ["startsWith", "开头是"],
        ["=", "等于"],
        ["!=", "不等于"],
        ["isEmpty", "为空"],
        ["isNotEmpty", "不为空"]
      ];
  }
}

export function normalizePrismBuilderOperatorForField(
  operator: PrismBuilderConditionOperator,
  option: PrismFieldCatalogOption
): PrismBuilderConditionOperator {
  return prismBuilderOperatorOptions(option).some(([value]) => value === operator)
    ? operator
    : prismBuilderOperatorOptions(option)[0][0];
}

export function defaultPrismBuilderCondition(option: PrismFieldCatalogOption, now = new Date()): PrismBuilderCondition {
  const today = now.toISOString().slice(0, 10);
  if (option.kind === "date") return { kind: "field", field: option.field, operator: "on", value: today };
  if (option.kind === "number") return { kind: "field", field: option.field, operator: "=", value: "0" };
  if (option.kind === "enum" || option.kind === "boolean") {
    return { kind: "field", field: option.field, operator: "=", value: option.uniqueValues[0] ?? "" };
  }
  if (option.kind === "path") return { kind: "field", field: option.field, operator: "underFolder", value: "" };
  return { kind: "field", field: option.field, operator: "contains", value: "" };
}

export function prismBuilderValueMode(
  operator: PrismBuilderConditionOperator
): "none" | "single" | "range" | "multi" | "days" {
  if (operator === "isEmpty" || operator === "isNotEmpty" || operator === "thisMonth") return "none";
  if (operator === "between") return "range";
  if (operator === "in" || operator === "notIn") return "multi";
  if (operator === "lastDays") return "days";
  return "single";
}
