import type { IndexStore } from "../index/index-store";
import type { AtomRecord, ExtensionRecord, ObjectRecord, ProjectionRecord } from "../types";
import type { QueryOperator, QuerySource, QuerySpec } from "./query-parser";

export type QueryRecord = AtomRecord | ObjectRecord | ExtensionRecord | ProjectionRecord;
type AtomQuery = NonNullable<Parameters<IndexStore["queryAtoms"]>[0]>;
type ObjectQuery = NonNullable<Parameters<IndexStore["queryObjects"]>[0]>;
type ExtensionQuery = NonNullable<Parameters<IndexStore["queryExtensions"]>[0]>;
type ProjectionQuery = NonNullable<Parameters<IndexStore["queryProjections"]>[0]>;
type QueryPushdown = {
  atoms?: AtomQuery;
  objects?: ObjectQuery;
  extensions?: ExtensionQuery;
  projections?: ProjectionQuery;
};

export interface QueryResult {
  kind: "lifeos.query";
  source: QuerySource;
  items: QueryRecord[];
  columns: string[];
  generatedAt: number;
}

export async function executeQuery(store: IndexStore, spec: QuerySpec, now = Date.now()): Promise<QueryResult> {
  const allItems = await querySource(store, spec.from, buildPushdownQuery(spec));
  const filtered = allItems.filter((item) => spec.where.every((clause) => compareValues(readQueryField(item, clause.field), clause.operator, clause.value)));
  const sorted = spec.sort ? [...filtered].sort((left, right) => compareForSort(readQueryField(left, spec.sort!.field), readQueryField(right, spec.sort!.field), spec.sort!.direction)) : filtered;
  const items = spec.limit ? sorted.slice(0, spec.limit) : sorted;
  return { kind: "lifeos.query", source: spec.from, items, columns: spec.columns, generatedAt: now };
}

export function queryRows(result: QueryResult): Record<string, unknown>[] {
  return result.items.map((item) => {
    const row: Record<string, unknown> = {};
    for (const column of result.columns) row[column] = readQueryField(item, column);
    return row;
  });
}

export function readQueryField(record: QueryRecord, field: string): unknown {
  const direct = readPath(record as unknown as Record<string, unknown>, field);
  if (direct !== undefined) return direct;
  for (const bucket of ["value", "payload", "props"] as const) {
    const nested = (record as unknown as Record<string, unknown>)[bucket];
    if (nested && typeof nested === "object") {
      const value = readPath(nested as Record<string, unknown>, field);
      if (value !== undefined) return value;
    }
  }
  return undefined;
}

async function querySource(store: IndexStore, source: QuerySource, pushdown: QueryPushdown = {}): Promise<QueryRecord[]> {
  switch (source) {
    case "atoms":
      return store.queryAtoms(pushdown.atoms ?? {});
    case "objects":
      return store.queryObjects(pushdown.objects ?? {});
    case "extensions":
      return store.queryExtensions(pushdown.extensions ?? {});
    case "projections":
      return store.queryProjections(pushdown.projections ?? {});
  }
  throw new Error(`Unsupported query source ${source}`);
}

function buildPushdownQuery(spec: QuerySpec): QueryPushdown {
  const pushdown: QueryPushdown = {};
  for (const clause of spec.where) {
    if (clause.operator !== "=") continue;
    if (spec.from === "atoms") {
      const query = (pushdown.atoms ??= {});
      assignAtomPushdown(query, clause.field, clause.value);
      continue;
    }
    if (spec.from === "objects") {
      const query = (pushdown.objects ??= {});
      assignObjectPushdown(query, clause.field, clause.value);
      continue;
    }
    if (spec.from === "extensions") {
      const query = (pushdown.extensions ??= {});
      assignExtensionPushdown(query, clause.field, clause.value);
      continue;
    }
    if (spec.from === "projections") {
      const query = (pushdown.projections ??= {});
      assignProjectionPushdown(query, clause.field, clause.value);
    }
  }
  for (const clause of spec.where) {
    if (spec.from === "atoms" && clause.field === "occurredAt" && typeof clause.value === "number") {
      const query = (pushdown.atoms ??= {});
      if (clause.operator === ">") query.occurredAfter = Math.max(Number(query.occurredAfter ?? Number.NEGATIVE_INFINITY), clause.value + 1);
      if (clause.operator === ">=") query.occurredAfter = Math.max(Number(query.occurredAfter ?? Number.NEGATIVE_INFINITY), clause.value);
      if (clause.operator === "<") query.occurredBefore = Math.min(Number(query.occurredBefore ?? Number.POSITIVE_INFINITY), clause.value - 1);
      if (clause.operator === "<=") query.occurredBefore = Math.min(Number(query.occurredBefore ?? Number.POSITIVE_INFINITY), clause.value);
    }
  }
  return pushdown;
}

function assignAtomPushdown(query: AtomQuery, field: string, value: unknown): void {
  if (field === "atomType") query.atomType = String(value);
  if (field === "sourcePath") query.sourcePath = String(value);
  if (field === "atomId") query.atomIds = [String(value)];
}

function assignObjectPushdown(query: ObjectQuery, field: string, value: unknown): void {
  if (field === "objectType") query.objectType = String(value);
  if (field === "sourcePath") query.sourcePath = String(value);
  if (field === "supertag") query.supertag = String(value);
  if (field === "objectId") query.objectIds = [String(value)];
}

function assignExtensionPushdown(query: ExtensionQuery, field: string, value: unknown): void {
  if (field === "ownerType") query.ownerType = String(value) as ExtensionQuery["ownerType"];
  if (field === "ownerId") {
    query.ownerId = String(value);
    query.ownerIds = [String(value)];
  }
  if (field === "sourcePath") query.sourcePath = String(value);
  if (field === "namespace") query.namespace = String(value);
  if (field === "version") query.version = String(value);
}

function assignProjectionPushdown(query: ProjectionQuery, field: string, value: unknown): void {
  if (field === "namespace") query.namespace = String(value);
  if (field === "key") query.key = String(value);
  if (field === "ownerId") query.ownerId = String(value);
  if (field === "dirty") query.dirty = Boolean(value);
}

function readPath(record: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, record);
}

function compareValues(left: unknown, operator: QueryOperator, right: unknown): boolean {
  switch (operator) {
    case "=":
      return normalizeComparable(left) === normalizeComparable(right);
    case "!=":
      return normalizeComparable(left) !== normalizeComparable(right);
    case ">":
      return numeric(left) > numeric(right);
    case "<":
      return numeric(left) < numeric(right);
    case ">=":
      return numeric(left) >= numeric(right);
    case "<=":
      return numeric(left) <= numeric(right);
    case "contains":
      return String(left ?? "").toLowerCase().includes(String(right ?? "").toLowerCase());
    case "startsWith":
      return String(left ?? "").toLowerCase().startsWith(String(right ?? "").toLowerCase());
  }
  return false;
}

function compareForSort(left: unknown, right: unknown, direction: "asc" | "desc"): number {
  const leftNumber = numeric(left);
  const rightNumber = numeric(right);
  const result = Number.isFinite(leftNumber) && Number.isFinite(rightNumber)
    ? leftNumber - rightNumber
    : String(left ?? "").localeCompare(String(right ?? ""), "zh-CN");
  return direction === "asc" ? result : -result;
}

function numeric(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim()) return Number(value);
  return Number.NaN;
}

function normalizeComparable(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).toLowerCase();
}
