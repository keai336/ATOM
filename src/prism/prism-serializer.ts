import type { AtomLinkRecord } from "../types";
import type {
  PrismFacetFilterV1,
  PrismFilterOperatorV1,
  PrismLiteralV1,
  PrismSpecV1,
  PrismValueFilterV1
} from "./prism-spec";
import { PRISM_SCHEMA_V1 } from "./prism-spec";
import { assertValidPrismSpec } from "./prism-validator";

const LINK_ROLES = new Set<AtomLinkRecord["role"]>(["object", "wallet", "source", "unknown"]);
const OPERATORS = new Set<PrismFilterOperatorV1>(["=", "!=", ">", "<", ">=", "<=", "contains", "startsWith"]);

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
    filters: filters.length ? filters : undefined,
    transform: groupBy ? { kind: "group", groupBy, linkRole: parseLinkRole(params.linkRole) } : { kind: "records" },
    measure: {
      kind: measure,
      field: measure === "count" ? undefined : optionalText(params.valueField)
    },
    visual: {
      kind: parseVisual(params.visual),
      title: optionalText(params.title)
    },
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
  for (const [index, filter] of (spec.filters ?? []).entries()) {
    lines.push(`filter.${index + 1}: ${serializeValueFilter(filter)}`);
  }
  if (spec.transform.kind === "group" && spec.transform.groupBy) lines.push(`groupBy: ${spec.transform.groupBy}`);
  lines.push(`measure: ${spec.measure.kind}`);
  if (spec.measure.field) lines.push(`valueField: ${spec.measure.field}`);
  lines.push(`visual: ${spec.visual.kind}`);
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
  for (const [index, filter] of (spec.filters ?? []).entries()) {
    params[`filter.${index + 1}`] = serializeValueFilter(filter);
  }
  params.groupBy = spec.transform.kind === "group" && spec.transform.groupBy ? spec.transform.groupBy : "records";
  if (spec.measure.field) params.valueField = spec.measure.field;
  if (spec.visual.title) params.title = spec.visual.title;
  if (spec.limit) params.limit = String(spec.limit);
  return params;
}

function parseScope(params: Record<string, string>): PrismSpecV1["scope"] {
  const kind = (params.scope?.trim().toLowerCase() || "all") as NonNullable<PrismSpecV1["scope"]>["kind"];
  if (!["all", "current-file", "linked-to-current", "linked-to-target"].includes(kind)) {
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
  const match = value.match(/^([A-Za-z0-9_.-]+)\s*(>=|<=|!=|=|>|<|contains|startsWith)\s*(.+)$/i);
  if (!match) throw new Error(`Invalid Prism filter "${value}".`);
  const operator = match[2].toLowerCase() === "startswith" ? "startsWith" : match[2] as PrismFilterOperatorV1;
  if (!OPERATORS.has(operator)) throw new Error(`Unsupported Prism filter operator "${match[2]}".`);
  return { field: match[1], operator, value: parseLiteral(match[3]) };
}

function serializeValueFilter(filter: PrismValueFilterV1): string {
  const value = typeof filter.value === "string" ? JSON.stringify(filter.value) : String(filter.value);
  return `${filter.field} ${filter.operator} ${value}`;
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
