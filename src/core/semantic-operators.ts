export type SemanticComparisonOperator =
  | "="
  | "!="
  | ">"
  | "<"
  | ">="
  | "<="
  | "contains"
  | "startsWith"
  | "isEmpty"
  | "isNotEmpty";

export type SemanticLiteral = string | number | boolean | null;

export interface SemanticCompareOptions {
  field?: string;
}

export interface SemanticRangeRule {
  operator: ">=" | ">" | "<=" | "<";
  value: SemanticLiteral;
}

export function semanticCompare(
  actual: unknown,
  operator: SemanticComparisonOperator,
  expected: unknown,
  options: SemanticCompareOptions = {}
): boolean {
  if (operator === "isEmpty") return semanticIsEmpty(actual);
  if (operator === "isNotEmpty") return !semanticIsEmpty(actual);

  if (isDayComparableField(options.field) && (operator === "=" || operator === "!=")) {
    const sameDay = semanticDateDayKey(actual) === semanticDateDayKey(expected);
    return operator === "=" ? sameDay : !sameDay;
  }

  if (isPathComparableField(options.field) && isStringOperator(operator)) {
    return compareStrings(semanticNormalizePath(actual), operator, semanticNormalizePath(expected));
  }

  switch (operator) {
    case "=":
      return semanticNormalizeScalar(actual) === semanticNormalizeScalar(expected);
    case "!=":
      return semanticNormalizeScalar(actual) !== semanticNormalizeScalar(expected);
    case ">":
      return semanticNumeric(actual) > semanticNumeric(expected);
    case "<":
      return semanticNumeric(actual) < semanticNumeric(expected);
    case ">=":
      return semanticNumeric(actual) >= semanticNumeric(expected);
    case "<=":
      return semanticNumeric(actual) <= semanticNumeric(expected);
    case "contains":
      return semanticContains(actual, expected);
    case "startsWith":
      return semanticNormalizeScalar(actual).startsWith(semanticNormalizeScalar(expected));
  }
}

export function semanticCompileRange(
  from: SemanticLiteral | undefined,
  to: SemanticLiteral | undefined,
  options: { includeFrom?: boolean; includeTo?: boolean } = {}
): SemanticRangeRule[] {
  const rules: SemanticRangeRule[] = [];
  if (from !== undefined) rules.push({ operator: options.includeFrom === false ? ">" : ">=", value: from });
  if (to !== undefined) rules.push({ operator: options.includeTo === false ? "<" : "<=", value: to });
  return rules;
}

export function semanticSortCompare(left: unknown, right: unknown, direction: "asc" | "desc" = "asc"): number {
  const leftNumber = semanticNumeric(left);
  const rightNumber = semanticNumeric(right);
  const result = Number.isFinite(leftNumber) && Number.isFinite(rightNumber)
    ? leftNumber - rightNumber
    : String(left ?? "").localeCompare(String(right ?? ""), "zh-CN");
  return direction === "asc" ? result : -result;
}

export function semanticNumeric(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return Number.NaN;
}

export function semanticNormalizeScalar(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(semanticNormalizeScalar).join(",");
  return String(value).trim().toLowerCase();
}

export function semanticIsEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function semanticNormalizePath(value: unknown): string {
  return String(value ?? "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .trim()
    .toLowerCase();
}

export function semanticDateDayKey(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return dayKey(value);
  if (typeof value === "string") {
    const text = value.trim();
    if (/^\d{12,}$/.test(text) && Number.isFinite(Number(text))) return dayKey(Number(text));
    const parsed = Date.parse(text);
    if (Number.isFinite(parsed)) return dayKey(parsed);
    return text.slice(0, 10);
  }
  return "";
}

export function isDayComparableField(field: string | undefined): boolean {
  if (!field) return false;
  const normalized = field.toLowerCase();
  return normalized === "occurredat"
    || normalized === "createdat"
    || normalized === "updatedat"
    || normalized === "billdate";
}

export function isPathComparableField(field: string | undefined): boolean {
  if (!field) return false;
  const normalized = field.toLowerCase();
  return normalized === "sourcepath"
    || normalized === "targetpath"
    || normalized.endsWith(".sourcepath")
    || normalized.endsWith(".targetpath")
    || normalized.endsWith("path");
}

function semanticContains(actual: unknown, expected: unknown): boolean {
  const needle = semanticNormalizeScalar(expected);
  if (Array.isArray(actual)) return actual.some((item) => semanticNormalizeScalar(item).includes(needle));
  return semanticNormalizeScalar(actual).includes(needle);
}

function compareStrings(actual: string, operator: SemanticComparisonOperator, expected: string): boolean {
  switch (operator) {
    case "=":
      return actual === expected;
    case "!=":
      return actual !== expected;
    case "contains":
      return actual.includes(expected);
    case "startsWith":
      return actual.startsWith(expected);
    default:
      return false;
  }
}

function isStringOperator(operator: SemanticComparisonOperator): boolean {
  return operator === "=" || operator === "!=" || operator === "contains" || operator === "startsWith";
}

function dayKey(value: number): string {
  if (!value || !Number.isFinite(value)) return "";
  return new Date(value).toISOString().slice(0, 10);
}
