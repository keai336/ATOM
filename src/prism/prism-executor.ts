import type { IndexStore } from "../index/index-store";
import { readQueryField } from "../query/query-executor";
import {
  collectPrismFacetBuckets,
  filterPrismFacets,
  hydratePrismFacets,
  normalizeTarget,
  prismItemMatchesLink,
  prismLinkBucket
} from "./prism-facets";
import type {
  PrismAggregateBucketV1,
  PrismConditionV1,
  PrismDiagnosticV1,
  PrismExecutionResultV1,
  PrismFacetedAtomV1,
  PrismFilterOperatorV1,
  PrismLiteralV1,
  PrismSampleV1,
  PrismSpecV1,
  PrismValueFilterV1
} from "./prism-spec";
import { validatePrismSpec } from "./prism-validator";

export interface PrismExecutionOptionsV1 {
  currentPath?: string;
  sampleSize?: number;
}

export async function executePrism(
  store: IndexStore,
  spec: PrismSpecV1,
  options: PrismExecutionOptionsV1 = {}
): Promise<PrismExecutionResultV1> {
  const validation = validatePrismSpec(spec);
  const errors = validation.filter((diagnostic) => diagnostic.severity === "error");
  if (errors.length) throw new Error(errors.map((diagnostic) => diagnostic.message).join(" "));

  const raw = await store.queryAtoms({ atomType: spec.source.atomType });
  const selected = sortRecent(await hydratePrismFacets(store, raw));
  const runtimeDiagnostics = [...validation];
  const scoped = scopeItems(selected, spec, options, runtimeDiagnostics);
  const facetBuckets = collectPrismFacetBuckets(scoped);
  const filtered = sortRecords(
    filterConditionItems(filterValueItems(filterPrismFacets(scoped, spec.facets), spec.filters), spec.condition),
    spec
  );
  const buckets = createAggregateBuckets(filtered, spec);
  const records = spec.transform.kind === "records" && spec.limit ? filtered.slice(0, spec.limit) : filtered;
  return {
    spec,
    records,
    buckets: spec.limit && spec.transform.kind === "group" ? buckets.slice(0, spec.limit) : buckets,
    facetBuckets,
    trace: {
      selected: sample(selected, options.sampleSize),
      scoped: sample(scoped, options.sampleSize, selected.length - scoped.length),
      filtered: sample(filtered, options.sampleSize, scoped.length - filtered.length),
      facetBuckets,
      transformed: buckets,
      diagnostics: runtimeDiagnostics
    }
  };
}

function scopeItems(
  items: PrismFacetedAtomV1[],
  spec: PrismSpecV1,
  options: PrismExecutionOptionsV1,
  diagnostics: PrismDiagnosticV1[]
): PrismFacetedAtomV1[] {
  const scope = spec.scope?.kind ?? "all";
  if (scope === "all") return items;
  const target = scope === "linked-to-target" ? spec.scope?.target : options.currentPath;
  if (!target?.trim()) {
    diagnostics.push({
      severity: "error",
      code: "scope-context",
      message: `${scope} scope requires an active or explicit target path.`
    });
    return [];
  }
  if (scope === "current-file") {
    const current = normalizeTarget(target);
    return items.filter((item) => normalizeTarget(item.sourcePath) === current);
  }
  return items.filter((item) => prismItemMatchesLink(item, target, spec.scope?.linkRole));
}

function filterValueItems(items: PrismFacetedAtomV1[], filters: PrismValueFilterV1[] = []): PrismFacetedAtomV1[] {
  return items.filter((item) => filters.every((filter) => compareValue(readQueryField(item, filter.field), filter.operator, filter.value)));
}

function filterConditionItems(items: PrismFacetedAtomV1[], condition: PrismConditionV1 | undefined): PrismFacetedAtomV1[] {
  if (!condition) return items;
  return items.filter((item) => matchesCondition(item, condition));
}

function createAggregateBuckets(items: PrismFacetedAtomV1[], spec: PrismSpecV1): PrismAggregateBucketV1[] {
  if (spec.transform.kind !== "group" || !spec.transform.groupBy) return [];
  const dimension = spec.transform.groupBy;
  const buckets = new Map<string, { label: string; items: PrismFacetedAtomV1[] }>();
  for (const item of items) {
    if (dimension === "day") {
      const day = dayKey(item.occurredAt);
      if (day) pushAggregate(buckets, day, day, item);
      continue;
    }
    if (dimension === "tag") {
      if (!item.facetTags.length) pushAggregate(buckets, "__untagged__", "无标签", item);
      for (const tag of item.facetTags) pushAggregate(buckets, tag.toLowerCase(), tag, item);
      continue;
    }
    const links = prismLinkBucket(item, spec.transform.linkRole);
    if (!links.length) pushAggregate(buckets, "__unlinked__", "无链接", item);
    for (const link of links) pushAggregate(buckets, link.key, link.label, item);
  }
  const rows = [...buckets.entries()].map(([key, bucket]) => ({
    dimension,
    key,
    label: bucket.label,
    count: bucket.items.length,
    value: measureItems(bucket.items, spec),
    items: bucket.items
  }));
  return sortBuckets(rows, spec);
}

