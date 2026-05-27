import type { AtomLinkRecord } from "../types";
import type {
  PrismConditionV1,
  PrismFacetFilterV1,
  PrismFilterOperatorV1,
  PrismLiteralV1,
  PrismSortV1,
  PrismSpecV1,
  PrismValueFilterV1
} from "./prism-spec";
import { PRISM_SCHEMA_V1 } from "./prism-spec";
import { assertValidPrismSpec } from "./prism-validator";

const LINK_ROLES = new Set<AtomLinkRecord["role"]>(["object", "wallet", "source", "unknown"]);
const OPERATORS = new Set<PrismFilterOperatorV1>([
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
const EVIDENCE_MODES = new Set(["none", "selected", "panel"]);
const SORT_BY = new Set(["value", "count", "label", "day", "recent"]);
const SORT_ORDERS = new Set(["asc", "desc"]);

export function parsePrismParams(params: Record<string, string>): PrismSpecV1 {
  const source = String(params.source ?? "atoms").trim().toLowerCase();
  if (source !== "atoms") throw new Error(`Unsupported Prism source "${source}".`);
  const facets = [
    parseFacet("tag", params.includeTags ?? params["facet.tag.include"], params.excludeTags ?? params["facet.tag.exclude"], params.match),
    parseFacet("link", params.includeLinks ?? params["facet.link.include"], params.excludeLinks ?? params["facet.link.exclude"], params.match, parseLinkRole(params.linkRole))
  ].filter((facet): facet is PrismFacetFilterV1 => !!facet);
  const filters = Object.entries(params)
    .filter(([key]) => /^filter(?:\.\d+)?$/i.test(key))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, value]) => parseValueFilter(value));
  const condition = parseCondition(params.condition, filters, params.conditionLogic);
  const groupBy = parseGroupBy(params.groupBy ?? params.transform);
  const measure = parseMeasure(params.measure);
  const spec: PrismSpecV1 = {
    schema: (params.schema?.trim() || PRISM_SCHEMA_V1) as PrismSpecV1["schema"],
    source: {
      kind: source,
      atomType: optionalText(params.atomType)
    },
    scope: parseScope(params),
    facets: facets.length ? facets : undefined,
    filters: condition ? undefined : filters.length ? filters : undefined,
    condition,
    transform: groupBy ? { kind: "group", groupBy, linkRole: parseLinkRole(params.linkRole) } : { kind: "records" },
    measure: {
      kind: measure,
      field: measure === "count" ? undefined : optionalText(params.valueField)
    },
    visual: {
      kind: parseVisual(params.visual),
      title: optionalText(params.title),
      evidence: parseEvidence(params.evidence)
    },
    sort: parseSort(params),
    limit: parseLimit(params.limit)
  };
  assertValidPrismSpec(spec);
  return spec;
}

export function serializePrismBlock(spec: PrismSpecV1): string {
  assertValidPrismSpec(spec);
  const lines = [
    "```atom-view",
    "type: prism",
    `schema: ${spec.schema}`,
    `source: ${spec.source.kind}`
  ];
  if (spec.source.atomType) lines.push(`atomType: ${spec.source.atomType}`);
  if (spec.scope && spec.scope.kind !== "all") {
    lines.push(`scope: ${spec.scope.kind}`);
    if (spec.scope.target) lines.push(`target: ${spec.scope.target}`);
  }
  const tag = spec.facets?.find((facet) => facet.dimension === "tag");
  const link = spec.facets?.find((facet) => facet.dimension === "link");
  appendFacet(lines, "Tags", tag);
  appendFacet(lines, "Links", link);
  const match = tag?.match ?? link?.match;
  if (match && match !== "all") lines.push(`match: ${match}`);
  const linkRole = link?.linkRole ?? spec.transform.linkRole ?? spec.scope?.linkRole;
  if (linkRole) lines.push(`linkRole: ${linkRole}`);
  appendConditionLines(lines, spec);
  if (spec.transform.kind === "group" && spec.transform.groupBy) lines.push(`groupBy: ${spec.transform.groupBy}`);
  lines.push(`measure: ${spec.measure.kind}`);
  if (spec.measure.field) lines.push(`valueField: ${spec.measure.field}`);
  lines.push(`visual: ${spec.visual.kind}`);
  if (spec.visual.evidence) lines.push(`evidence: ${spec.visual.evidence}`);
  if (spec.sort) {
    lines.push(`sortBy: ${spec.sort.by}`);
    lines.push(`sortOrder: ${spec.sort.order}`);
    if (spec.sort.absolute !== undefined) lines.push(`sortAbs: ${String(spec.sort.absolute)}`);
  }
  if (spec.visual.title) lines.push(`title: ${spec.visual.title}`);
  if (spec.limit) lines.push(`limit: ${spec.limit}`);
  lines.push("```", "");
  return lines.join("\n");
}

