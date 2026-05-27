import type { IndexStore } from "../index/index-store";
import {
  detectObjectIdentityConflicts,
  objectIdentityBasisLabel,
  objectIdentitySummary,
  resolveObjectIdentityMatches,
  type ObjectIdentityMatchBasis
} from "../core/object-identity";
import { semanticCompare, semanticNumeric } from "../core/semantic-operators";
import { readQueryField } from "../query/query-executor";
import {
  collectPrismFacetBuckets,
  filterPrismFacets,
  hydratePrismFacets,
  normalizeTarget,
  prismItemMatchesLink,
  prismItemMatchesLinkTargets,
  prismLinkMatchBasis,
  prismLinkMatchesTargets,
  prismLinkBucket,
  relevantLinks,
  targetCandidatesForValues
} from "./prism-facets";
import type { ObjectRecord } from "../types";
import type {
  PrismAggregateBucketV1,
  PrismConditionV1,
  PrismDiagnosticV1,
  PrismExecutionResultV1,
  PrismFacetedAtomV1,
  PrismFilterOperatorV1,
  PrismLiteralV1,
  PrismRecordTraceV1,
  PrismSampleV1,
  PrismSpecV1,
  PrismTraceReasonV1,
  PrismTraceStageV1,
  PrismValueFilterV1
} from "./prism-spec";
import { validatePrismSpec } from "./prism-validator";

export interface PrismExecutionOptionsV1 {
  currentPath?: string;
  sampleSize?: number;
  traceSampleSize?: number;
}

type AggregateBucketAccumulator = { label: string; items: PrismFacetedAtomV1[]; itemIds: Set<string> };
type LinkedSupertagScopeTargets = { target: string; objects: ObjectRecord[]; targets: Set<string> };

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
  const objects = await store.queryObjects({});
  const objectTargets = linkedSupertagTargets(objects, spec, runtimeDiagnostics);
  appendObjectIdentityDiagnostics(objects, spec, runtimeDiagnostics, objectTargets);
  const scoped = scopeItems(selected, spec, options, runtimeDiagnostics, objectTargets);
  const facetBuckets = collectPrismFacetBuckets(scoped);
  const faceted = filterPrismFacets(scoped, spec.facets);
  const valueFiltered = filterValueItems(faceted, spec.filters);
  const conditionFiltered = filterConditionItems(valueFiltered, spec.condition);
  const filtered = sortRecords(conditionFiltered, spec);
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
      diagnostics: runtimeDiagnostics,
      recordTraces: buildRecordTraces(selected, scoped, faceted, valueFiltered, conditionFiltered, filtered, spec, options, objectTargets)
    }
  };
}

