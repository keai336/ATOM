import type { PrismFieldCatalogOption, PrismFieldKind } from "./prism-field-catalog";
import type {
  PrismConditionLogicV1,
  PrismConditionRuleV1,
  PrismConditionV1,
  PrismFilterOperatorV1,
  PrismLiteralV1,
  PrismSpecV1,
  PrismValueFilterV1
} from "./prism-spec";

export type PrismBuilderConditionOperator =
  | "="
  | "!="
  | ">"
  | "<"
  | ">="
  | "<="
  | "contains"
  | "startsWith"
  | "between"
  | "in"
  | "notIn"
  | "on"
  | "before"
  | "after"
  | "thisMonth"
  | "lastDays"
  | "underFolder"
  | "isEmpty"
  | "isNotEmpty";

export interface PrismBuilderFieldCondition {
  kind: "field";
  field: string;
  operator: PrismBuilderConditionOperator;
  value?: string;
  valueEnd?: string;
  values?: string[];
  days?: number;
}

export interface PrismBuilderAdvancedCondition {
  kind: "advanced";
  label: string;
  condition: PrismConditionV1;
}

export type PrismBuilderCondition = PrismBuilderFieldCondition | PrismBuilderAdvancedCondition;

export interface PrismConditionBuilderDiagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
}

export interface PrismConditionCompileOptions {
  logic?: PrismConditionLogicV1;
  fieldOptions?: PrismFieldCatalogOption[];
  now?: Date;
}

export interface PrismConditionCompileResult {
  filters?: PrismValueFilterV1[];
  condition?: PrismConditionV1;
  diagnostics: PrismConditionBuilderDiagnostic[];
}

export interface PrismConditionParseOptions {
  fieldOptions?: PrismFieldCatalogOption[];
}

export interface PrismConditionParseInput {
  filters?: PrismValueFilterV1[];
  condition?: PrismConditionV1;
  conditionLogic?: PrismConditionLogicV1;
}

export interface PrismConditionParseResult {
  conditions: PrismBuilderCondition[];
  logic: PrismConditionLogicV1;
  diagnostics: PrismConditionBuilderDiagnostic[];
}

type CompiledCondition = PrismConditionRuleV1 | { kind: "group"; logic: PrismConditionLogicV1; children: PrismConditionRuleV1[] };

const FILTER_OPERATORS = new Set<PrismFilterOperatorV1>([
  "=",
  "!=",
  ">",
  "<",
  ">=",
  "<=",
  "contains",
  "startsWith",
  "isEmpty",
  "isNotEmpty"
]);

export function compilePrismBuilderConditions(
  conditions: PrismBuilderCondition[],
  options: PrismConditionCompileOptions = {}
): PrismConditionCompileResult {
  const diagnostics: PrismConditionBuilderDiagnostic[] = [];
  const logic = options.logic ?? "and";
  const compiled: CompiledCondition[] = [];
  for (const [index, condition] of conditions.entries()) {
    const next = compilePrismBuilderCondition(condition, options, diagnostics, index);
    if (next) compiled.push(next);
  }
  if (!compiled.length) return { diagnostics };
  if (compiled.length === 1) {
    const only = compiled[0];
    if (only.kind === "rule") return { filters: [{ field: only.field, operator: only.operator, value: only.value }], diagnostics };
    if (logic === "and" && only.logic === "and") {
      return {
        filters: only.children.map((child) => ({ field: child.field, operator: child.operator, value: child.value })),
        diagnostics
      };
    }
    return { condition: only, diagnostics };
  }
  if (logic === "and") {
    const filters = flattenAndFilters(compiled);
    if (filters) return { filters, diagnostics };
  }
  if (logic === "or" && compiled.every((condition) => condition.kind === "rule")) {
    return {
      condition: {
        kind: "group",
        logic: "or",
        children: compiled
      },
      diagnostics
    };
  }
  return {
    condition: {
      kind: "group",
      logic,
      children: compiled
    },
    diagnostics
  };
}

