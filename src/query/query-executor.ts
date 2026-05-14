import type { IndexStore } from "../index/index-store";
import type { AtomRecord, ExtensionRecord, ObjectRecord, ProjectionRecord } from "../types";
import type { QueryOperator, QuerySource, QuerySpec } from "./query-parser";

export type QueryRecord = AtomRecord | ObjectRecord | ExtensionRecord | ProjectionRecord;

export interface QueryResult {
  kind: "lifeos.query";
  source: QuerySource;
  items: QueryRecord[];
  columns: string[];
  generatedAt: number;
}

export async function executeQuery(store: IndexStore, spec: QuerySpec, now = Date.now()): Promise<QueryResult> {
  const allItems = await querySource(store, spec.from);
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

async function querySource(store: IndexStore, source: QuerySource): Promise<QueryRecord[]> {
  switch (source) {
    case "atoms":
      return store.queryAtoms({});
    case "objects":
      return store.queryObjects({});
    case "extensions":
      return store.queryExtensions({});
    case "projections":
      return store.queryProjections({});
  }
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
