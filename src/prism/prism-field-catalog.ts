import type { PrismFacetedAtomV1, PrismFilterOperatorV1 } from "./prism-spec";
import { readQueryField } from "../query/query-executor";

export type PrismFieldKind = "number" | "date" | "text" | "enum" | "boolean" | "path";
export type PrismDateStorage = "timestamp" | "date-string";
export type PrismFieldSource = "atom-base" | "atom-value" | "object-prop" | "extension-payload" | "projection-payload" | "app-owned" | "mixed" | "unknown";
export type PrismFieldStability = "core" | "parser" | "app" | "projection" | "sample";

export interface PrismFieldMetadata {
  field: string;
  kind?: PrismFieldKind;
  label?: string;
  source?: PrismFieldSource;
  dateStorage?: PrismDateStorage;
  namespace?: string;
  ownerApp?: string;
  applicabilityScope?: string;
  stability?: PrismFieldStability;
  description?: string;
  applicableAtomTypes?: string[];
  applicableObjectTypes?: string[];
  payloadPath?: string;
  legacyFlattened?: boolean;
}

export interface PrismProjectionFieldMetadataInput {
  field: string;
  kind: PrismFieldKind;
  label?: string;
  dateStorage?: PrismDateStorage;
  namespace?: string;
  ownerApp?: string;
  projectionNamespace?: string;
  applicabilityScope?: string;
  description?: string;
  applicableObjectTypes?: string[];
  payloadPath?: string;
  legacyFlattened?: boolean;
}

export interface PrismFieldCatalogOption {
  field: string;
  kind: PrismFieldKind;
  label: string;
  source: PrismFieldSource;
  count: number;
  sampleSize: number;
  numericCount: number;
  dateCount: number;
  uniqueValues: string[];
  examples: string[];
  dateStorage?: PrismDateStorage;
  applicableAtomTypes: string[];
  applicabilityLabel: string;
  namespace?: string;
  ownerApp?: string;
  applicabilityScope?: string;
  stability: PrismFieldStability;
  description?: string;
  applicableObjectTypes: string[];
  payloadPath?: string;
  legacyFlattened?: boolean;
}

export type PrismFieldMetadataRegistry = Record<string, PrismFieldMetadata>;

interface FieldSample {
  values: unknown[];
  numericCount: number;
  dateCount: number;
  booleanCount: number;
  unique: Map<string, number>;
  examples: string[];
  sources: Map<PrismFieldSource, number>;
  atomTypes: Map<string, number>;
}

const PRIMARY_FIELDS = ["amount", "occurredAt", "billDate", "atomType", "sourcePath", "displayText"];
const SECONDARY_FIELDS = ["time", "emotion", "line", "createdAt", "updatedAt"];
const INTERNAL_FIELDS = ["cleanText", "rawText", "text", "atomId", "parserVersion", "sourceHash"];
const COMMON_FIELDS = [...PRIMARY_FIELDS, ...SECONDARY_FIELDS, ...INTERNAL_FIELDS];

const CORE_PRISM_FIELD_METADATA_REGISTRY: Record<string, PrismFieldMetadata> = Object.freeze({
  amount: atomValueField("amount", "金额", "number", "atom.value.bill", "bill atom amount", ["bill"]),
  time: atomValueField("time", "时间", "number", "atom.value.event", "event atom time", ["event"]),
  emotion: atomValueField("emotion", "情绪", "number", "atom.value.event", "event atom emotion", ["event"]),
  billDate: atomValueField("billDate", "账单日期", "date", "atom.value.bill", "bill atom date-string date", ["bill"], "date-string"),

  atomId: atomBaseField("atomId", "原子 ID", "text"),
  atomType: atomBaseField("atomType", "原子类型", "enum"),
  cleanText: atomBaseField("cleanText", "清理文本", "text"),
  createdAt: atomBaseField("createdAt", "创建日期", "date", "timestamp"),
  displayText: atomBaseField("displayText", "显示文本", "text"),
  line: atomBaseField("line", "行号", "number"),
  occurredAt: atomBaseField("occurredAt", "发生日期", "date", "timestamp"),
  parserVersion: atomBaseField("parserVersion", "解析版本", "enum"),
  rawText: atomBaseField("rawText", "原文", "text"),
  sourceHash: atomBaseField("sourceHash", "源哈希", "text"),
  sourcePath: atomBaseField("sourcePath", "来源路径", "path"),
  text: atomBaseField("text", "文本", "text"),
  updatedAt: atomBaseField("updatedAt", "更新日期", "date", "timestamp"),

  atomCount: projectionField("atomCount", "关联原子数", "number", "object.activity", "core", "object activity summary", [], undefined, "common.atomCount", true),
  averageEmotion: projectionField("averageEmotion", "平均情绪", "number", "object.activity", "core", "object activity summary", [], undefined, "common.averageEmotion", true),
  eventCount: projectionField("eventCount", "事件数", "number", "object.activity", "core", "object activity summary", [], undefined, "common.eventCount", true),
  fieldFacets: projectionField("fieldFacets", "字段面", "enum", "object.activity", "core", "object activity summary", [], undefined, "facets.fieldFacets", true),
  lastActivityAt: projectionField("lastActivityAt", "最后活动时间", "date", "object.activity", "core", "object activity summary", [], "timestamp", "common.lastActivityAt", true),
  objectId: projectionField("objectId", "对象 ID", "text", "object.activity", "core", "object activity summary", [], undefined, "common.objectId", true),
  objectType: projectionField("objectType", "对象类型", "enum", "object.activity", "core", "object activity summary", [], undefined, "common.objectType", true),
  pageFieldFacets: projectionField("pageFieldFacets", "页面字段面", "enum", "object.activity", "core", "object activity summary", [], undefined, "facets.pageFieldFacets", true),
  totalTime: projectionField("totalTime", "总时间", "number", "object.activity", "core", "object activity summary", [], undefined, "common.totalTime", true),
  transactionCount: projectionField("transactionCount", "账单数", "number", "object.activity", "core", "object activity summary", [], undefined, "common.transactionCount", true)
});