export function parsePrismBuilderConditions(
  input: PrismSpecV1 | PrismConditionParseInput,
  options: PrismConditionParseOptions = {}
): PrismConditionParseResult {
  const diagnostics: PrismConditionBuilderDiagnostic[] = [];
  const spec = input as PrismSpecV1;
  if (spec.condition) return parseConditionNode(spec.condition, options, diagnostics);
  const parseInput = input as PrismConditionParseInput;
  if (parseInput.condition) return parseConditionNode(parseInput.condition, options, diagnostics);
  const filters = parseInput.filters ?? spec.filters ?? [];
  const logic = parseInput.conditionLogic ?? "and";
  if (logic === "or" && filters.length) {
    return parseConditionNode({
      kind: "group",
      logic: "or",
      children: filters.map((filter) => ({ kind: "rule", ...filter }))
    }, options, diagnostics);
  }
  const rules = filters.map((filter) => ({ kind: "rule" as const, ...filter }));
  const enumCondition = parseEnumGroup(rules, "and", options);
  return {
    conditions: enumCondition ? [enumCondition] : parseFlatAndRules(rules, options, diagnostics),
    logic: "and",
    diagnostics
  };
}

export function parsePrismBuilderValueFilter(value: string): PrismValueFilterV1 | null {
  const emptyMatch = value.match(/^([A-Za-z0-9_.-]+)\s*(isEmpty|isNotEmpty)\s*$/i);
  if (emptyMatch) {
    const operator = normalizePrismFilterOperator(emptyMatch[2]);
    if (!operator) return null;
    return { field: emptyMatch[1], operator, value: null };
  }
  const match = value.match(/^([A-Za-z0-9_.-]+)\s*(>=|<=|!=|=|>|<|contains|startsWith|isEmpty|isNotEmpty)\s*(.+)$/i);
  if (!match) return null;
  const operator = normalizePrismFilterOperator(match[2]);
  if (!operator) return null;
  return {
    field: match[1],
    operator,
    value: operator === "isEmpty" || operator === "isNotEmpty" ? null : parseLiteral(match[3])
  };
}

export function serializePrismBuilderValueFilter(filter: PrismValueFilterV1): string {
  if (filter.operator === "isEmpty" || filter.operator === "isNotEmpty") return `${filter.field} ${filter.operator}`;
  const value = typeof filter.value === "string" ? JSON.stringify(filter.value) : String(filter.value);
  return `${filter.field} ${filter.operator} ${value}`;
}

export function prismBuilderConditionLabel(
  condition: PrismBuilderCondition,
  option?: PrismFieldCatalogOption
): string {
  if (condition.kind === "advanced") return condition.label || "高级条件";
  const field = option?.label || condition.field;
  const value = condition.value ?? "";
  const end = condition.valueEnd ?? "";
  if (condition.operator === "between") return `${field} 介于 ${value} 至 ${end}`.trim();
  if (condition.operator === "in") return `${field} 属于 ${conditionValues(condition).join("、")}`;
  if (condition.operator === "notIn") return `${field} 不属于 ${conditionValues(condition).join("、")}`;
  if (condition.operator === "on") return `${field} 为 ${value}`;
  if (condition.operator === "before") return `${field} 早于 ${value}`;
  if (condition.operator === "after") return `${field} 晚于 ${value}`;
  if (condition.operator === "thisMonth") return `${field} 本月`;
  if (condition.operator === "lastDays") return `${field} 最近 ${condition.days ?? condition.value ?? ""} 天`;
  if (condition.operator === "underFolder") return `${field} 位于 ${value}`;
  if (condition.operator === "isEmpty") return `${field} 为空`;
  if (condition.operator === "isNotEmpty") return `${field} 不为空`;
  return `${field} ${condition.operator} ${value}`.trim();
}