function scopeItems(
  items: PrismFacetedAtomV1[],
  spec: PrismSpecV1,
  options: PrismExecutionOptionsV1,
  diagnostics: PrismDiagnosticV1[],
  linkedObjectTargets?: LinkedSupertagScopeTargets
): PrismFacetedAtomV1[] {
  const scope = spec.scope?.kind ?? "all";
  if (scope === "all") return items;
  if (scope === "linked-to-supertag") {
    if (!linkedObjectTargets) return [];
    return items.filter((item) => prismItemMatchesLinkTargets(item, linkedObjectTargets.targets));
  }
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

function linkedSupertagTargets(
  objects: ObjectRecord[],
  spec: PrismSpecV1,
  diagnostics: PrismDiagnosticV1[]
): LinkedSupertagScopeTargets | undefined {
  if (spec.scope?.kind !== "linked-to-supertag") return undefined;
  const target = spec.scope.target?.trim();
  if (!target) {
    diagnostics.push({
      severity: "error",
      code: "scope-target",
      message: "linked-to-supertag scope requires a target supertag or object type."
    });
    return undefined;
  }
  const matched = objects.filter((object) => objectMatchesSupertagScope(object, target));
  if (!matched.length) {
    diagnostics.push({
      severity: "warning",
      code: "scope-supertag-empty",
      message: `No linked objects matched supertag or object type "${target}".`
    });
  }
  return {
    target,
    objects: matched,
    targets: targetCandidatesForValues(matched.flatMap(objectLinkTargetValues))
  };
}

function appendObjectIdentityDiagnostics(
  objects: ObjectRecord[],
  spec: PrismSpecV1,
  diagnostics: PrismDiagnosticV1[],
  linkedObjectTargets?: LinkedSupertagScopeTargets
): void {
  if (linkedObjectTargets?.objects.length) {
    for (const conflict of detectObjectIdentityConflicts(linkedObjectTargets.objects).slice(0, 6)) {
      diagnostics.push({
        severity: "warning",
        code: `object-identity-${conflict.kind}`,
        message: `对象身份可能冲突：${objectConflictLabel(conflict.kind)} "${conflict.value}" 命中 ${conflict.objects.length} 个对象：${conflict.objects.map(objectIdentitySummary).join("；")}`
      });
    }
  }

  for (const target of explicitObjectTargets(spec)) {
    const matches = resolveObjectIdentityMatches(objects, target);
    if (matches.length > 1) {
      diagnostics.push({
        severity: "warning",
        code: "object-identity-ambiguous-target",
        message: `链接目标 "${target}" 匹配 ${matches.length} 个对象：${matches.map((match) => `${objectIdentitySummary(match.object)} · 依据=${objectIdentityBasisLabel(match.basis)}`).join("；")}`
      });
    }
  }
}

function explicitObjectTargets(spec: PrismSpecV1): string[] {
  const values: string[] = [];
  if (spec.scope?.kind === "linked-to-target" && spec.scope.target) values.push(spec.scope.target);
  for (const facet of spec.facets ?? []) {
    if (facet.dimension !== "link") continue;
    values.push(...(facet.include ?? []), ...(facet.exclude ?? []));
  }
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function objectConflictLabel(kind: "duplicate-basename" | "duplicate-alias" | "duplicate-supertag-name"): string {
  if (kind === "duplicate-basename") return "重复文件名";
  if (kind === "duplicate-alias") return "重复别名";
  return "同对象类型重名";
}

function objectMatchesSupertagScope(object: ObjectRecord, target: string): boolean {
  const targets = targetCandidatesForValues([target]);
  return [object.supertag, object.objectType]
    .filter(Boolean)
    .some((value) => targets.has(normalizeTarget(value)));
}

function objectLinkTargetValues(object: ObjectRecord): string[] {
  return [
    object.sourcePath,
    object.name,
    ...object.aliases
  ].filter(Boolean);
}

function filterValueItems(items: PrismFacetedAtomV1[], filters: PrismValueFilterV1[] = []): PrismFacetedAtomV1[] {
  return items.filter((item) => filters.every((filter) => semanticCompare(readQueryField(item, filter.field), filter.operator, filter.value, { field: filter.field })));
}

function filterConditionItems(items: PrismFacetedAtomV1[], condition: PrismConditionV1 | undefined): PrismFacetedAtomV1[] {
  if (!condition) return items;
  return items.filter((item) => matchesCondition(item, condition));
}

function buildRecordTraces(
  selected: PrismFacetedAtomV1[],
  scoped: PrismFacetedAtomV1[],
  faceted: PrismFacetedAtomV1[],
  valueFiltered: PrismFacetedAtomV1[],
  conditionFiltered: PrismFacetedAtomV1[],
  filtered: PrismFacetedAtomV1[],
  spec: PrismSpecV1,
  options: PrismExecutionOptionsV1,
  linkedObjectTargets?: LinkedSupertagScopeTargets
): PrismRecordTraceV1[] {
  const traceSize = Math.max(1, Math.min(options.traceSampleSize ?? 8, 24));
  const scopedIds = idSet(scoped);
  const facetedIds = idSet(faceted);
  const valueFilteredIds = idSet(valueFiltered);
  const conditionFilteredIds = idSet(conditionFiltered);
  const filteredIds = idSet(filtered);
  const selectedRecords: PrismFacetedAtomV1[] = [];
  const push = (items: PrismFacetedAtomV1[], limit: number) => {
    for (const item of items) {
      if (selectedRecords.length >= traceSize || selectedRecords.some((record) => record.atomId === item.atomId)) continue;
      selectedRecords.push(item);
      if (selectedRecords.length >= limit) break;
    }
  };

  push(filtered, Math.ceil(traceSize / 2));
  push(scoped.filter((item) => !filteredIds.has(item.atomId)), Math.ceil(traceSize * 0.75));
  push(selected.filter((item) => !scopedIds.has(item.atomId)), traceSize);
  push(selected, traceSize);

  return selectedRecords.slice(0, traceSize).map((item) => {
    const excludedAt = excludedStage(item, scopedIds, facetedIds, valueFilteredIds, conditionFilteredIds, filteredIds);
    return {
      atomId: item.atomId,
      sourcePath: item.sourcePath,
      line: item.line,
      displayText: item.displayText,
      included: filteredIds.has(item.atomId),
      excludedAt,
      scope: traceScopeReason(item, spec, options, linkedObjectTargets, scopedIds.has(item.atomId)),
      provenance: traceParserProvenance(item),
      facets: traceFacetReasons(item, spec),
      filters: traceValueFilterReasons(item, spec.filters),
      conditions: traceConditionReasons(item, spec.condition)
    };
  });
}

function excludedStage(
  item: PrismFacetedAtomV1,
  scopedIds: Set<string>,
  facetedIds: Set<string>,
  valueFilteredIds: Set<string>,
  conditionFilteredIds: Set<string>,
  filteredIds: Set<string>
): PrismTraceStageV1 | undefined {
  if (filteredIds.has(item.atomId)) return undefined;
  if (!scopedIds.has(item.atomId)) return "scope";
  if (!facetedIds.has(item.atomId)) return "facet";
  if (!valueFilteredIds.has(item.atomId)) return "filter";
  if (!conditionFilteredIds.has(item.atomId)) return "condition";
  return undefined;
}

function traceScopeReason(
  item: PrismFacetedAtomV1,
  spec: PrismSpecV1,
  options: PrismExecutionOptionsV1,
  linkedObjectTargets: LinkedSupertagScopeTargets | undefined,
  matched: boolean
): PrismTraceReasonV1 {
  const scope = spec.scope?.kind ?? "all";
  if (scope === "all") return traceReason("scope", "matched", "全部记录", "未启用关联范围裁剪");
  if (scope === "current-file") {
    const target = spec.scope?.target || options.currentPath || "";
    return traceReason(
      "scope",
      matched ? "matched" : "excluded",
      "当前文件",
      matched ? `sourcePath = ${item.sourcePath}` : `sourcePath = ${item.sourcePath}，目标 = ${target || "未提供"}`,
      { target }
    );
  }
  if (scope === "linked-to-supertag") {
    const linkedMatches = linkedObjectTargets ? matchingLinkedSupertagObjects(item, linkedObjectTargets) : [];
    return traceReason(
      "scope",
      matched ? "matched" : "excluded",
      `链接到 ${linkedObjectTargets?.target ?? spec.scope?.target ?? "某类"} 对象`,
      linkedMatches.length
        ? linkedMatches.map((row) => `${row.link.label} (${row.link.role}，依据=${objectIdentityBasisLabel(row.basis)}) -> ${row.object.name || row.object.sourcePath} <${row.object.sourcePath}> · ${row.object.supertag}/${row.object.objectType}${row.link.objectCandidateCount && row.link.objectCandidateCount > 1 ? ` · 候选${row.link.objectCandidateCount}个` : ""}`).join("；")
        : "没有直接链接到匹配该 supertag/objectType 的对象",
      { target: linkedObjectTargets?.target ?? spec.scope?.target, matchBasis: linkedMatches[0]?.basis, objectCandidateCount: linkedMatches[0]?.link.objectCandidateCount, objectPath: linkedMatches[0]?.object.sourcePath }
    );
  }
  const target = scope === "linked-to-target" ? spec.scope?.target : options.currentPath;
  const links = target ? matchingLinks(item, target, spec.scope?.linkRole) : [];
  const targets = target ? targetCandidatesForValues([target]) : new Set<string>();
  const firstBasis = links[0] ? prismLinkMatchBasis(links[0], targets) : undefined;
  return traceReason(
    "scope",
    matched ? "matched" : "excluded",
    scope === "linked-to-current" ? "链接到当前文件" : "链接到指定页面",
    links.length ? formatLinks(links, targets) : `没有直接链接到 ${target || "目标未提供"}`,
    { target, role: spec.scope?.linkRole, matchBasis: firstBasis, objectCandidateCount: links[0]?.objectCandidateCount, objectPath: links[0]?.objectSourcePath }
  );
}

function traceFacetReasons(item: PrismFacetedAtomV1, spec: PrismSpecV1): PrismTraceReasonV1[] {
  const facets = spec.facets ?? [];
  if (!facets.length) return [];
  return facets.map((facet) => {
    const include = facet.include ?? [];
    const exclude = facet.exclude ?? [];
    const includeMatches = include.filter((value) => facetValueMatches(item, facet.dimension, value, facet.linkRole));
    const excludeMatches = exclude.filter((value) => facetValueMatches(item, facet.dimension, value, facet.linkRole));
    const includeOk = !include.length || (facet.match === "any" ? includeMatches.length > 0 : includeMatches.length === include.length);
    const excludeOk = excludeMatches.length === 0;
    const status = includeOk && excludeOk ? "matched" : "excluded";
    const label = facet.dimension === "tag" ? "标签条件" : "链接条件";
    const detail = [
      include.length ? `包含 ${include.map((value) => formatFacetValue(facet.dimension, value)).join(", ")}；命中 ${includeMatches.map((value) => formatFacetValue(facet.dimension, value)).join(", ") || "无"}` : "",
      exclude.length ? `排除 ${exclude.map((value) => formatFacetValue(facet.dimension, value)).join(", ")}；命中 ${excludeMatches.map((value) => formatFacetValue(facet.dimension, value)).join(", ") || "无"}` : "",
      facet.linkRole ? `角色 ${facet.linkRole}` : ""
    ].filter(Boolean).join("；");
    return traceReason("facet", status, label, detail || "未设置具体 facet 条件", { role: facet.linkRole });
  });
}

function traceValueFilterReasons(item: PrismFacetedAtomV1, filters: PrismValueFilterV1[] = []): PrismTraceReasonV1[] {
  return filters.map((filter) => traceRuleReason(item, filter.field, filter.operator, filter.value, "filter"));
}

function traceConditionReasons(item: PrismFacetedAtomV1, condition: PrismConditionV1 | undefined): PrismTraceReasonV1[] {
  if (!condition) return [];
  if (condition.kind === "rule") return [traceRuleReason(item, condition.field, condition.operator, condition.value, "condition")];
  const childReasons = condition.children.flatMap((child) => traceConditionReasons(item, child));
  const groupMatched = condition.logic === "or"
    ? childReasons.some((reason) => reason.status === "matched")
    : childReasons.every((reason) => reason.status === "matched");
  return [
    traceReason("condition", groupMatched ? "matched" : "excluded", `条件组 ${condition.logic.toUpperCase()}`, `${childReasons.filter((reason) => reason.status === "matched").length}/${childReasons.length} 条规则通过`),
    ...childReasons
  ];
}

function traceParserProvenance(item: PrismFacetedAtomV1): PrismTraceReasonV1[] {
  const reasons: PrismTraceReasonV1[] = [
    traceReason("provenance", "matched", `atomType = ${item.atomType}`, atomTypeProvenanceDetail(item))
  ];
  const dateDetail = dateProvenanceDetail(item);
  if (dateDetail) reasons.push(traceReason("provenance", "matched", "日期来源", dateDetail, { field: "occurredAt", actual: toTraceLiteral(item.occurredAt) }));
  const amountDetail = amountProvenanceDetail(item);
  if (amountDetail) reasons.push(traceReason("provenance", "matched", "金额来源", amountDetail, { field: "amount", actual: toTraceLiteral(readQueryField(item, "amount")) }));
  const linkRoleDetail = linkRoleProvenanceDetail(item);
  if (linkRoleDetail) reasons.push(traceReason("provenance", "matched", "链接角色来源", linkRoleDetail));
  return reasons;
}

function atomTypeProvenanceDetail(item: PrismFacetedAtomV1): string {
  const raw = item.rawText ?? item.text ?? "";
  if (item.atomType === "bill") {
    if (hasJournalTag(raw)) return "命中 #记账 标签，parser 将该原子解释为 bill";
    if (/\bBILL\s*:/i.test(raw)) return "命中 BILL 协议，parser 将该原子解释为 bill";
    if (readQueryField(item, "amount") !== undefined) return "命中金额值，parser 将该原子解释为 bill";
    return "parser 输出 atomType=bill";
  }
  if (item.atomType === "event") {
    if (readQueryField(item, "time") !== undefined || readQueryField(item, "emotion") !== undefined) return "命中事件数值，parser 将该原子解释为 event";
    if (item.facetLinks.length) return "命中对象链接或继承链接，parser 将该原子解释为 event";
    return "parser 输出 atomType=event";
  }
  return `parser registry 输出 atomType=${item.atomType}`;
}

function dateProvenanceDetail(item: PrismFacetedAtomV1): string | null {
  if (!item.occurredAt) return null;
  const raw = item.rawText ?? item.text ?? "";
  const billDate = readQueryField(item, "billDate");
  if (item.atomType === "bill" && billDate) return `来自 billDate/BILL 协议 ${String(billDate).slice(0, 10)}`;
  const inline = raw.match(/(?:^|\s)@(\d{4}[-/]?\d{2}[-/]?\d{2}|\d{8})\b/);
  if (inline) return `来自内联日期 @${inline[1]}`;
  const pathDate = item.sourcePath.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (pathDate) return `来自来源路径日期 ${pathDate[1]}`;
  return "来自 frontmatter created/billingDate 或 parser 日期回退";
}

function amountProvenanceDetail(item: PrismFacetedAtomV1): string | null {
  if (item.atomType !== "bill") return null;
  const amount = readQueryField(item, "amount");
  if (amount === undefined || amount === null || amount === "") return null;
  const raw = item.rawText ?? item.text ?? "";
  if (/[+-]?\d+(?:\.\d+)?\s*(?:元|CNY|RMB)/i.test(raw)) return `来自行内金额信号 ${formatLiteral(toTraceLiteral(amount))}`;
  if (String(raw).includes(String(amount))) return `来自原子数值行或行内数字 ${formatLiteral(toTraceLiteral(amount))}`;
  return `来自 atom value.amount ${formatLiteral(toTraceLiteral(amount))}`;
}

function linkRoleProvenanceDetail(item: PrismFacetedAtomV1): string | null {
  if (!item.facetLinks.length) return null;
  return item.facetLinks.slice(0, 4).map((link) => {
    const label = `[[${link.label}]]`;
    if (link.role === "source") return `${label}: SOURCE 前缀 -> source`;
    if (link.role === "wallet") return `${label}: bill 第一普通链接 -> wallet`;
    if (item.atomType === "bill" && link.objectType === "wallet") {
      return `${label}: 目标是钱包对象但 role=${link.role}，可能受链接顺序影响`;
    }
    return `${label}: 普通对象链接 -> ${link.role}`;
  }).join("；");
}

function traceRuleReason(
  item: PrismFacetedAtomV1,
  field: string,
  operator: PrismFilterOperatorV1,
  expected: PrismLiteralV1,
  stage: "filter" | "condition"
): PrismTraceReasonV1 {
  const actual = readQueryField(item, field);
  const matched = semanticCompare(actual, operator, expected, { field });
  return traceReason(stage, matched ? "matched" : "excluded", `${field} ${operator} ${formatLiteral(expected)}`, `实际值 ${formatLiteral(toTraceLiteral(actual))}`, {
    field,
    operator,
    actual: toTraceLiteral(actual),
    expected
  });
}

function facetValueMatches(item: PrismFacetedAtomV1, dimension: "tag" | "link", value: string, role?: PrismFacetedAtomV1["facetLinks"][number]["role"]): boolean {
  if (dimension === "tag") return item.facetTags.some((tag) => normalized(tag.replace(/^#/, "")) === normalized(value.replace(/^#/, "")));
  return prismItemMatchesLink(item, value, role);
}

function matchingLinks(item: PrismFacetedAtomV1, value: string, role?: PrismFacetedAtomV1["facetLinks"][number]["role"]): PrismFacetedAtomV1["facetLinks"] {
  const targets = targetCandidatesForValues([value]);
  return relevantLinks(item, role).filter((link) => prismLinkMatchesTargets(link, targets));
}

function matchingLinkedSupertagObjects(item: PrismFacetedAtomV1, scopeTargets: LinkedSupertagScopeTargets): Array<{ link: PrismFacetedAtomV1["facetLinks"][number]; object: ObjectRecord; basis: ObjectIdentityMatchBasis | undefined }> {
  const result: Array<{ link: PrismFacetedAtomV1["facetLinks"][number]; object: ObjectRecord; basis: ObjectIdentityMatchBasis | undefined }> = [];
  for (const link of relevantLinks(item)) {
    if (!prismLinkMatchesTargets(link, scopeTargets.targets)) continue;
    const object = scopeTargets.objects.find((candidate) => prismLinkMatchesTargets(link, targetCandidatesForValues(objectLinkTargetValues(candidate))));
    if (object) result.push({ link, object, basis: link.objectMatchBasis ?? prismLinkMatchBasis(link, targetCandidatesForValues(objectLinkTargetValues(object))) });
  }
  return result;
}

function traceReason(stage: PrismTraceStageV1, status: PrismTraceReasonV1["status"], label: string, detail?: string, extra: Partial<PrismTraceReasonV1> = {}): PrismTraceReasonV1 {
  return { stage, status, label, detail, ...extra };
}

function idSet(items: PrismFacetedAtomV1[]): Set<string> {
  return new Set(items.map((item) => item.atomId));
}

function formatFacetValue(dimension: "tag" | "link", value: string): string {
  return dimension === "tag" ? `#${value.replace(/^#/, "")}` : `[[${value}]]`;
}

function formatLinks(links: PrismFacetedAtomV1["facetLinks"], targets?: Set<string>): string {
  return links.map((link) => {
    const basis = targets ? prismLinkMatchBasis(link, targets) : link.objectMatchBasis;
    const identity = link.objectSourcePath ? ` -> ${link.objectSourcePath}${link.supertag || link.objectType ? ` · ${[link.supertag, link.objectType].filter(Boolean).join("/")}` : ""}` : "";
    const ambiguity = link.objectCandidateCount && link.objectCandidateCount > 1 ? ` · 候选${link.objectCandidateCount}个` : "";
    return `${link.label} (${link.role}，依据=${objectIdentityBasisLabel(basis)})${identity}${ambiguity}`;
  }).join("；");
}

function formatLiteral(value: PrismLiteralV1): string {
  if (value === null) return "null";
  if (typeof value === "string") return value;
  return String(value);
}

function toTraceLiteral(value: unknown): PrismLiteralV1 {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function hasJournalTag(value: string): boolean {
  return /(^|\s)#记账(?=$|\s|#)/.test(value);
}

function createAggregateBuckets(items: PrismFacetedAtomV1[], spec: PrismSpecV1): PrismAggregateBucketV1[] {
  if (spec.transform.kind !== "group" || !spec.transform.groupBy) return [];
  const dimension = spec.transform.groupBy;
  const buckets = new Map<string, AggregateBucketAccumulator>();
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
  const values = items.map((item) => semanticNumeric(readQueryField(item, spec.measure.field ?? ""))).filter(Number.isFinite);
  if (!values.length) return 0;
  const total = values.reduce((sum, value) => sum + value, 0);
  return spec.measure.kind === "average" ? total / values.length : total;
}

function matchesCondition(item: PrismFacetedAtomV1, condition: PrismConditionV1): boolean {
  if (condition.kind === "rule") {
    return semanticCompare(readQueryField(item, condition.field), condition.operator, condition.value, { field: condition.field });
  }
  const children = condition.children.filter(Boolean);
  if (!children.length) return true;
  return condition.logic === "or"
    ? children.some((child) => matchesCondition(item, child))
    : children.every((child) => matchesCondition(item, child));
}

function pushAggregate(
  buckets: Map<string, AggregateBucketAccumulator>,
  key: string,
  label: string,
  item: PrismFacetedAtomV1
): void {
  const bucket = buckets.get(key) ?? { label, items: [], itemIds: new Set<string>() };
  if (!bucket.itemIds.has(item.atomId)) {
    bucket.itemIds.add(item.atomId);
    bucket.items.push(item);
  }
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
    const value = semanticNumeric(readQueryField(item, spec.measure.field ?? "amount"));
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

function normalized(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}
