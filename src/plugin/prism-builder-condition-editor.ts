import {
  normalizePrismBuilderPath,
  splitPrismBuilderValues,
  type PrismBuilderConditionOperator,
  type PrismBuilderFieldCondition
} from "../prism/prism-condition-builder";
import {
  defaultPrismBuilderCondition,
  prismBuilderValueMode
} from "../prism/prism-condition-operators";
import {
  prismFilterInputType,
  prismFilterInputValue,
  prismFilterValueFromInput,
  type PrismFieldCatalogOption
} from "../prism/prism-field-catalog";

export function prismBuilderConditionForOperator(
  condition: PrismBuilderFieldCondition,
  operator: PrismBuilderConditionOperator,
  option: PrismFieldCatalogOption,
  now = new Date()
): PrismBuilderFieldCondition {
  const fallback = defaultPrismBuilderCondition({ ...option, field: condition.field }, now);
  const fallbackValue = fallback.kind === "field" ? fallback.value ?? "" : "";
  const base: PrismBuilderFieldCondition = { ...condition, operator };
  const mode = prismBuilderValueMode(operator);
  if (mode === "none") return { kind: "field", field: condition.field, operator };
  if (mode === "range") {
    const startValue = prismBuilderConditionValueOrFallback(condition.value, fallbackValue, option);
    return {
      ...base,
      value: startValue,
      valueEnd: prismBuilderConditionValueOrFallback(
        condition.valueEnd ?? condition.value,
        option.kind === "number" ? "0" : prismBuilderTodayInput(now),
        option
      )
    };
  }
  if (mode === "multi") {
    const values = condition.values?.length ? condition.values : splitPrismBuilderValues(condition.value);
    return { ...base, values: values.length ? values : option.uniqueValues.slice(0, 1), value: undefined, valueEnd: undefined };
  }
  if (mode === "days") {
    const days = condition.days ?? (Number(condition.value) || 30);
    return { ...base, days, value: String(days), valueEnd: undefined, values: undefined };
  }
  return {
    ...base,
    value: prismBuilderConditionValueOrFallback(condition.value, fallbackValue, option),
    valueEnd: undefined,
    values: undefined,
    days: undefined
  };
}

export function prismBuilderConditionValueOrFallback(
  value: string | undefined,
  fallback: string,
  option: PrismFieldCatalogOption
): string {
  const raw = value ?? "";
  if (option.kind === "date") return prismBuilderConditionInputValue(raw, option) ? raw : fallback;
  if (option.kind === "number") return raw.trim() && Number.isFinite(Number(raw)) ? raw : fallback;
  return value ?? fallback;
}

export function prismBuilderSingleConditionInputType(
  operator: PrismBuilderConditionOperator,
  option: PrismFieldCatalogOption
): "text" | "number" | "date" {
  if (operator === "underFolder") return "text";
  return prismFilterInputType(option);
}

export function prismBuilderConditionInputValue(value: string, option: PrismFieldCatalogOption): string {
  return option.kind === "date" ? prismFilterInputValue(value, option) : value;
}

export function prismBuilderConditionValueFromInput(value: string, option: PrismFieldCatalogOption): string {
  if (option.kind === "path") return normalizePrismBuilderPath(value);
  return option.kind === "date" ? prismFilterValueFromInput(value, option) : value.trim();
}

export function prismBuilderTodayInput(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