export function prismSpecToParams(spec: PrismSpecV1): Record<string, string> {
  assertValidPrismSpec(spec);
  const params: Record<string, string> = {
    schema: spec.schema,
    source: spec.source.kind,
    measure: spec.measure.kind,
    visual: spec.visual.kind
  };
  if (spec.source.atomType) params.atomType = spec.source.atomType;
  if (spec.scope?.kind && spec.scope.kind !== "all") params.scope = spec.scope.kind;
  if (spec.scope?.target) params.target = spec.scope.target;
  const tag = spec.facets?.find((facet) => facet.dimension === "tag");
  const link = spec.facets?.find((facet) => facet.dimension === "link");
  appendFacetParams(params, "Tags", tag);
  appendFacetParams(params, "Links", link);
  const match = tag?.match ?? link?.match;
  if (match && match !== "all") params.match = match;
  const linkRole = link?.linkRole ?? spec.transform.linkRole ?? spec.scope?.linkRole;
  if (linkRole) params.linkRole = linkRole;
  appendConditionParams(params, spec);
  params.groupBy = spec.transform.kind === "group" && spec.transform.groupBy ? spec.transform.groupBy : "records";
  if (spec.measure.field) params.valueField = spec.measure.field;
  if (spec.visual.evidence) params.evidence = spec.visual.evidence;
  if (spec.sort) {
    params.sortBy = spec.sort.by;
    params.sortOrder = spec.sort.order;
    if (spec.sort.absolute !== undefined) params.sortAbs = String(spec.sort.absolute);
  }
  if (spec.visual.title) params.title = spec.visual.title;
  if (spec.limit) params.limit = String(spec.limit);
  return params;
}

function parseScope(params: Record<string, string>): PrismSpecV1["scope"] {
  const kind = (params.scope?.trim().toLowerCase() || "all") as NonNullable<PrismSpecV1["scope"]>["kind"];
  if (!["all", "current-file", "linked-to-current", "linked-to-target", "linked-to-supertag"].includes(kind)) {
    throw new Error(`Unsupported Prism scope "${String(params.scope)}".`);
  }
  return {
    kind,
    target: optionalText(params.target),
    linkRole: parseLinkRole(params.linkRole)
  };
}

function parseFacet(
  dimension: PrismFacetFilterV1["dimension"],
  include: string | undefined,
  exclude: string | undefined,
  match: string | undefined,
  linkRole?: AtomLinkRecord["role"]
): PrismFacetFilterV1 | undefined {
  const includes = splitValues(include);
  const excludes = splitValues(exclude);
  if (!includes.length && !excludes.length) return undefined;
  return {
    dimension,
    include: includes.length ? includes : undefined,
    exclude: excludes.length ? excludes : undefined,
    match: match?.trim().toLowerCase() === "any" ? "any" : "all",
    linkRole
  };
}

function appendFacet(lines: string[], suffix: string, facet: PrismFacetFilterV1 | undefined): void {
  if (facet?.include?.length) lines.push(`include${suffix}: ${facet.include.join(", ")}`);
  if (facet?.exclude?.length) lines.push(`exclude${suffix}: ${facet.exclude.join(", ")}`);
}

function appendFacetParams(params: Record<string, string>, suffix: string, facet: PrismFacetFilterV1 | undefined): void {
  if (facet?.include?.length) params[`include${suffix}`] = facet.include.join(", ");
  if (facet?.exclude?.length) params[`exclude${suffix}`] = facet.exclude.join(", ");
}

