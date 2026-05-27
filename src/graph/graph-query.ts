import { objectBasename, objectIdentityLabel, resolveAtomLinkObjectIdentity, resolveObjectIdentityMatches } from "../core/object-identity";
import type { ContractOwnedRelation, ContractRelationEndpointSpec } from "../contracts/application-contracts";
import type { IndexStore } from "../index/index-store";
import type { AtomLinkRecord, AtomRecord, ObjectRecord, SourceFileRecord } from "../types";

export const GRAPH_QUERY_SCHEMA_V1 = "graph-query@1" as const;

export type GraphQuerySchemaV1 = typeof GRAPH_QUERY_SCHEMA_V1;
export type GraphQueryNodeKindV1 = "atom" | "object" | "source" | "external";
export type GraphQueryEdgeTypeV1 = "atom-object-link" | "object-object-relation" | "source-evidence" | "app-owned-relation";
export type GraphQueryDirectionV1 = "outgoing" | "incoming" | "both";
export type GraphQueryOutputKindV1 = "atoms" | "objects" | "sources" | "subgraph";
export type GraphQueryEdgeSourceV1 = "parser" | "contract" | "projection" | "app" | "script";

export interface GraphQueryStartV1 {
  kind: "atom" | "object" | "source" | "selection";
  target?: string;
  atomIds?: string[];
  objectIds?: string[];
  sourcePaths?: string[];
}

export interface GraphQueryTraversalEdgeSpecV1 {
  type: GraphQueryEdgeTypeV1;
  roles?: string[];
  namespace?: string;
  relation?: string;
}

export interface GraphQueryObjectFilterV1 {
  objectTypes?: string[];
  supertags?: string[];
}

export interface GraphQueryTraversalV1 {
  direction?: GraphQueryDirectionV1;
  depth?: number;
  edges: GraphQueryTraversalEdgeSpecV1[];
  objectFilter?: GraphQueryObjectFilterV1;
}

export interface GraphQueryBudgetV1 {
  maxDepth?: number;
  maxNodes?: number;
  maxEdges?: number;
  timeoutMs?: number;
}

export interface GraphQueryOutputV1 {
  kind: GraphQueryOutputKindV1;
  distinct?: boolean;
  includeTrace?: boolean;
}

export interface GraphQuerySpecV1 {
  schema: GraphQuerySchemaV1;
  start: GraphQueryStartV1;
  traversal: GraphQueryTraversalV1;
  budget: GraphQueryBudgetV1;
  output: GraphQueryOutputV1;
}

export interface GraphQueryNodeV1 {
  id: string;
  kind: GraphQueryNodeKindV1;
  label: string;
  atomId?: string;
  objectId?: string;
  sourcePath?: string;
  target?: string;
  objectType?: string;
  supertag?: string;
}

export interface GraphQueryEdgeV1 {
  id: string;
  type: GraphQueryEdgeTypeV1;
  from: string;
  to: string;
  source: GraphQueryEdgeSourceV1;
  role?: string;
  namespace?: string;
  relation?: string;
  basis?: string;
  label?: string;
  linkId?: string;
}

export interface GraphQueryTraceStepV1 {
  depth: number;
  from: GraphQueryNodeV1;
  to: GraphQueryNodeV1;
  edge: GraphQueryEdgeV1;
  direction: Exclude<GraphQueryDirectionV1, "both">;
  label: string;
}

export interface GraphQueryTraceCarrierV1 {
  graphNodeId: string;
  graphTrace?: GraphQueryTraceStepV1[];
}

export type GraphQueryAtomRecordV1 = AtomRecord & GraphQueryTraceCarrierV1;
export type GraphQueryObjectRecordV1 = ObjectRecord & GraphQueryTraceCarrierV1;
export type GraphQuerySourceRecordV1 = SourceFileRecord & GraphQueryTraceCarrierV1;
export type GraphQueryNodeRecordV1 = GraphQueryNodeV1 & GraphQueryTraceCarrierV1;
export type GraphQueryOutputRecordV1 =
  | GraphQueryAtomRecordV1
  | GraphQueryObjectRecordV1
  | GraphQuerySourceRecordV1
  | GraphQueryNodeRecordV1;