function sortBuckets(rows: PrismAggregateBucketV1[], spec: PrismSpecV1): PrismAggregateBucketV1[] {
  const sort = spec.sort;
  const by = sort?.by ?? (spec.transform.kind === "group" && spec.transform.groupBy === "day" ? "day" : "value");
  const order = sort?.order ?? (by === "day" || by === "label" ? "asc" : "desc");
  const absolute = sort?.absolute ?? by === "value";
  const direction = order === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => {
    const compared = compareSortValues(bucketSortValue(left, by, absolute), bucketSortValue(right, by, absolute));
    return compared * direction || right.count - left.count || left.label.localeCompare(right.label, "zh-CN");
  });
}

function sortRecords(items: PrismFacetedAtomV1[], spec: PrismSpecV1): PrismFacetedAtomV1[] {
  const sort = spec.sort;
  if (!sort || sort.by === "recent") return sortRecent(items);
  const direction = sort.order === "asc" ? 1 : -1;
  return [...items].sort((left, right) => {
    const compared = compareSortValues(recordSortValue(left, sort.by, spec, sort.absolute), recordSortValue(right, sort.by, spec, sort.absolute));
    return compared * direction || Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0) || String(left.atomId).localeCompare(String(right.atomId));
  });
}

function measureItems(items: PrismFacetedAtomV1[], spec: PrismSpecV1): number {
  if (spec.measure.kind === "count") return items.length;
  const values = items.map((item) => numeric(readQueryField(item, spec.measure.field ?? ""))).filter(Number.isFinite);
  if (!values.length) return 0;
  const total = values.reduce((sum, value) => sum + value, 0);
  return spec.measure.kind === "average" ? total / values.length : total;
}

function compareValue(actual: unknown, operator: PrismFilterOperatorV1, expected: PrismLiteralV1): boolean {
  switch (operator) {
    case "=":
      return normalized(actual) === normalized(expected);
    case "!=":
      return normalized(actual) !== normalized(expected);
    case ">":
      return numeric(actual) > numeric(expected);
    case "<":
      return numeric(actual) < numeric(expected);
    case ">=":
      return numeric(actual) >= numeric(expected);
    case "<=":
      return numeric(actual) <= numeric(expected);
    case "contains":
      return String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
    case "startsWith":
      return String(actual ?? "").toLowerCase().startsWith(String(expected ?? "").toLowerCase());
  }
}

function matchesCondition(item: PrismFacetedAtomV1, condition: PrismConditionV1): boolean {
  if (condition.kind === "rule") {
    return compareValue(readQueryField(item, condition.field), condition.operator, condition.value);
  }
  const children = condition.children.filter(Boolean);
  if (!children.length) return true;
  return condition.logic === "or"
    ? children.some((child) => matchesCondition(item, child))
    : children.every((child) => matchesCondition(item, child));
}

function pushAggregate(
  buckets: Map<string, { label: string; items: PrismFacetedAtomV1[] }>,
  key: string,
  label: string,
  item: PrismFacetedAtomV1
): void {
  const bucket = buckets.get(key) ?? { label, items: [] };
  if (!bucket.items.some((current) => current.atomId === item.atomId)) bucket.items.push(item);
  buckets.set(key, bucket);
}

function sample(items: PrismFacetedAtomV1[], size = 6, excluded?: number): PrismSampleV1 {
  return { count: items.length, records: items.slice(0, size), excluded };
}

function sortRecent(items: PrismFacetedAtomV1[]): PrismFacetedAtomV1[] {
  return [...items].sort((left, right) => Number(right.occurredAt ?? 0) - Number(left.occurredAt ?? 0) || String(left.atomId).localeCompare(String(right.atomId)));
}

function dayKey(value: number | undefined): string {
  if (!value || !Number.isFinite(value)) return "";
  return new Date(value).toISOString().slice(0, 10);
}

function bucketSortValue(bucket: PrismAggregateBucketV1, by: string, absolute = false): string | number {
  if (by === "count") return bucket.count;
  if (by === "label") return bucket.label;
  if (by === "day") return bucket.key;
  const value = by === "value" ? bucket.value : bucket.value;
  return absolute ? Math.abs(value) : value;
}

function recordSortValue(item: PrismFacetedAtomV1, by: string, spec: PrismSpecV1, absolute = false): string | number {
  if (by === "count") return 1;
  if (by === "label") return item.displayText;
  if (by === "day") return item.occurredAt ? dayKey(item.occurredAt) : "";
  if (by === "value") {
    const value = numeric(readQueryField(item, spec.measure.field ?? "amount"));
    return absolute ? Math.abs(value) : value;
  }
  return Number(item.occurredAt ?? 0);
}

function compareSortValues(left: string | number, right: string | number): number {
  if (typeof left === "number" && typeof right === "number") {
    const safeLeft = Number.isFinite(left) ? left : Number.NEGATIVE_INFINITY;
    const safeRight = Number.isFinite(right) ? right : Number.NEGATIVE_INFINITY;
    return safeLeft - safeRight;
  }
  return String(left ?? "").localeCompare(String(right ?? ""), "zh-CN");
}

function numeric(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : Number.NaN;
}

function normalized(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}