export const PRISM_FIELD_METADATA_REGISTRY: Record<string, PrismFieldMetadata> = Object.freeze({
  ...CORE_PRISM_FIELD_METADATA_REGISTRY
});

function atomBaseField(field: string, label: string, kind: PrismFieldKind, dateStorage?: PrismDateStorage): PrismFieldMetadata {
  return {
    field,
    kind,
    label,
    source: "atom-base",
    dateStorage,
    namespace: "atom.core",
    ownerApp: "core",
    applicabilityScope: "all atoms",
    stability: "core"
  };
}

function atomValueField(
  field: string,
  label: string,
  kind: PrismFieldKind,
  namespace: string,
  applicabilityScope: string,
  applicableAtomTypes: string[],
  dateStorage?: PrismDateStorage
): PrismFieldMetadata {
  return {
    field,
    kind,
    label,
    source: "atom-value",
    dateStorage,
    namespace,
    ownerApp: "parser",
    applicabilityScope,
    stability: "parser",
    applicableAtomTypes
  };
}

function projectionField(
  field: string,
  label: string,
  kind: PrismFieldKind,
  namespace: string,
  ownerApp: string,
  applicabilityScope: string,
  applicableObjectTypes: string[] = [],
  dateStorage?: PrismDateStorage,
  payloadPath?: string,
  legacyFlattened?: boolean
): PrismFieldMetadata {
  return {
    field,
    kind,
    label,
    source: "projection-payload",
    dateStorage,
    namespace,
    ownerApp,
    applicabilityScope,
    stability: "projection",
    applicableObjectTypes,
    payloadPath,
    legacyFlattened
  };
}

export function prismFieldMetadataFromProjectionFields(fields: PrismProjectionFieldMetadataInput[]): Record<string, PrismFieldMetadata> {
  const registry: Record<string, PrismFieldMetadata> = {};
  for (const field of fields) {
    if (CORE_PRISM_FIELD_METADATA_REGISTRY[field.field]) continue;
    if (registry[field.field]) continue;
    registry[field.field] = projectionField(
      field.field,
      field.label ?? field.field,
      field.kind,
      projectionFieldNamespace(field),
      field.ownerApp ?? "projection",
      field.applicabilityScope ?? (field.projectionNamespace ? `${field.projectionNamespace} projection` : "projection payload"),
      field.applicableObjectTypes ?? [],
      field.dateStorage,
      field.payloadPath,
      field.legacyFlattened
    );
    registry[field.field].description = field.description;
  }
  return registry;
}

function projectionFieldNamespace(field: PrismProjectionFieldMetadataInput): string {
  if (field.namespace) return field.namespace.includes(".") ? field.namespace : `${field.namespace}.summary`;
  return field.projectionNamespace ?? "projection.payload";
}

export function getPrismFieldMetadata(field: string, metadataRegistry: PrismFieldMetadataRegistry = PRISM_FIELD_METADATA_REGISTRY): PrismFieldMetadata | undefined {
  return metadataRegistry[field] ?? PRISM_FIELD_METADATA_REGISTRY[field];
}