export interface GraphQueryDiagnosticsV1 {
  truncated: boolean;
  truncationReasons: string[];
  visitedNodes: number;
  visitedEdges: number;
  scannedEdges: number;
  maxDepth: number;
  elapsedMs: number;
  warnings: string[];
}

export interface GraphQueryResultV1 {
  kind: "lifeos.graph-query";
  schema: GraphQuerySchemaV1;
  spec: GraphQuerySpecV1;
  records: GraphQueryOutputRecordV1[];
  nodes: GraphQueryNodeV1[];
  edges: GraphQueryEdgeV1[];
  diagnostics: GraphQueryDiagnosticsV1;
}

export interface GraphQueryExecutionOptions {
  relations?: ContractOwnedRelation[];
}

interface GraphRuntimeContext {
  nodes: Map<string, GraphQueryNodeV1>;
  edges: GraphQueryEdgeV1[];
  atomsByNode: Map<string, AtomRecord>;
  objectsByNode: Map<string, ObjectRecord>;
  sourcesByNode: Map<string, SourceFileRecord>;
  objects: ObjectRecord[];
}

interface NormalizedBudget {
  maxDepth: number;
  maxNodes: number;
  maxEdges: number;
  timeoutMs: number;
}

interface TraversalState {
  nodeId: string;
  depth: number;
}

const DEFAULT_BUDGET: Required<GraphQueryBudgetV1> = {
  maxDepth: 2,
  maxNodes: 500,
  maxEdges: 2000,
  timeoutMs: 50
};

const HARD_BUDGET: Required<GraphQueryBudgetV1> = {
  maxDepth: 3,
  maxNodes: 5000,
  maxEdges: 20000,
  timeoutMs: 250
};

export async function executeGraphQuery(store: IndexStore, spec: GraphQuerySpecV1, options: GraphQueryExecutionOptions = {}): Promise<GraphQueryResultV1> {
  assertGraphQuerySpec(spec);
  const startedAt = Date.now();
  const warnings: string[] = [];
  const budget = normalizeBudget(spec.budget, warnings);
  const maxDepth = normalizeDepth(spec.traversal.depth, budget, warnings);
  const context = await buildGraphRuntimeContext(store, spec, options, warnings);
  const startNodes = resolveStartNodes(spec.start, context, warnings);
  const reached = new Set<string>();
  const usedEdgeIds = new Set<string>();
  const traces = new Map<string, GraphQueryTraceStepV1[]>();
  const queue: TraversalState[] = [];
  const expanded = new Set<string>();
  let scannedEdges = 0;
  let truncated = false;
  const truncationReasons: string[] = [];

  const markTruncated = (reason: string) => {
    truncated = true;
    if (!truncationReasons.includes(reason)) truncationReasons.push(reason);
  };

  for (const nodeId of startNodes) {
    if (!context.nodes.has(nodeId) || reached.has(nodeId)) continue;
    if (reached.size >= budget.maxNodes) {
      markTruncated("maxNodes");
      break;
    }
    reached.add(nodeId);
    traces.set(nodeId, []);
    queue.push({ nodeId, depth: 0 });
  }

  while (queue.length && !truncated) {
    if (Date.now() - startedAt > budget.timeoutMs) {
      markTruncated("timeoutMs");
      break;
    }

    const state = queue.shift()!;
    if (state.depth >= maxDepth) continue;

    const candidates = groupTraversalCandidates(context.edges, state.nodeId, spec.traversal.direction ?? "outgoing");
    for (const [expansionKey, group] of candidates) {
      const visitedKey = `${state.nodeId}:${expansionKey}:${state.depth}`;
      if (expanded.has(visitedKey)) continue;
      expanded.add(visitedKey);

      for (const candidate of group) {
        if (!edgeAllowed(candidate.edge, spec.traversal.edges)) continue;
        scannedEdges += 1;
        if (scannedEdges > budget.maxEdges) {
          markTruncated("maxEdges");
          break;
        }
        if (Date.now() - startedAt > budget.timeoutMs) {
          markTruncated("timeoutMs");
          break;
        }
        if (!objectEndpointAllowed(context, candidate.nextNodeId, spec.traversal.objectFilter)) continue;

        usedEdgeIds.add(candidate.edge.id);
        const nextTrace = [
          ...(traces.get(state.nodeId) ?? []),
          traceStep(context, candidate.edge, state.nodeId, candidate.nextNodeId, candidate.direction, state.depth + 1)
        ];

        if (!reached.has(candidate.nextNodeId)) {
          if (reached.size >= budget.maxNodes) {
            markTruncated("maxNodes");
            break;
          }
          reached.add(candidate.nextNodeId);
          traces.set(candidate.nextNodeId, nextTrace);
          queue.push({ nodeId: candidate.nextNodeId, depth: state.depth + 1 });
        }
      }
      if (truncated) break;
    }
  }

  const nodes = [...reached].map((nodeId) => context.nodes.get(nodeId)).filter((node): node is GraphQueryNodeV1 => !!node);
  const edges = context.edges.filter((edge) => usedEdgeIds.has(edge.id));
  return {
    kind: "lifeos.graph-query",
    schema: GRAPH_QUERY_SCHEMA_V1,
    spec,
    records: outputRecords(context, nodes, traces, spec.output),
    nodes,
    edges,
    diagnostics: {
      truncated,
      truncationReasons,
      visitedNodes: nodes.length,
      visitedEdges: edges.length,
      scannedEdges,
      maxDepth,
      elapsedMs: Math.max(0, Date.now() - startedAt),
      warnings
    }
  };
}

