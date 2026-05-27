import type { PrismDiagnosticV1, PrismSpecV1 } from "./prism-spec";
import { PRISM_SCHEMA_V1 } from "./prism-spec";

const SCOPE_KINDS = new Set(["all", "current-file", "linked-to-current", "linked-to-target", "linked-to-supertag"]);
const LINK_ROLES = new Set(["object", "wallet", "source", "unknown"]);
const FACET_DIMENSIONS = new Set(["tag", "link"]);
const FACET_MATCHES = new Set(["any", "all"]);
const TRANSFORM_KINDS = new Set(["records", "group"]);
const GROUP_DIMENSIONS = new Set(["day", "tag", "link"]);
const MEASURE_KINDS = new Set(["count", "sum", "average"]);
const VISUAL_KINDS = new Set(["list", "timeline", "heatmap", "rank", "doughnut", "line"]);
const FILTER_OPERATORS = new Set(["=", "!=", ">", "<", ">=", "<=", "contains", "startsWith", "isEmpty", "isNotEmpty"]);
const CONDITION_KINDS = new Set(["rule", "group"]);
const CONDITION_LOGICS = new Set(["and", "or"]);
const EVIDENCE_MODES = new Set(["none", "selected", "panel"]);
const SORT_BY = new Set(["value", "count", "label", "day", "recent"]);
const SORT_ORDERS = new Set(["asc", "desc"]);

export class PrismValidationError extends Error {
  constructor(readonly diagnostics: PrismDiagnosticV1[]) {
    super(diagnostics.map((diagnostic) => diagnostic.message).join(" "));
    this.name = "PrismValidationError";
  }
}

export function validatePrismSpec(spec: PrismSpecV1): PrismDiagnosticV1[] {
  const diagnostics: PrismDiagnosticV1[] = [];
  if (!spec || typeof spec !== "object") return [error("spec", "Prism specification must be an object.")];
  if (spec.schema !== PRISM_SCHEMA_V1) {
    diagnostics.push(error("schema", `Unsupported Prism schema "${String(spec.schema)}".`));
  }
  if (!spec.source || typeof spec.source !== "object") {
    diagnostics.push(error("source", "Prism source is required."));
  } else if (spec.source.kind !== "atoms") {
    diagnostics.push(error("source", "Prism V1 only supports atom sources."));
  }
  if (spec.scope && !SCOPE_KINDS.has(String(spec.scope.kind))) {
    diagnostics.push(error("scope", `Unsupported Prism scope "${String(spec.scope.kind)}".`));
  }
  if (spec.scope?.kind === "linked-to-target" && !spec.scope.target?.trim()) {
    diagnostics.push(error("scope-target", "linked-to-target scope requires a target."));
  }
  if (spec.scope?.kind === "linked-to-supertag" && !spec.scope.target?.trim()) {
    diagnostics.push(error("scope-target", "linked-to-supertag scope requires a target supertag or object type."));
  }
  if (spec.scope?.linkRole && !LINK_ROLES.has(String(spec.scope.linkRole))) {
    diagnostics.push(error("scope-role", `Unsupported Prism linkRole "${String(spec.scope.linkRole)}".`));
  }
  const facets = Array.isArray(spec.facets) ? spec.facets : [];
  if (spec.facets !== undefined && !Array.isArray(spec.facets)) {
    diagnostics.push(error("facets", "Prism facets must be an array."));
  }
  for (const facet of facets) {
    if (!facet || typeof facet !== "object") {
      diagnostics.push(error("facet", "Each Prism facet must be an object."));
      continue;
    }
    if (!FACET_DIMENSIONS.has(String(facet.dimension))) {
      diagnostics.push(error("facet-dimension", `Unsupported Prism facet dimension "${String(facet.dimension)}".`));
    }
    if (facet.match && !FACET_MATCHES.has(String(facet.match))) {
      diagnostics.push(error("facet-match", `Unsupported Prism facet match "${String(facet.match)}".`));
    }
    if (facet.linkRole && !LINK_ROLES.has(String(facet.linkRole))) {
      diagnostics.push(error("facet-role", `Unsupported Prism linkRole "${String(facet.linkRole)}".`));
    }
    if (!facet.include?.length && !facet.exclude?.length) {
      diagnostics.push(warning("facet-empty", `Facet "${facet.dimension}" has no include or exclude values.`));
    }
  }
  if (!spec.transform || typeof spec.transform !== "object") {
    diagnostics.push(error("transform", "Prism transform is required."));
  } else if (!TRANSFORM_KINDS.has(String(spec.transform.kind))) {
    diagnostics.push(error("transform", `Unsupported Prism transform "${String(spec.transform.kind)}".`));
  } else if (spec.transform.kind === "group" && !spec.transform.groupBy) {
    diagnostics.push(error("group-dimension", "Grouped Prism results require a groupBy dimension."));
  }
  if (spec.transform?.groupBy && !GROUP_DIMENSIONS.has(String(spec.transform.groupBy))) {
    diagnostics.push(error("group-dimension", `Unsupported Prism groupBy "${String(spec.transform.groupBy)}".`));
  }
  if (spec.transform?.linkRole && !LINK_ROLES.has(String(spec.transform.linkRole))) {
    diagnostics.push(error("transform-role", `Unsupported Prism linkRole "${String(spec.transform.linkRole)}".`));
  }
  if (spec.transform?.kind === "records" && spec.transform.groupBy) {
    diagnostics.push(warning("records-group", "groupBy is ignored when transform kind is records."));
  }
  if (!spec.measure || typeof spec.measure !== "object") {
    diagnostics.push(error("measure", "Prism measure is required."));
  } else if (!MEASURE_KINDS.has(String(spec.measure.kind))) {
    diagnostics.push(error("measure", `Unsupported Prism measure "${String(spec.measure.kind)}".`));
  } else if (spec.measure.kind !== "count" && !spec.measure.field?.trim()) {
    diagnostics.push(error("measure-field", `${spec.measure.kind} measure requires valueField.`));
  }
  if (!spec.visual || typeof spec.visual !== "object") {
    diagnostics.push(error("visual", "Prism visual is required."));
  } else if (!VISUAL_KINDS.has(String(spec.visual.kind))) {
    diagnostics.push(error("visual", `Unsupported Prism visual "${String(spec.visual.kind)}".`));
  } else if ((spec.visual.kind === "heatmap" || spec.visual.kind === "line")
    && !(spec.transform?.kind === "group" && spec.transform.groupBy === "day")) {
    diagnostics.push(error("time-visual-group", `${spec.visual.kind} requires groupBy: day.`));
  }
  if (spec.visual?.evidence && !EVIDENCE_MODES.has(String(spec.visual.evidence))) {
    diagnostics.push(error("visual-evidence", `Unsupported Prism evidence mode "${String(spec.visual.evidence)}".`));
  }
  if ((spec.visual?.kind === "rank" || spec.visual?.kind === "doughnut")
    && spec.transform?.kind !== "group") {
    diagnostics.push(error("aggregate-visual-group", `${spec.visual.kind} requires grouped results.`));
  }
  const filters = Array.isArray(spec.filters) ? spec.filters : [];
  if (spec.filters !== undefined && !Array.isArray(spec.filters)) {
    diagnostics.push(error("filters", "Prism filters must be an array."));
  }
  for (const filter of filters) {
    if (!filter || typeof filter !== "object") {
      diagnostics.push(error("filter", "Each Prism filter must be an object."));
      continue;
    }
    if (!String(filter.field ?? "").trim()) diagnostics.push(error("filter-field", "Prism filters require a field."));
    if (!FILTER_OPERATORS.has(String(filter.operator))) {
      diagnostics.push(error("filter-operator", `Unsupported Prism filter operator "${String(filter.operator)}".`));
    }
  }
  if (spec.condition !== undefined) {
    validateCondition(spec.condition, diagnostics, "condition", 0);
  }
  if (spec.sort !== undefined) {
    if (!spec.sort || typeof spec.sort !== "object") {
      diagnostics.push(error("sort", "Prism sort must be an object."));
    } else {
      if (!SORT_BY.has(String(spec.sort.by))) {
        diagnostics.push(error("sort-by", `Unsupported Prism sort field "${String(spec.sort.by)}".`));
      }
      if (!SORT_ORDERS.has(String(spec.sort.order))) {
        diagnostics.push(error("sort-order", `Unsupported Prism sort order "${String(spec.sort.order)}".`));
      }
    }
  }
  if (spec.limit !== undefined && (!Number.isInteger(spec.limit) || spec.limit < 1)) {
    diagnostics.push(error("limit", "Prism limit must be a positive integer."));
  }
  return diagnostics;
}