export function collectPrismFieldCatalog(records: PrismFacetedAtomV1[], metadataRegistry: PrismFieldMetadataRegistry = PRISM_FIELD_METADATA_REGISTRY): PrismFieldCatalogOption[] {
  const rows = new Map<string, FieldSample>();
  for (const field of COMMON_FIELDS) ensureField(rows, field);
  for (const record of records) {
    for (const key of Object.keys(record)) {
      const value = readQueryField(record, key);
      if (isCatalogValue(value)) pushField(rows, key, value, "atom-base", record.atomType);
    }
    for (const key of Object.keys(record.value ?? {})) {
      const value = record.value[key];
      if (isCatalogValue(value)) pushField(rows, key, value, "atom-value", record.atomType);
    }
  }
  const options = [...rows.entries()].map(([field, sample]) => createFieldOption(field, sample, records.length, metadataRegistry));
  sortPrismFieldCatalog(options);
  return options;
}

export function fallbackPrismFieldCatalog(metadataRegistry: PrismFieldMetadataRegistry = PRISM_FIELD_METADATA_REGISTRY): PrismFieldCatalogOption[] {
  return COMMON_FIELDS.map((field) => createFieldOption(field, emptySample(), 0, metadataRegistry));
}

export function fallbackPrismNumericFieldCatalog(metadataRegistry: PrismFieldMetadataRegistry = PRISM_FIELD_METADATA_REGISTRY): PrismFieldCatalogOption[] {
  return ["amount", "time", "emotion"].map((field) => createFieldOption(field, emptySample(), 0, metadataRegistry));
}

export function sortPrismFieldCatalog(options: PrismFieldCatalogOption[]): void {
  options.sort((left, right) => fieldPriority(left.field) - fieldPriority(right.field) || left.field.localeCompare(right.field));
}

export function ensurePrismFieldOption(options: PrismFieldCatalogOption[], current?: string, metadataRegistry: PrismFieldMetadataRegistry = PRISM_FIELD_METADATA_REGISTRY): PrismFieldCatalogOption[] {
  const value = current?.trim();
  if (!value || options.some((option) => option.field === value)) return options;
  return [createFieldOption(value, emptySample(), 0, metadataRegistry), ...options];
}

export function prismFieldDisplayLabel(option: PrismFieldCatalogOption): string {
  const count = option.sampleSize ? ` ${option.count}/${option.sampleSize}` : "";
  return `${option.field} · ${fieldKindLabel(option.kind)} · ${fieldSourceLabel(option.source)}${count} · ${prismFieldOwnershipLabel(option)} · ${option.applicabilityLabel}`;
}

export function prismNumericFieldDisplayLabel(option: PrismFieldCatalogOption): string {
  const count = option.sampleSize ? ` ${option.numericCount}/${option.sampleSize}` : "";
  return `${option.field} · 数值 · ${fieldSourceLabel(option.source)}${count} · ${prismFieldOwnershipLabel(option)} · ${option.applicabilityLabel}`;
}

export function prismFieldMetadataLabel(option: PrismFieldCatalogOption): string {
  const declaredScope = option.applicabilityScope ? ` · 声明 ${option.applicabilityScope}` : "";
  const payload = projectionPayloadLabel(option);
  return `${option.label || option.field}：${fieldKindLabel(option.kind)} · 来源 ${fieldSourceLabel(option.source)} · ${prismFieldOwnershipLabel(option)}${declaredScope}${payload} · ${option.applicabilityLabel}`;
}

export function prismFieldOwnershipLabel(option: PrismFieldCatalogOption): string {
  const parts = [option.namespace, option.ownerApp].filter((part): part is string => !!part);
  if (parts.length) return parts.join(" · ");
  return fieldStabilityLabel(option.stability);
}

export function fieldStabilityLabel(stability: PrismFieldStability): string {
  switch (stability) {
    case "core":
      return "核心字段";
    case "parser":
      return "解析字段";
    case "app":
      return "应用字段";
    case "projection":
      return "投影字段";
    case "sample":
    default:
      return "样本字段";
  }
}