function assertGraphQuerySpec(spec: GraphQuerySpecV1): void {
  if (!spec || spec.schema !== GRAPH_QUERY_SCHEMA_V1) throw new Error("Graph Query requires schema graph-query@1.");
  if (!spec.start?.kind) throw new Error("Graph Query requires start.kind.");
  if (!spec.traversal?.edges?.length) throw new Error("Graph Query requires an explicit traversal.edges allowlist.");
  if (!spec.budget) throw new Error("Graph Query requires an explicit budget.");
  if (!spec.output?.kind) throw new Error("Graph Query requires output.kind.");
}

function normalizeBudget(budget: GraphQueryBudgetV1, warnings: string[]): NormalizedBudget {
  const normalized = {
    maxDepth: positiveInt(budget.maxDepth, DEFAULT_BUDGET.maxDepth),
    maxNodes: positiveInt(budget.maxNodes, DEFAULT_BUDGET.maxNodes),
    maxEdges: positiveInt(budget.maxEdges, DEFAULT_BUDGET.maxEdges),
    timeoutMs: positiveInt(budget.timeoutMs, DEFAULT_BUDGET.timeoutMs)
  };
  for (const key of Object.keys(normalized) as Array<keyof NormalizedBudget>) {
    if (normalized[key] > HARD_BUDGET[key]) {
      warnings.push(`Graph Query budget.${key} exceeded runtime hard limit ${HARD_BUDGET[key]} and was clamped.`);
      normalized[key] = HARD_BUDGET[key];
    }
  }
  return normalized;
}

function normalizeDepth(depth: number | undefined, budget: NormalizedBudget, warnings: string[]): number {
  const requested = positiveInt(depth, 1);
  if (requested > budget.maxDepth) {
    warnings.push(`Graph Query traversal.depth ${requested} exceeded budget.maxDepth ${budget.maxDepth} and was clamped.`);
    return budget.maxDepth;
  }
  return requested;
}