export function assertValidPrismSpec(spec: PrismSpecV1): void {
  const diagnostics = validatePrismSpec(spec).filter((diagnostic) => diagnostic.severity === "error");
  if (diagnostics.length) throw new PrismValidationError(diagnostics);
}

function error(code: string, message: string): PrismDiagnosticV1 {
  return { severity: "error", code, message };
}

function warning(code: string, message: string): PrismDiagnosticV1 {
  return { severity: "warning", code, message };
}

function validateCondition(value: unknown, diagnostics: PrismDiagnosticV1[], path: string, depth: number): void {
  if (!value || typeof value !== "object") {
    diagnostics.push(error("condition", `${path} must be an object.`));
    return;
  }
  const condition = value as { kind?: unknown; logic?: unknown; children?: unknown; field?: unknown; operator?: unknown };
  if (!CONDITION_KINDS.has(String(condition.kind))) {
    diagnostics.push(error("condition-kind", `${path} has unsupported condition kind "${String(condition.kind)}".`));
    return;
  }
  if (condition.kind === "rule") {
    if (!String(condition.field ?? "").trim()) diagnostics.push(error("condition-field", `${path} rule requires a field.`));
    if (!FILTER_OPERATORS.has(String(condition.operator))) {
      diagnostics.push(error("condition-operator", `${path} rule has unsupported operator "${String(condition.operator)}".`));
    }
    return;
  }
  if (!CONDITION_LOGICS.has(String(condition.logic))) {
    diagnostics.push(error("condition-logic", `${path} group requires and/or logic.`));
  }
  if (!Array.isArray(condition.children)) {
    diagnostics.push(error("condition-children", `${path} group requires children.`));
    return;
  }
  if (depth >= 2) {
    diagnostics.push(error("condition-depth", `${path} exceeds the supported condition depth.`));
    return;
  }
  for (const [index, child] of condition.children.entries()) {
    validateCondition(child, diagnostics, `${path}.${index + 1}`, depth + 1);
  }
}
