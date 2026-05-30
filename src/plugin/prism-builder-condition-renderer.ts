import {
  splitPrismBuilderValues,
  type PrismBuilderCondition,
  type PrismBuilderConditionOperator,
  type PrismBuilderFieldCondition
} from "../prism/prism-condition-builder";
import { prismBuilderValueMode } from "../prism/prism-condition-operators";
import type { PrismFieldCatalogOption } from "../prism/prism-field-catalog";
import {
  prismBuilderConditionInputValue,
  prismBuilderConditionValueFromInput,
  prismBuilderSingleConditionInputType
} from "./prism-builder-condition-editor";

export interface PrismBuilderConditionRowState {
  condition: PrismBuilderCondition;
  index: number;
  fieldOption?: PrismFieldCatalogOption;
  fieldOptions?: Array<[string, string]>;
  operatorOptions?: Array<[string, string]>;
  fieldMetadataLabel?: string;
}

export interface PrismBuilderConditionRowHandlers {
  onFieldChange(value: string): void;
  onOperatorChange(value: PrismBuilderConditionOperator): void;
  onRangeInput(value: string, valueEnd: string): void;
  onDaysInput(value: string): void;
  onSingleInput(value: string): void;
  onMultiValuesChange(values: string[]): void;
  onRemove(): void;
}

export function prismBuilderConditionStaticText(operator: PrismBuilderConditionOperator): string {
  return operator === "thisMonth" ? "保存时写入固定月份范围" : "无需输入";
}

export function prismBuilderConditionMultiValues(condition: PrismBuilderFieldCondition): string[] {
  return condition.values?.length ? condition.values : splitPrismBuilderValues(condition.value);
}

export function prismBuilderConditionDatalistValues(
  fieldOption: PrismFieldCatalogOption,
  selectedValues: string[]
): string[] {
  return fieldOption.uniqueValues.filter((value) => !selectedValues.includes(value));
}

export function renderPrismBuilderConditionRow(
  container: HTMLElement,
  state: PrismBuilderConditionRowState,
  handlers: PrismBuilderConditionRowHandlers
): void {
  const { condition } = state;
  const row = container.createDiv({ cls: `atom-prism-builder-filter-row${condition.kind === "advanced" ? " is-advanced" : ""}` });
  if (condition.kind === "advanced") {
    row.createDiv({ cls: "atom-prism-builder-condition-static", text: condition.label || "高级条件" });
    row.createEl("code", { cls: "atom-prism-builder-condition-json", text: JSON.stringify(condition.condition) });
    renderPrismBuilderConditionRemove(row, handlers.onRemove);
    return;
  }
  if (!state.fieldOption) return;
  renderPrismBuilderInlineSelect(row, condition.field, state.fieldOptions ?? [], handlers.onFieldChange);
  renderPrismBuilderInlineSelect(row, condition.operator, state.operatorOptions ?? [], (value) => {
    handlers.onOperatorChange(value as PrismBuilderConditionOperator);
  });
  renderPrismBuilderConditionValueControl(row, condition, state.index, state.fieldOption, handlers);
  renderPrismBuilderConditionRemove(row, handlers.onRemove);
  if (state.fieldMetadataLabel) row.createDiv({ cls: "atom-prism-builder-field-meta", text: state.fieldMetadataLabel });
}

function renderPrismBuilderConditionValueControl(
  row: HTMLElement,
  condition: PrismBuilderFieldCondition,
  index: number,
  fieldOption: PrismFieldCatalogOption,
  handlers: PrismBuilderConditionRowHandlers
): void {
  const mode = prismBuilderValueMode(condition.operator);
  if (mode === "none") {
    row.createDiv({
      cls: "atom-prism-builder-condition-static",
      text: prismBuilderConditionStaticText(condition.operator)
    });
    return;
  }
  if (mode === "range") {
    renderPrismBuilderConditionRangeInput(row, condition, fieldOption, handlers);
    return;
  }
  if (mode === "multi") {
    renderPrismBuilderConditionMultiValueInput(row, condition, index, fieldOption, handlers);
    return;
  }
  if (mode === "days") {
    const input = row.createEl("input", {
      cls: "atom-prism-builder-filter-value",
      attr: { type: "number", min: "1", value: String(condition.days ?? condition.value ?? 30) }
    });
    input.addEventListener("input", () => handlers.onDaysInput(input.value));
    return;
  }
  const input = row.createEl("input", {
    cls: "atom-prism-builder-filter-value",
    attr: {
      type: prismBuilderSingleConditionInputType(condition.operator, fieldOption),
      value: prismBuilderConditionInputValue(condition.value ?? "", fieldOption),
      list: fieldOption.uniqueValues.length ? `atom-prism-field-${index}` : ""
    }
  });
  if (fieldOption.uniqueValues.length) {
    const list = row.createEl("datalist", { attr: { id: `atom-prism-field-${index}` } });
    for (const value of fieldOption.uniqueValues) list.createEl("option", { attr: { value } });
  }
  input.addEventListener("input", () => {
    handlers.onSingleInput(prismBuilderConditionValueFromInput(input.value, fieldOption));
  });
}

