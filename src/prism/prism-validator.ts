import type { PrismDiagnosticV1, PrismSpecV1 } from "./prism-spec";
import { PRISM_SCHEMA_V1 } from "./prism-spec";

export class PrismValidationError extends Error {
  constructor(readonly diagnostics: PrismDiagnosticV1[]) {
    super(diagnostics.map((diagnostic) => diagnostic.message).join(" "));
    this.name = "PrismValidationError";
  }
}

export function validatePrismSpec(spec: PrismSpecV1): PrismDiagnosticV1[] {
  const diagnostics: PrismDiagnosticV1[] = [];
  if (spec.schema !== PRISM_SCHEMA_V1) {
    diagnostics.push(error("schema", `Unsupported Prism schema "${String(spec.schema)}".`));
  }
  if (spec.source.kind !== "atoms") {
    diagnostics.push(error("source", "Prism V1 only supports atom sources."));
  }
  if (spec.scope?.kind === "linked-to-target" && !spec.scope.target?.trim()) {
    diagnostics.push(error("scope-target", "linked-to-target scope requires a target."));
  }
  for (const facet of spec.facets ?? []) {
    if (!facet.include?.length && !facet.exclude?.length) {
      diagnostics.push(warning("facet-empty", `Facet "${facet.dimension}" has no include or exclude values.`));
    }
  }
  if (spec.transform.kind === "group" && !spec.transform.groupBy) {
    diagnostics.push(error("group-dimension", "Grouped Prism results require a groupBy dimension."));
  }
  if (spec.transform.kind === "records" && spec.transform.groupBy) {
    diagnostics.push(warning("records-group", "groupBy is ignored when transform kind is records."));
  }
  if (spec.measure.kind !== "count" && !spec.measure.field?.trim()) {
    diagnostics.push(error("measure-field", `${spec.measure.kind} measure requires valueField.`));
  }
  if ((spec.visual.kind === "heatmap" || spec.visual.kind === "line")
    && !(spec.transform.kind === "group" && spec.transform.groupBy === "day")) {
    diagnostics.push(error("time-visual-group", `${spec.visual.kind} requires groupBy: day.`));
  }
  if ((spec.visual.kind === "rank" || spec.visual.kind === "doughnut")
    && spec.transform.kind !== "group") {
    diagnostics.push(error("aggregate-visual-group", `${spec.visual.kind} requires grouped results.`));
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
