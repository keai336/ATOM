import type { ObjectIdentityMatchBasis } from "../core/object-identity";
import type { AtomLinkRecord, AtomRecord } from "../types";

export const PRISM_SCHEMA_V1 = "prism@1" as const;

export type PrismSourceKindV1 = "atoms";
export type PrismScopeKindV1 = "all" | "current-file" | "linked-to-current" | "linked-to-target" | "linked-to-supertag";
export type PrismFacetDimensionV1 = "tag" | "link";
export type PrismFacetMatchV1 = "any" | "all";
export type PrismGroupDimensionV1 = "day" | "tag" | "link";
export type PrismMeasureKindV1 = "count" | "sum" | "average";
export type PrismVisualKindV1 = "list" | "timeline" | "heatmap" | "rank" | "doughnut" | "line";
export type PrismFilterOperatorV1 =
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
export type PrismLiteralV1 = string | number | boolean | null;
export type PrismConditionLogicV1 = "and" | "or";
export type PrismEvidenceModeV1 = "none" | "selected" | "panel";
export type PrismSortByV1 = "value" | "count" | "label" | "day" | "recent";
export type PrismSortOrderV1 = "asc" | "desc";

export interface PrismSourceV1 {
  kind: PrismSourceKindV1;
  atomType?: string;
}

export interface PrismScopeV1 {
  kind: PrismScopeKindV1;
  target?: string;
  linkRole?: AtomLinkRecord["role"];
}

export interface PrismFacetFilterV1 {
  dimension: PrismFacetDimensionV1;
  include?: string[];
  exclude?: string[];
  match?: PrismFacetMatchV1;
  linkRole?: AtomLinkRecord["role"];
}

export interface PrismValueFilterV1 {
  field: string;
  operator: PrismFilterOperatorV1;
  value: PrismLiteralV1;
}

export interface PrismConditionRuleV1 {
  kind: "rule";
  field: string;
  operator: PrismFilterOperatorV1;
  value: PrismLiteralV1;
}

export interface PrismConditionGroupV1 {
  kind: "group";
  logic: PrismConditionLogicV1;
  children: PrismConditionV1[];
}

export type PrismConditionV1 = PrismConditionRuleV1 | PrismConditionGroupV1;

export interface PrismTransformV1 {
  kind: "records" | "group";
  groupBy?: PrismGroupDimensionV1;
  linkRole?: AtomLinkRecord["role"];
}

export interface PrismMeasureV1 {
  kind: PrismMeasureKindV1;
  field?: string;
}

export interface PrismVisualV1 {
  kind: PrismVisualKindV1;
  title?: string;
  evidence?: PrismEvidenceModeV1;
}

export interface PrismSortV1 {
  by: PrismSortByV1;
  order: PrismSortOrderV1;
  absolute?: boolean;
}

export interface PrismSpecV1 {
  schema: typeof PRISM_SCHEMA_V1;
  source: PrismSourceV1;
  scope?: PrismScopeV1;
  facets?: PrismFacetFilterV1[];
  filters?: PrismValueFilterV1[];
  condition?: PrismConditionV1;
  transform: PrismTransformV1;
  measure: PrismMeasureV1;
  visual: PrismVisualV1;
  sort?: PrismSortV1;
  limit?: number;
}

export interface PrismLinkFacetV1 {
  key: string;
  label: string;
  targetPath: string;
  targetName: string;
  alias?: string;
  role: AtomLinkRecord["role"];
  objectId?: string;
  objectSourcePath?: string;
  objectType?: string;
  supertag?: string;
  objectMatchBasis?: ObjectIdentityMatchBasis;
  objectCandidateCount?: number;
}

export interface PrismFacetedAtomV1 extends AtomRecord {
  facetTags: string[];
  facetLinks: PrismLinkFacetV1[];
}

export interface PrismFacetBucketV1 {
  dimension: PrismFacetDimensionV1;
  key: string;
  label: string;
  count: number;
  items: PrismFacetedAtomV1[];
}

export interface PrismAggregateBucketV1 {
  dimension: PrismGroupDimensionV1;
  key: string;
  label: string;
  count: number;
  value: number;
  items: PrismFacetedAtomV1[];
}

export interface PrismDiagnosticV1 {
  severity: "error" | "warning";
  code: string;
  message: string;
}

export type PrismTraceStageV1 = "scope" | "provenance" | "facet" | "filter" | "condition";
export type PrismTraceStatusV1 = "matched" | "excluded" | "skipped";

export interface PrismTraceReasonV1 {
  stage: PrismTraceStageV1;
  status: PrismTraceStatusV1;
  label: string;
  detail?: string;
  field?: string;
  operator?: PrismFilterOperatorV1;
  actual?: PrismLiteralV1;
  expected?: PrismLiteralV1;
  target?: string;
  role?: AtomLinkRecord["role"];
  matchBasis?: ObjectIdentityMatchBasis;
  objectCandidateCount?: number;
  objectPath?: string;
}

export interface PrismRecordTraceV1 {
  atomId: string;
  sourcePath: string;
  line?: number;
  displayText: string;
  included: boolean;
  excludedAt?: PrismTraceStageV1;
  scope: PrismTraceReasonV1;
  provenance: PrismTraceReasonV1[];
  facets: PrismTraceReasonV1[];
  filters: PrismTraceReasonV1[];
  conditions: PrismTraceReasonV1[];
}

export interface PrismSampleV1 {
  count: number;
  records: PrismFacetedAtomV1[];
  excluded?: number;
}

export interface PrismExecutionTraceV1 {
  selected: PrismSampleV1;
  scoped: PrismSampleV1;
  filtered: PrismSampleV1;
  facetBuckets: PrismFacetBucketV1[];
  transformed: PrismAggregateBucketV1[];
  diagnostics: PrismDiagnosticV1[];
  recordTraces: PrismRecordTraceV1[];
}

export interface PrismExecutionResultV1 {
  spec: PrismSpecV1;
  records: PrismFacetedAtomV1[];
  buckets: PrismAggregateBucketV1[];
  facetBuckets: PrismFacetBucketV1[];
  trace: PrismExecutionTraceV1;
}