export function prismOperatorOptions(option: PrismFieldCatalogOption): Array<[PrismFilterOperatorV1, string]> {
  switch (option.kind) {
    case "number":
      return [["=", "等于"], ["!=", "不等于"], [">", "大于"], [">=", "大于等于"], ["<", "小于"], ["<=", "小于等于"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
    case "date":
      return [["=", "当天"], [">=", "不早于"], ["<=", "不晚于"], [">", "晚于"], ["<", "早于"], ["!=", "不是当天"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
    case "enum":
    case "boolean":
      return [["=", "等于"], ["!=", "不等于"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
    case "path":
      return [["=", "等于"], ["!=", "不等于"], ["contains", "包含路径"], ["startsWith", "路径开头是"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
    case "text":
    default:
      return [["contains", "包含文本"], ["startsWith", "开头是"], ["=", "等于"], ["!=", "不等于"], ["isEmpty", "为空"], ["isNotEmpty", "不为空"]];
  }
}

export function normalizePrismOperatorForField(operator: PrismFilterOperatorV1, option: PrismFieldCatalogOption): PrismFilterOperatorV1 {
  return prismOperatorOptions(option).some(([value]) => value === operator) ? operator : prismOperatorOptions(option)[0][0];
}

export function prismFilterInputType(option: PrismFieldCatalogOption): "text" | "number" | "date" {
  if (option.kind === "number") return "number";
  if (option.kind === "date") return "date";
  return "text";
}

export function prismFilterInputValue(value: string, option: PrismFieldCatalogOption): string {
  if (option.kind !== "date") return value;
  const match = value.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  if (option.dateStorage === "timestamp") {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return "";
    return new Date(number).toISOString().slice(0, 10);
  }
  return "";
}

export function prismFilterValueFromInput(value: string, option: PrismFieldCatalogOption): string {
  if (option.kind !== "date") return value.trim();
  const day = value.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
  if (!day) return "";
  if (option.dateStorage === "timestamp") return String(Date.parse(`${day}T00:00:00.000Z`));
  return day;
}

export function prismFilterChipLabel(field: string, operator: PrismFilterOperatorV1, value: string, option: PrismFieldCatalogOption): string {
  const displayValue = option.kind === "date" ? prismFilterInputValue(value, option) || value : value;
  return `${option.label || field} ${operatorLabel(operator, option)} ${displayValue}`.trim();
}

export function fieldKindLabel(kind: PrismFieldKind): string {
  switch (kind) {
    case "number":
      return "数值";
    case "date":
      return "日期";
    case "enum":
      return "枚举";
    case "boolean":
      return "布尔";
    case "path":
      return "路径";
    case "text":
    default:
      return "文本";
  }
}

export function fieldSourceLabel(source: PrismFieldSource): string {
  switch (source) {
    case "atom-base":
      return "基础原子";
    case "atom-value":
      return "原子值";
    case "object-prop":
      return "对象属性";
    case "extension-payload":
      return "扩展载荷";
    case "projection-payload":
      return "投影载荷";
    case "app-owned":
      return "应用字段";
    case "mixed":
      return "混合来源";
    case "unknown":
    default:
      return "未知来源";
  }
}

function operatorLabel(operator: PrismFilterOperatorV1, option: PrismFieldCatalogOption): string {
  if (operator === "isEmpty") return "为空";
  if (operator === "isNotEmpty") return "不为空";
  return prismOperatorOptions(option).find(([value]) => value === operator)?.[1] ?? operator;
}

function createFieldOption(
  field: string,
  sample: FieldSample,
  sampleSize: number,
  metadataRegistry: PrismFieldMetadataRegistry = PRISM_FIELD_METADATA_REGISTRY
): PrismFieldCatalogOption {
  const metadata = getPrismFieldMetadata(field, metadataRegistry);
  const kind = metadata?.kind ?? inferFieldKind(field, sample, sampleSize);
  const dateStorage = kind === "date" ? metadata?.dateStorage ?? inferDateStorage(sample) : undefined;
  const source = resolveFieldSource(metadata?.source, inferFieldSource(sample));
  const applicableAtomTypes = [...sample.atomTypes.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([atomType]) => atomType);
  return {
    field,
    kind,
    label: metadata?.label ?? field,
    source,
    count: sample.values.length,
    sampleSize,
    numericCount: sample.numericCount,
    dateCount: sample.dateCount,
    uniqueValues: [...sample.unique.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .map(([value]) => value)
      .slice(0, 30),
    examples: sample.examples.slice(0, 5),
    dateStorage,
    applicableAtomTypes: applicableAtomTypes.length ? applicableAtomTypes : metadata?.applicableAtomTypes ?? [],
    applicabilityLabel: fieldApplicabilityLabel(applicableAtomTypes, sample, sampleSize),
    namespace: metadata?.namespace,
    ownerApp: metadata?.ownerApp,
    applicabilityScope: metadata?.applicabilityScope,
    stability: metadata?.stability ?? "sample",
    description: metadata?.description,
    applicableObjectTypes: metadata?.applicableObjectTypes ?? [],
    payloadPath: metadata?.payloadPath,
    legacyFlattened: metadata?.legacyFlattened
  };
}

function projectionPayloadLabel(option: PrismFieldCatalogOption): string {
  if (option.source !== "projection-payload" || !option.payloadPath) return "";
  const legacy = option.legacyFlattened ? " · 兼容扁平字段" : "";
  return ` · 载荷 ${option.payloadPath}${legacy}`;
}

function inferFieldSource(sample: FieldSample): PrismFieldSource {
  const sources = [...sample.sources.keys()];
  if (!sources.length) return "unknown";
  return sources.length === 1 ? sources[0] : "mixed";
}

function resolveFieldSource(metadataSource: PrismFieldSource | undefined, observedSource: PrismFieldSource): PrismFieldSource {
  if (!metadataSource) return observedSource;
  if (observedSource === "unknown") return metadataSource;
  if (observedSource === metadataSource) return metadataSource;
  return "mixed";
}

function fieldApplicabilityLabel(atomTypes: string[], sample: FieldSample, sampleSize: number): string {
  if (!sampleSize) return "适用: 待采样";
  if (sample.values.length >= sampleSize) return "适用: 全部样本";
  if (!atomTypes.length) return `适用: 部分样本 ${sample.values.length}/${sampleSize}`;
  return `适用: ${atomTypes.slice(0, 3).join(", ")} ${sample.values.length}/${sampleSize}`;
}

function inferFieldKind(field: string, sample: FieldSample, sampleSize: number): PrismFieldKind {
  const lower = field.toLowerCase();
  if (lower.endsWith("path") || lower.includes("path")) return "path";
  if (lower.includes("date") || lower.endsWith("at")) {
    if (!sample.values.length || sample.dateCount >= Math.max(1, Math.floor(sample.values.length * 0.6))) return "date";
  }
  if (sample.values.length && sample.numericCount >= Math.max(1, Math.floor(sample.values.length * 0.8))) return "number";
  if (sample.values.length && sample.booleanCount >= sample.values.length) return "boolean";
  if (sample.values.length && shouldTreatAsEnum(sample, sampleSize)) return "enum";
  return "text";
}

function shouldTreatAsEnum(sample: FieldSample, sampleSize: number): boolean {
  if (!sample.values.length) return false;
  const uniqueCount = sample.unique.size;
  return uniqueCount <= 12 && uniqueCount <= Math.max(3, Math.floor((sampleSize || sample.values.length) * 0.25));
}

function inferDateStorage(sample: FieldSample): PrismDateStorage {
  const first = sample.values.find((value) => value !== null && value !== undefined);
  return typeof first === "number" || (typeof first === "string" && /^\d{12,}$/.test(first.trim())) ? "timestamp" : "date-string";
}

function ensureField(rows: Map<string, FieldSample>, field: string): void {
  if (!rows.has(field)) rows.set(field, emptySample());
}

function pushField(rows: Map<string, FieldSample>, field: string, value: unknown, source: PrismFieldSource, atomType?: string): void {
  const row = rows.get(field) ?? emptySample();
  row.values.push(value);
  row.sources.set(source, (row.sources.get(source) ?? 0) + 1);
  if (atomType) row.atomTypes.set(atomType, (row.atomTypes.get(atomType) ?? 0) + 1);
  if (isNumericValue(value)) row.numericCount += 1;
  if (isDateValue(value)) row.dateCount += 1;
  if (typeof value === "boolean") row.booleanCount += 1;
  const normalized = String(value ?? "").trim();
  if (normalized) row.unique.set(normalized, (row.unique.get(normalized) ?? 0) + 1);
  if (normalized && row.examples.length < 5 && !row.examples.includes(normalized)) row.examples.push(normalized);
  rows.set(field, row);
}

function emptySample(): FieldSample {
  return { values: [], numericCount: 0, dateCount: 0, booleanCount: 0, unique: new Map(), examples: [], sources: new Map(), atomTypes: new Map() };
}

function isCatalogValue(value: unknown): boolean {
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}

function isNumericValue(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string" || !value.trim()) return false;
  return Number.isFinite(Number(value));
}

function isDateValue(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value) && value > 946684800000 && value < 4102444800000;
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return true;
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) && parsed > 946684800000 && parsed < 4102444800000;
}

function fieldPriority(field: string): number {
  const primary = PRIMARY_FIELDS.indexOf(field);
  if (primary >= 0) return primary;
  const secondary = SECONDARY_FIELDS.indexOf(field);
  if (secondary >= 0) return 20 + secondary;
  const internal = INTERNAL_FIELDS.indexOf(field);
  if (internal >= 0) return 1000 + internal;
  return 100;
}