export function splitPrismBuilderValues(value: string | undefined): string[] {
  return String(value ?? "")
    .split(/[,，、|\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizePrismBuilderPath(value: string): string {
  return value.trim().replace(/\\/g, "/").replace(/^\/+/, "");
}

function compilePrismBuilderCondition(
  condition: PrismBuilderCondition,
  options: PrismConditionCompileOptions,
  diagnostics: PrismConditionBuilderDiagnostic[],
  index: number
): CompiledCondition | null {
  if (condition.kind === "advanced") return condition.condition as CompiledCondition;
  const field = condition.field.trim();
  if (!field) {
    diagnostics.push(error("condition-field", `Condition ${index + 1} requires a field.`));
    return null;
  }
  const option = fieldOption(field, options.fieldOptions);
  if (condition.operator === "isEmpty" || condition.operator === "isNotEmpty") {
    return rule(field, condition.operator, null);
  }
  if (option?.kind === "date") return compileDateCondition(condition, option, options, diagnostics, index);
  if (condition.operator === "between") return compileNumberBetween(condition, option, diagnostics, index);
  if (condition.operator === "in" || condition.operator === "notIn") {
    return compileEnumValues(condition, diagnostics, index);
  }
  if (condition.operator === "underFolder") {
    const folder = folderPrefix(condition.value ?? "");
    if (!folder) {
      diagnostics.push(error("condition-value", `Condition ${index + 1} requires a folder.`));
      return null;
    }
    return rule(field, "startsWith", folder);
  }
  if (!FILTER_OPERATORS.has(condition.operator as PrismFilterOperatorV1)) {
    diagnostics.push(error("condition-operator", `Unsupported condition operator "${condition.operator}".`));
    return null;
  }
  const value = parseInputLiteral(condition.value ?? "", option?.kind);
  if (value === "" && !allowsBlankValue(option?.kind)) {
    diagnostics.push(error("condition-value", `Condition ${index + 1} requires a value.`));
    return null;
  }
  return rule(field, condition.operator as PrismFilterOperatorV1, value);
}

function compileDateCondition(
  condition: PrismBuilderFieldCondition,
  option: PrismFieldCatalogOption,
  options: PrismConditionCompileOptions,
  diagnostics: PrismConditionBuilderDiagnostic[],
  index: number
): CompiledCondition | null {
  if (condition.operator === "thisMonth") {
    const anchor = options.now ?? new Date();
    const start = `${anchor.getUTCFullYear()}-${pad2(anchor.getUTCMonth() + 1)}-01`;
    const endDate = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0));
    return dateRange(condition.field, start, formatUtcDay(endDate), option);
  }
  if (condition.operator === "lastDays") {
    const days = Number(condition.days ?? condition.value ?? 0);
    if (!Number.isInteger(days) || days < 1) {
      diagnostics.push(error("condition-value", `Condition ${index + 1} requires a positive day count.`));
      return null;
    }
    const anchor = startOfUtcDay(options.now ?? new Date());
    const start = new Date(anchor.getTime() - (days - 1) * 86400000);
    return dateRange(condition.field, formatUtcDay(start), formatUtcDay(anchor), option);
  }
  const start = normalizeInputDay(condition.value ?? "");
  if (!start) {
    diagnostics.push(error("condition-value", `Condition ${index + 1} requires a date.`));
    return null;
  }
  if (condition.operator === "on") return dateOn(condition.field, start, option);
  if (condition.operator === "before") return rule(condition.field, "<", dateLiteral(start, option));
  if (condition.operator === "after") {
    return option.dateStorage === "timestamp"
      ? rule(condition.field, ">=", dateLiteral(nextDay(start), option))
      : rule(condition.field, ">", dateLiteral(start, option));
  }
  if (condition.operator === "between") {
    const end = normalizeInputDay(condition.valueEnd ?? "");
    if (!end) {
      diagnostics.push(error("condition-value", `Condition ${index + 1} requires an end date.`));
      return null;
    }
    if (start > end) {
      diagnostics.push(error("condition-range", `Condition ${index + 1} date range starts after it ends.`));
      return null;
    }
    return dateRange(condition.field, start, end, option);
  }
  return compilePrismBuilderCondition({
    ...condition,
    operator: condition.operator as PrismFilterOperatorV1
  }, { ...options, fieldOptions: [] }, diagnostics, index);
}

function compileNumberBetween(
  condition: PrismBuilderFieldCondition,
  option: PrismFieldCatalogOption | undefined,
  diagnostics: PrismConditionBuilderDiagnostic[],
  index: number
): CompiledCondition | null {
  const start = Number(condition.value);
  const end = Number(condition.valueEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    diagnostics.push(error("condition-value", `Condition ${index + 1} requires numeric range values.`));
    return null;
  }
  if (start > end) {
    diagnostics.push(error("condition-range", `Condition ${index + 1} numeric range starts after it ends.`));
    return null;
  }
  if (option && option.kind !== "number") {
    diagnostics.push(warning("condition-kind", `Condition ${index + 1} uses a range on a ${option.kind} field.`));
  }
  return {
    kind: "group",
    logic: "and",
    children: [
      rule(condition.field, ">=", start),
      rule(condition.field, "<=", end)
    ]
  };
}

function compileEnumValues(
  condition: PrismBuilderFieldCondition,
  diagnostics: PrismConditionBuilderDiagnostic[],
  index: number
): CompiledCondition | null {
  const values = conditionValues(condition);
  if (!values.length) {
    diagnostics.push(error("condition-value", `Condition ${index + 1} requires one or more values.`));
    return null;
  }
  const operator = condition.operator === "in" ? "=" : "!=";
  return {
    kind: "group",
    logic: condition.operator === "in" ? "or" : "and",
    children: values.map((value) => rule(condition.field, operator, parseLiteral(value)))
  };
}

function parseConditionNode(
  condition: PrismConditionV1,
  options: PrismConditionParseOptions,
  diagnostics: PrismConditionBuilderDiagnostic[]
): PrismConditionParseResult {
  if (condition.kind === "rule") {
    return {
      conditions: [parseRule(condition, options, diagnostics)],
      logic: "and",
      diagnostics
    };
  }
  if (condition.logic === "or" && condition.children.every((child) => child.kind === "rule")) {
    const enumCondition = parseEnumGroup(condition.children as PrismConditionRuleV1[], "or", options);
    if (enumCondition) return { conditions: [enumCondition], logic: "and", diagnostics };
    return {
      conditions: condition.children.map((child) => parseRule(child as PrismConditionRuleV1, options, diagnostics)),
      logic: "or",
      diagnostics
    };
  }
  if (condition.logic === "and" && condition.children.every((child) => child.kind === "rule")) {
    const rules = condition.children as PrismConditionRuleV1[];
    const enumCondition = parseEnumGroup(rules, "and", options);
    return {
      conditions: enumCondition ? [enumCondition] : parseFlatAndRules(rules, options, diagnostics),
      logic: "and",
      diagnostics
    };
  }
  const parsed: PrismBuilderCondition[] = [];
  for (const child of condition.children) {
    const next = parseConditionNode(child, options, diagnostics);
    if (child.kind === "group" && next.conditions.length === 1 && next.logic === "and") {
      parsed.push(...next.conditions);
    } else if (child.kind === "rule") {
      parsed.push(...next.conditions);
    } else {
      parsed.push({
        kind: "advanced",
        label: `${child.kind === "group" ? child.logic.toUpperCase() : "Rule"} 条件`,
        condition: child
      });
    }
  }
  if (!parsed.length) {
    parsed.push({ kind: "advanced", label: "高级条件", condition });
  }
  return { conditions: parsed, logic: condition.logic, diagnostics };
}

function parseFlatAndRules(
  rules: PrismConditionRuleV1[],
  options: PrismConditionParseOptions,
  diagnostics: PrismConditionBuilderDiagnostic[]
): PrismBuilderCondition[] {
  const used = new Set<number>();
  const parsed: PrismBuilderCondition[] = [];
  for (const [index, current] of rules.entries()) {
    if (used.has(index)) continue;
    const range = findRangePair(current, index, rules, used, options);
    if (range) {
      parsed.push(range.condition);
      used.add(index);
      used.add(range.index);
      continue;
    }
    parsed.push(parseRule(current, options, diagnostics));
    used.add(index);
  }
  return parsed;
}

function findRangePair(
  current: PrismConditionRuleV1,
  currentIndex: number,
  rules: PrismConditionRuleV1[],
  used: Set<number>,
  options: PrismConditionParseOptions
): { condition: PrismBuilderFieldCondition; index: number } | null {
  if (current.operator !== ">=") return null;
  const option = fieldOption(current.field, options.fieldOptions);
  for (const [index, candidate] of rules.entries()) {
    if (index === currentIndex || used.has(index) || candidate.field !== current.field) continue;
    if (option?.kind === "date" && (candidate.operator === "<" || candidate.operator === "<=")) {
      const start = literalToDayInput(current.value);
      let end = literalToDayInput(candidate.value);
      if (!start || !end) continue;
      if (option.dateStorage === "timestamp" && candidate.operator === "<") end = previousDay(end);
      if (start <= end) return {
        condition: start === end
          ? { kind: "field", field: current.field, operator: "on", value: start }
          : { kind: "field", field: current.field, operator: "between", value: start, valueEnd: end },
        index
      };
    }
    if ((!option || option.kind === "number") && candidate.operator === "<=") {
      const start = literalToInput(current.value);
      const end = literalToInput(candidate.value);
      if (Number.isFinite(Number(start)) && Number.isFinite(Number(end))) {
        return {
          condition: { kind: "field", field: current.field, operator: "between", value: start, valueEnd: end },
          index
        };
      }
    }
  }
  return null;
}

function parseEnumGroup(
  rules: PrismConditionRuleV1[],
  logic: PrismConditionLogicV1,
  options: PrismConditionParseOptions
): PrismBuilderFieldCondition | null {
  if (!rules.length) return null;
  const first = rules[0];
  const expectedOperator = logic === "or" ? "=" : "!=";
  if (!rules.every((rule) => rule.field === first.field && rule.operator === expectedOperator)) return null;
  const option = fieldOption(first.field, options.fieldOptions);
  if (option && option.kind !== "enum" && option.kind !== "boolean") return null;
  return {
    kind: "field",
    field: first.field,
    operator: logic === "or" ? "in" : "notIn",
    values: rules.map((rule) => literalToInput(rule.value))
  };
}

function parseRule(
  ruleNode: PrismConditionRuleV1,
  options: PrismConditionParseOptions,
  diagnostics: PrismConditionBuilderDiagnostic[]
): PrismBuilderCondition {
  const option = fieldOption(ruleNode.field, options.fieldOptions);
  if (ruleNode.operator === "isEmpty" || ruleNode.operator === "isNotEmpty") {
    return { kind: "field", field: ruleNode.field, operator: ruleNode.operator };
  }
  if (option?.kind === "date") {
    const day = literalToDayInput(ruleNode.value);
    if (ruleNode.operator === "=" && day) return { kind: "field", field: ruleNode.field, operator: "on", value: day };
    if (ruleNode.operator === "<" && day) return { kind: "field", field: ruleNode.field, operator: "before", value: day };
    if ((ruleNode.operator === ">" || ruleNode.operator === ">=") && day) {
      return { kind: "field", field: ruleNode.field, operator: "after", value: ruleNode.operator === ">=" && option.dateStorage === "timestamp" ? previousDay(day) : day };
    }
  }
  if (option?.kind === "path" && ruleNode.operator === "startsWith") {
    return { kind: "field", field: ruleNode.field, operator: "underFolder", value: String(ruleNode.value ?? "") };
  }
  if (!FILTER_OPERATORS.has(ruleNode.operator)) {
    diagnostics.push(warning("condition-operator", `Unsupported condition operator "${String(ruleNode.operator)}".`));
    return { kind: "advanced", label: "高级条件", condition: ruleNode };
  }
  return {
    kind: "field",
    field: ruleNode.field,
    operator: ruleNode.operator,
    value: literalToInput(ruleNode.value)
  };
}

function dateOn(field: string, day: string, option: PrismFieldCatalogOption): CompiledCondition {
  if (option.dateStorage !== "timestamp") return rule(field, "=", day);
  return {
    kind: "group",
    logic: "and",
    children: [
      rule(field, ">=", dateLiteral(day, option)),
      rule(field, "<", dateLiteral(nextDay(day), option))
    ]
  };
}

function dateRange(field: string, start: string, end: string, option: PrismFieldCatalogOption): CompiledCondition {
  if (option.dateStorage !== "timestamp") {
    return {
      kind: "group",
      logic: "and",
      children: [
        rule(field, ">=", start),
        rule(field, "<=", end)
      ]
    };
  }
  return {
    kind: "group",
    logic: "and",
    children: [
      rule(field, ">=", dateLiteral(start, option)),
      rule(field, "<", dateLiteral(nextDay(end), option))
    ]
  };
}

function flattenAndFilters(conditions: CompiledCondition[]): PrismValueFilterV1[] | null {
  const filters: PrismValueFilterV1[] = [];
  for (const condition of conditions) {
    if (condition.kind === "rule") {
      filters.push({ field: condition.field, operator: condition.operator, value: condition.value });
      continue;
    }
    if (condition.logic !== "and" || condition.children.some((child) => child.kind !== "rule")) return null;
    filters.push(...condition.children.map((child) => ({ field: child.field, operator: child.operator, value: child.value })));
  }
  return filters;
}

function rule(field: string, operator: PrismFilterOperatorV1, value: PrismLiteralV1): PrismConditionRuleV1 {
  return { kind: "rule", field, operator, value };
}

function normalizePrismFilterOperator(value: string): PrismFilterOperatorV1 | null {
  const operator = value.toLowerCase() === "startswith"
    ? "startsWith"
    : value.toLowerCase() === "isempty"
      ? "isEmpty"
      : value.toLowerCase() === "isnotempty"
        ? "isNotEmpty"
        : value as PrismFilterOperatorV1;
  return FILTER_OPERATORS.has(operator) ? operator : null;
}

function fieldOption(field: string, options: PrismFieldCatalogOption[] | undefined): PrismFieldCatalogOption | undefined {
  return options?.find((option) => option.field === field);
}

function parseInputLiteral(value: string, kind: PrismFieldKind | undefined): PrismLiteralV1 {
  const text = value.trim();
  if (kind === "number") return Number(text);
  if (text === "true") return true;
  if (text === "false") return false;
  if (text === "null") return null;
  const number = Number(text);
  return text && Number.isFinite(number) && kind !== "text" && kind !== "path" ? number : text;
}

function parseLiteral(raw: string): PrismLiteralV1 {
  const text = raw.trim();
  if (text === "true") return true;
  if (text === "false") return false;
  if (text === "null") return null;
  if (/^".*"$/.test(text)) return JSON.parse(text) as string;
  const number = Number(text);
  return Number.isFinite(number) ? number : text;
}

function literalToInput(value: PrismLiteralV1): string {
  return value === null || value === undefined ? "" : String(value);
}

function conditionValues(condition: PrismBuilderFieldCondition): string[] {
  const values = condition.values?.length ? condition.values : splitPrismBuilderValues(condition.value);
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function allowsBlankValue(kind: PrismFieldKind | undefined): boolean {
  return kind === "text" || kind === "path" || kind === undefined;
}

function dateLiteral(day: string, option: PrismFieldCatalogOption): PrismLiteralV1 {
  return option.dateStorage === "timestamp" ? Date.parse(`${day}T00:00:00.000Z`) : day;
}

function normalizeInputDay(value: string): string {
  return value.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
}

function literalToDayInput(value: PrismLiteralV1): string {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString().slice(0, 10);
  if (typeof value === "string") {
    const text = value.trim();
    if (/^\d{12,}$/.test(text) && Number.isFinite(Number(text))) return new Date(Number(text)).toISOString().slice(0, 10);
    return text.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
  }
  return "";
}

function nextDay(day: string): string {
  const date = parseUtcDay(day);
  date.setUTCDate(date.getUTCDate() + 1);
  return formatUtcDay(date);
}

function previousDay(day: string): string {
  const date = parseUtcDay(day);
  date.setUTCDate(date.getUTCDate() - 1);
  return formatUtcDay(date);
}

function parseUtcDay(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00.000Z`));
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function formatUtcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function folderPrefix(value: string): string {
  const normalized = normalizePrismBuilderPath(value);
  if (!normalized) return "";
  return normalized.endsWith("/") ? normalized : `${normalized}/`;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function error(code: string, message: string): PrismConditionBuilderDiagnostic {
  return { severity: "error", code, message };
}

function warning(code: string, message: string): PrismConditionBuilderDiagnostic {
  return { severity: "warning", code, message };
}