async function buildGraphRuntimeContext(store: IndexStore, spec: GraphQuerySpecV1, options: GraphQueryExecutionOptions, warnings: string[]): Promise<GraphRuntimeContext> {
  const edgeTypes = new Set(spec.traversal.edges.map((edge) => edge.type));
  const [atoms, objects, links, sources] = await Promise.all([
    store.queryAtoms({}),
    store.queryObjects({}),
    store.queryLinks({}),
    edgeTypes.has("source-evidence") || spec.start.kind === "source" || spec.start.sourcePaths?.length ? store.listSourceFiles() : Promise.resolve([])
  ]);
  const context: GraphRuntimeContext = {
    nodes: new Map(),
    edges: [],
    atomsByNode: new Map(),
    objectsByNode: new Map(),
    sourcesByNode: new Map(),
    objects
  };

  for (const atom of atoms) {
    const node = atomNode(atom);
    context.nodes.set(node.id, node);
    context.atomsByNode.set(node.id, atom);
  }
  for (const object of objects) {
    const node = objectNode(object);
    context.nodes.set(node.id, node);
    context.objectsByNode.set(node.id, object);
  }
  for (const source of sources) {
    const node = sourceNode(source.path, source);
    context.nodes.set(node.id, node);
    context.sourcesByNode.set(node.id, source);
  }

  if (edgeTypes.has("atom-object-link")) {
    for (const link of links) pushAtomObjectEdges(context, link);
  }
  if (edgeTypes.has("source-evidence")) {
    for (const link of links.filter((record) => record.role === "source")) pushSourceEvidenceEdge(context, link);
  }
  if (edgeTypes.has("app-owned-relation")) {
    if (options.relations) {
      for (const relation of options.relations) pushAppOwnedRelationEdges(context, relation);
    } else {
      warnings.push("Graph Query edge type app-owned-relation is declared but not backed by a runtime edge provider yet.");
    }
  }
  for (const type of edgeTypes) {
    if (type === "object-object-relation") {
      warnings.push(`Graph Query edge type ${type} is declared but not backed by a runtime edge provider yet.`);
    }
  }
  return context;
}

function pushAtomObjectEdges(context: GraphRuntimeContext, link: AtomLinkRecord): void {
  const from = atomNodeId(link.atomId);
  if (!context.nodes.has(from)) return;
  const matches = resolveAtomLinkObjectIdentity(link, context.objects);
  if (!matches.length) {
    const external = externalNode(link.targetPath || link.targetName || link.alias || link.id);
    context.nodes.set(external.id, external);
    context.edges.push({
      id: `atom-object-link:${link.id}:${external.id}`,
      type: "atom-object-link",
      from,
      to: external.id,
      source: "parser",
      role: link.role,
      basis: "unresolved",
      label: linkLabel(link),
      linkId: link.id
    });
    return;
  }
  for (const match of matches) {
    const to = objectNodeId(match.object.objectId);
    context.edges.push({
      id: `atom-object-link:${link.id}:${match.object.objectId}`,
      type: "atom-object-link",
      from,
      to,
      source: "parser",
      role: link.role,
      basis: match.basis,
      label: linkLabel(link),
      linkId: link.id
    });
  }
}

function pushSourceEvidenceEdge(context: GraphRuntimeContext, link: AtomLinkRecord): void {
  const from = atomNodeId(link.atomId);
  if (!context.nodes.has(from)) return;
  const target = link.targetPath || link.targetName || link.alias || link.id;
  const existing = sourceNodeId(target);
  const to = context.nodes.has(existing) ? existing : externalNode(target).id;
  if (!context.nodes.has(to)) context.nodes.set(to, externalNode(target));
  context.edges.push({
    id: `source-evidence:${link.id}:${to}`,
    type: "source-evidence",
    from,
    to,
    source: "parser",
    role: "source",
    basis: "targetPath",
    label: linkLabel(link),
    linkId: link.id
  });
}