function renderPrismBuilderConditionRangeInput(
  row: HTMLElement,
  condition: PrismBuilderFieldCondition,
  fieldOption: PrismFieldCatalogOption,
  handlers: PrismBuilderConditionRowHandlers
): void {
  const range = row.createDiv({ cls: "atom-prism-builder-condition-range" });
  const inputType = fieldOption.kind === "date" ? "date" : "number";
  const start = range.createEl("input", {
    cls: "atom-prism-builder-filter-value",
    attr: { type: inputType, value: prismBuilderConditionInputValue(condition.value ?? "", fieldOption) }
  });
  const end = range.createEl("input", {
    cls: "atom-prism-builder-filter-value",
    attr: { type: inputType, value: prismBuilderConditionInputValue(condition.valueEnd ?? "", fieldOption) }
  });
  const update = () => {
    handlers.onRangeInput(
      prismBuilderConditionValueFromInput(start.value, fieldOption),
      prismBuilderConditionValueFromInput(end.value, fieldOption)
    );
  };
  start.addEventListener("input", update);
  end.addEventListener("input", update);
}

function renderPrismBuilderConditionMultiValueInput(
  row: HTMLElement,
  condition: PrismBuilderFieldCondition,
  index: number,
  fieldOption: PrismFieldCatalogOption,
  handlers: PrismBuilderConditionRowHandlers
): void {
  const box = row.createDiv({ cls: "atom-prism-builder-condition-token-box" });
  const values = prismBuilderConditionMultiValues(condition);
  for (const value of values) {
    const chip = box.createEl("button", {
      cls: "atom-prism-builder-chip atom-prism-builder-token",
      text: `${value} ×`,
      attr: { type: "button" }
    });
    chip.addEventListener("click", () => {
      handlers.onMultiValuesChange(values.filter((item) => item !== value));
    });
  }
  const input = box.createEl("input", {
    cls: "atom-prism-builder-token-input",
    attr: {
      type: "text",
      placeholder: fieldOption.kind === "enum" ? "输入枚举值" : "输入值",
      list: `atom-prism-field-multi-${index}`
    }
  });
  const list = box.createEl("datalist", { attr: { id: `atom-prism-field-multi-${index}` } });
  for (const value of prismBuilderConditionDatalistValues(fieldOption, values)) list.createEl("option", { attr: { value } });
  const commit = () => {
    const committed = splitPrismBuilderValues(input.value);
    if (!committed.length) return;
    input.value = "";
    handlers.onMultiValuesChange([...new Set([...values, ...committed])]);
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === "," || event.key === "，") {
      event.preventDefault();
      commit();
    }
    if (event.key === "Backspace" && !input.value && values.length) {
      handlers.onMultiValuesChange(values.slice(0, -1));
    }
  });
  input.addEventListener("blur", commit);
  input.addEventListener("paste", () => setTimeout(commit, 0));
}

function renderPrismBuilderConditionRemove(row: HTMLElement, onRemove: () => void): void {
  const remove = row.createEl("button", {
    cls: "atom-prism-builder-filter-remove",
    text: "移除",
    attr: { type: "button" }
  });
  remove.addEventListener("click", onRemove);
}

function renderPrismBuilderInlineSelect(
  container: HTMLElement,
  value: string,
  options: Array<[string, string]>,
  onChange: (value: string) => void
): void {
  const select = container.createEl("select");
  for (const [optionValue, optionLabel] of options) {
    select.createEl("option", { text: optionLabel, value: optionValue });
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
}