function parseGroupBy(value: string | undefined): PrismSpecV1["transform"]["groupBy"] {
  const text = String(value ?? "").replace(/^group-by-/i, "").trim().toLowerCase();
  if (!text || text === "records") return undefined;
  if (text === "day" || text === "tag" || text === "link") return text;
  throw new Error(`Unsupported Prism groupBy "${String(value)}".`);
}

function parseMeasure(value: string | undefined): PrismSpecV1["measure"]["kind"] {
  const text = String(value ?? "count").trim().toLowerCase();
  if (text === "count" || text === "sum" || text === "average") return text;
  throw new Error(`Unsupported Prism measure "${String(value)}".`);
}

function parseVisual(value: string | undefined): PrismSpecV1["visual"]["kind"] {
  const text = String(value ?? "list").trim().toLowerCase();
  if (["list", "timeline", "heatmap", "rank", "doughnut", "line"].includes(text)) {
    return text as PrismSpecV1["visual"]["kind"];
  }
  throw new Error(`Unsupported Prism visual "${String(value)}".`);
}

function parseEvidence(value: string | undefined): PrismSpecV1["visual"]["evidence"] {
  const text = optionalText(value)?.toLowerCase();
  if (!text) return undefined;
  if (!EVIDENCE_MODES.has(text)) throw new Error(`Unsupported Prism evidence mode "${text}".`);
  return text as PrismSpecV1["visual"]["evidence"];
}

function parseSort(params: Record<string, string>): PrismSortV1 | undefined {
  const by = optionalText(params.sortBy)?.toLowerCase();
  const order = optionalText(params.sortOrder)?.toLowerCase();
  const absolute = optionalText(params.sortAbs)?.toLowerCase();
  if (!by && !order && !absolute) return undefined;
  const normalizedBy = by ?? defaultSortBy(params.visual);
  const normalizedOrder = order ?? "desc";
  if (!SORT_BY.has(normalizedBy)) throw new Error(`Unsupported Prism sortBy "${normalizedBy}".`);
  if (!SORT_ORDERS.has(normalizedOrder)) throw new Error(`Unsupported Prism sortOrder "${normalizedOrder}".`);
  return {
    by: normalizedBy as PrismSortV1["by"],
    order: normalizedOrder as PrismSortV1["order"],
    absolute: absolute === undefined ? undefined : absolute === "true"
  };
}

function defaultSortBy(visual: string | undefined): PrismSortV1["by"] {
  const kind = String(visual ?? "").trim().toLowerCase();
  return kind === "heatmap" || kind === "line" ? "day" : kind === "list" || kind === "timeline" ? "recent" : "value";
}

function parseLimit(value: string | undefined): number | undefined {
  if (!value?.trim()) return undefined;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1) throw new Error("Prism limit must be a positive integer.");
  return limit;
}

function parseLinkRole(value: string | undefined): AtomLinkRecord["role"] | undefined {
  const normalized = optionalText(value) as AtomLinkRecord["role"] | undefined;
  if (!normalized) return undefined;
  if (!LINK_ROLES.has(normalized)) throw new Error(`Unsupported Prism linkRole "${normalized}".`);
  return normalized;
}

function parseValueFilter(value: string): PrismValueFilterV1 {
  const emptyMatch = value.match(/^([A-Za-z0-9_.-]+)\s*(isEmpty|isNotEmpty)\s*$/i);
  if (emptyMatch) {
    const operator = normalizeOperator(emptyMatch[2]);
    if (!OPERATORS.has(operator)) throw new Error(`Unsupported Prism filter operator "${emptyMatch[2]}".`);
    return { field: emptyMatch[1], operator, value: null };
  }
  const match = value.match(/^([A-Za-z0-9_.-]+)\s*(>=|<=|!=|=|>|<|contains|startsWith|isEmpty|isNotEmpty)\s*(.+)$/i);
  if (!match) throw new Error(`Invalid Prism filter "${value}".`);
  const operator = normalizeOperator(match[2]);
  if (!OPERATORS.has(operator)) throw new Error(`Unsupported Prism filter operator "${match[2]}".`);
  return { field: match[1], operator, value: operator === "isEmpty" || operator === "isNotEmpty" ? null : parseLiteral(match[3]) };
}