function pushAppOwnedRelationEdges(context: GraphRuntimeContext, relation: ContractOwnedRelation): void {
  if (relation.source.kind !== "object-prop") return;
  const relationNamespace = relation.namespace;
  const seen = new Set<string>();
  for (const fromObject of context.objects) {
    if (!relationEndpointMatches(fromObject, relation.from)) continue;
    const from = objectNodeId(fromObject.objectId);
    if (!context.nodes.has(from)) continue;
    const values = relationSourceValues(readObjectProp(fromObject, relation.source.field));
    for (const value of values) {
      const matches = resolveObjectIdentityMatches(context.objects, value);
      for (const match of matches) {
        if (!relationEndpointMatches(match.object, relation.to)) continue;
        const to = objectNodeId(match.object.objectId);
        const edgeKey = `${relation.contractId}:${relation.id}:${fromObject.objectId}:${match.object.objectId}:${match.basis}:${normalizedValue(value)}`;
        if (seen.has(edgeKey)) continue;
        seen.add(edgeKey);
        context.edges.push({
          id: `app-owned-relation:${edgeKey}`,
          type: "app-owned-relation",
          from,
          to,
          source: "contract",
          namespace: relationNamespace,
          relation: relation.relation,
          basis: `object-prop:${relation.source.field}:${match.basis}`,
          label: relation.label
        });
      }
    }
  }
}

function resolveStartNodes(start: GraphQueryStartV1, context: GraphRuntimeContext, warnings: string[]): string[] {
  if (start.kind === "selection") {
    return [
      ...(start.atomIds ?? []).map(atomNodeId),
      ...(start.objectIds ?? []).map(objectNodeId),
      ...(start.sourcePaths ?? []).map(sourceNodeId)
    ].filter((nodeId) => {
      const exists = context.nodes.has(nodeId);
      if (!exists) warnings.push(`Graph Query selection start skipped missing node ${nodeId}.`);
      return exists;
    });
  }

  const target = String(start.target ?? "").trim();
  if (!target) {
    warnings.push(`Graph Query start ${start.kind} has no target.`);
    return [];
  }
  if (start.kind === "atom") {
    const atomId = stripNodePrefix(target, "atom");
    const nodeId = atomNodeId(atomId);
    if (context.nodes.has(nodeId)) return [nodeId];
    warnings.push(`Graph Query atom start did not match atom ${target}.`);
    return [];
  }
  if (start.kind === "source") {
    const nodeId = sourceNodeId(stripNodePrefix(target, "source"));
    if (context.nodes.has(nodeId)) return [nodeId];
    const external = externalNode(target);
    context.nodes.set(external.id, external);
    warnings.push(`Graph Query source start ${target} is not indexed and was treated as external.`);
    return [external.id];
  }

  const objectId = stripNodePrefix(target, "object");
  const exactNodeId = objectNodeId(objectId);
  if (context.nodes.has(exactNodeId)) return [exactNodeId];

  const matches = resolveObjectIdentityMatches(context.objects, target);
  if (matches.length > 1) warnings.push(`Graph Query object start ${target} matched ${matches.length} objects; all candidates were used.`);
  if (matches.length) return matches.map((match) => objectNodeId(match.object.objectId));
  warnings.push(`Graph Query object start did not match object ${target}.`);
  return [];
}

function groupTraversalCandidates(
  edges: GraphQueryEdgeV1[],
  nodeId: string,
  direction: GraphQueryDirectionV1
): Map<string, Array<{ edge: GraphQueryEdgeV1; nextNodeId: string; direction: Exclude<GraphQueryDirectionV1, "both"> }>> {
  const groups = new Map<string, Array<{ edge: GraphQueryEdgeV1; nextNodeId: string; direction: Exclude<GraphQueryDirectionV1, "both"> }>>();
  const push = (edge: GraphQueryEdgeV1, nextNodeId: string, traversalDirection: Exclude<GraphQueryDirectionV1, "both">) => {
    const key = `${edge.type}:${traversalDirection}`;
    const rows = groups.get(key) ?? [];
    rows.push({ edge, nextNodeId, direction: traversalDirection });
    groups.set(key, rows);
  };
  for (const edge of edges) {
    if ((direction === "outgoing" || direction === "both") && edge.from === nodeId) push(edge, edge.to, "outgoing");
    if ((direction === "incoming" || direction === "both") && edge.to === nodeId) push(edge, edge.from, "incoming");
  }
  return groups;
}

function edgeAllowed(edge: GraphQueryEdgeV1, specs: GraphQueryTraversalEdgeSpecV1[]): boolean {
  return specs.some((spec) => {
    if (spec.type !== edge.type) return false;
    if (spec.roles?.length && (!edge.role || !spec.roles.includes(edge.role))) return false;
    if (spec.namespace && spec.namespace !== edge.namespace) return false;
    if (spec.relation && spec.relation !== edge.relation) return false;
    return true;
  });
}

function objectEndpointAllowed(context: GraphRuntimeContext, nextNodeId: string, filter?: GraphQueryObjectFilterV1): boolean {
  if (!filter?.objectTypes?.length && !filter?.supertags?.length) return true;
  const object = context.objectsByNode.get(nextNodeId);
  if (!object) return true;
  const objectTypes = normalizedSet(filter.objectTypes ?? []);
  const supertags = normalizedSet(filter.supertags ?? []);
  return (!objectTypes.size || objectTypes.has(normalizedValue(object.objectType)))
    && (!supertags.size || supertags.has(normalizedValue(object.supertag)));
}

function relationEndpointMatches(object: ObjectRecord, endpoint: ContractRelationEndpointSpec | undefined): boolean {
  if (!endpoint || endpoint.kind !== "object") return false;
  const objectTypes = normalizedSet(endpoint.objectTypes ?? []);
  const supertags = normalizedSet(endpoint.supertags ?? []);
  return (!objectTypes.size || objectTypes.has(normalizedValue(object.objectType)))
    && (!supertags.size || supertags.has(normalizedValue(object.supertag)));
}

function traceStep(
  context: GraphRuntimeContext,
  edge: GraphQueryEdgeV1,
  fromNodeId: string,
  toNodeId: string,
  direction: Exclude<GraphQueryDirectionV1, "both">,
  depth: number
): GraphQueryTraceStepV1 {
  const from = context.nodes.get(fromNodeId) ?? fallbackNode(fromNodeId);
  const to = context.nodes.get(toNodeId) ?? fallbackNode(toNodeId);
  return {
    depth,
    from,
    to,
    edge,
    direction,
    label: `${from.label} -> ${to.label} via ${edgeTraceLabel(edge)}`
  };
}

function outputRecords(
  context: GraphRuntimeContext,
  nodes: GraphQueryNodeV1[],
  traces: Map<string, GraphQueryTraceStepV1[]>,
  output: GraphQueryOutputV1
): GraphQueryOutputRecordV1[] {
  const includeTrace = output.includeTrace === true;
  const seen = new Set<string>();
  const records: GraphQueryOutputRecordV1[] = [];
  for (const node of nodes) {
    if (!nodeMatchesOutput(node, output.kind)) continue;
    const key = outputRecordKey(node);
    if (output.distinct !== false && seen.has(key)) continue;
    seen.add(key);
    records.push(recordForNode(context, node, traces, includeTrace));
  }
  return records;
}

function nodeMatchesOutput(node: GraphQueryNodeV1, kind: GraphQueryOutputKindV1): boolean {
  if (kind === "subgraph") return true;
  if (kind === "atoms") return node.kind === "atom";
  if (kind === "objects") return node.kind === "object";
  if (kind === "sources") return node.kind === "source" || node.kind === "external";
  return false;
}