function serializeValueFilter(filter: PrismValueFilterV1): string {
  if (filter.operator === "isEmpty" || filter.operator === "isNotEmpty") return `${filter.field} ${filter.operator}`;
  const value = typeof filter.value === "string" ? JSON.stringify(filter.value) : String(filter.value);
  return `${filter.field} ${filter.operator} ${value}`;
}

function normalizeOperator(value: string): PrismFilterOperatorV1 {
  const lower = value.toLowerCase();
  if (lower === "startswith") return "startsWith";
  if (lower === "isempty") return "isEmpty";
  if (lower === "isnotempty") return "isNotEmpty";
  return value as PrismFilterOperatorV1;
}

function parseCondition(raw: string | undefined, filters: PrismValueFilterV1[], logic: string | undefined): PrismConditionV1 | undefined {
  const conditionText = optionalText(raw);
  if (conditionText) {
    try {
      return normalizeCondition(JSON.parse(conditionText) as PrismConditionV1);
    } catch (error) {
      throw new Error(`Invalid Prism condition JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const normalizedLogic = optionalText(logic)?.toLowerCase();
  if (!filters.length || !normalizedLogic || normalizedLogic === "and") return undefined;
  if (normalizedLogic !== "or") throw new Error(`Unsupported Prism conditionLogic "${String(logic)}".`);
  return {
    kind: "group",
    logic: "or",
    children: filters.map((filter) => ({ kind: "rule", ...filter }))
  };
}

function normalizeCondition(condition: PrismConditionV1): PrismConditionV1 {
  if (condition.kind === "rule") {
    return {
      kind: "rule",
      field: condition.field,
      operator: condition.operator,
      value: condition.value
    };
  }
  return {
    kind: "group",
    logic: condition.logic === "or" ? "or" : "and",
    children: condition.children.map(normalizeCondition)
  };
}

function appendConditionLines(lines: string[], spec: PrismSpecV1): void {
  const flat = spec.condition ? flattenConditionGroup(spec.condition) : null;
  const filters = flat?.filters ?? spec.filters ?? [];
  if (flat?.logic === "or") lines.push("conditionLogic: or");
  if (flat) {
    for (const [index, filter] of filters.entries()) lines.push(`filter.${index + 1}: ${serializeValueFilter(filter)}`);
    return;
  }
  if (spec.condition) {
    lines.push(`condition: ${JSON.stringify(spec.condition)}`);
    return;
  }
  for (const [index, filter] of filters.entries()) lines.push(`filter.${index + 1}: ${serializeValueFilter(filter)}`);
}

function appendConditionParams(params: Record<string, string>, spec: PrismSpecV1): void {
  const flat = spec.condition ? flattenConditionGroup(spec.condition) : null;
  const filters = flat?.filters ?? spec.filters ?? [];
  if (flat?.logic === "or") params.conditionLogic = "or";
  if (flat) {
    for (const [index, filter] of filters.entries()) params[`filter.${index + 1}`] = serializeValueFilter(filter);
    return;
  }
  if (spec.condition) {
    params.condition = JSON.stringify(spec.condition);
    return;
  }
  for (const [index, filter] of filters.entries()) params[`filter.${index + 1}`] = serializeValueFilter(filter);
}

function flattenConditionGroup(condition: PrismConditionV1): { logic: "and" | "or"; filters: PrismValueFilterV1[] } | null {
  if (condition.kind !== "group") return null;
  const filters: PrismValueFilterV1[] = [];
  for (const child of condition.children) {
    if (child.kind !== "rule") return null;
    filters.push({ field: child.field, operator: child.operator, value: child.value });
  }
  return { logic: condition.logic, filters };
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

function splitValues(value: string | undefined): string[] {
  return String(value ?? "").split(/[,，、|\n]/).map((item) => item.trim()).filter(Boolean);
}

function optionalText(value: string | undefined): string | undefined {
  const text = String(value ?? "").trim();
  return text || undefined;
}