function recordForNode(
  context: GraphRuntimeContext,
  node: GraphQueryNodeV1,
  traces: Map<string, GraphQueryTraceStepV1[]>,
  includeTrace: boolean
): GraphQueryOutputRecordV1 {
  const record = context.atomsByNode.get(node.id)
    ?? context.objectsByNode.get(node.id)
    ?? context.sourcesByNode.get(node.id)
    ?? node;
  return {
    ...record,
    graphNodeId: node.id,
    ...(includeTrace ? { graphTrace: traces.get(node.id) ?? [] } : {})
  } as GraphQueryOutputRecordV1;
}

function outputRecordKey(node: GraphQueryNodeV1): string {
  return node.atomId ?? node.objectId ?? node.sourcePath ?? node.target ?? node.id;
}

function atomNode(atom: AtomRecord): GraphQueryNodeV1 {
  return {
    id: atomNodeId(atom.atomId),
    kind: "atom",
    atomId: atom.atomId,
    sourcePath: atom.sourcePath,
    label: atom.displayText || atom.cleanText || atom.text || atom.atomId
  };
}

function objectNode(object: ObjectRecord): GraphQueryNodeV1 {
  return {
    id: objectNodeId(object.objectId),
    kind: "object",
    objectId: object.objectId,
    sourcePath: object.sourcePath,
    objectType: object.objectType,
    supertag: object.supertag,
    label: objectIdentityLabel(object)
  };
}

function sourceNode(path: string, source?: SourceFileRecord): GraphQueryNodeV1 {
  return {
    id: sourceNodeId(path),
    kind: "source",
    sourcePath: source?.path ?? path,
    label: objectBasename(source?.path ?? path) || path
  };
}

function externalNode(target: string): GraphQueryNodeV1 {
  return {
    id: `external:${normalizedValue(target)}`,
    kind: "external",
    target,
    label: objectBasename(target) || target || "external"
  };
}

function fallbackNode(id: string): GraphQueryNodeV1 {
  return { id, kind: "external", label: id, target: id };
}

function atomNodeId(atomId: string): string {
  return `atom:${atomId}`;
}

function objectNodeId(objectId: string): string {
  return `object:${objectId}`;
}

function sourceNodeId(path: string): string {
  return `source:${normalizedValue(path)}`;
}

function stripNodePrefix(value: string, kind: GraphQueryNodeKindV1): string {
  const prefix = `${kind}:`;
  return value.startsWith(prefix) ? value.slice(prefix.length) : value;
}

function linkLabel(link: AtomLinkRecord): string {
  return link.alias?.trim() || link.targetName?.trim() || objectBasename(link.targetPath) || link.targetPath || link.id;
}

function edgeTraceLabel(edge: GraphQueryEdgeV1): string {
  if (edge.type === "app-owned-relation") {
    return `${edge.type}${edge.namespace ? `:${edge.namespace}` : ""}${edge.relation ? `/${edge.relation}` : ""}`;
  }
  return `${edge.type}${edge.role ? `(${edge.role})` : ""}`;
}

function readObjectProp(object: ObjectRecord, field: string): unknown {
  const parts = String(field ?? "").split(".").map((part) => part.trim()).filter(Boolean);
  let value: unknown = object.props;
  for (const part of parts) {
    if (!value || typeof value !== "object") return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

function relationSourceValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(relationSourceValues);
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    const text = String(value).trim();
    return text ? [text] : [];
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return [record.targetPath, record.sourcePath, record.path, record.targetName, record.name]
      .filter((item): item is string | number | boolean => typeof item === "string" || typeof item === "number" || typeof item === "boolean")
      .flatMap(relationSourceValues);
  }
  return [];
}

function normalizedSet(values: string[]): Set<string> {
  return new Set(values.map(normalizedValue).filter(Boolean));
}

function normalizedValue(value: unknown): string {
  return String(value ?? "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\.md$/i, "")
    .trim()
    .toLowerCase();
}

function positiveInt(value: number | undefined, fallback: number): number {
  const number = Math.floor(Number(value ?? fallback));
  return Number.isFinite(number) && number > 0 ? number : fallback;
}
