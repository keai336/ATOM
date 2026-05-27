import type { IndexStore } from "../index/index-store";
import { resolveAtomLinkObjectIdentity } from "../core/object-identity";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord } from "../types";
import type {
  PrismFacetBucketV1,
  PrismFacetFilterV1,
  PrismFacetedAtomV1,
  PrismLinkFacetV1
} from "./prism-spec";

type PrismBucketAccumulator = { label: string; items: PrismFacetedAtomV1[]; itemIds: Set<string> };

export async function hydratePrismFacets(store: IndexStore, atoms: AtomRecord[]): Promise<PrismFacetedAtomV1[]> {
  if (!atoms.length) return [];
  const atomIds = atoms.map((atom) => atom.atomId);
  const [tags, links] = await Promise.all([
    store.queryTags({ atomIds }),
    store.queryLinks({ atomIds })
  ]);
  const objects = links.length ? await store.queryObjects({}) : [];
  const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
  const linksByAtom = groupBy(links, (link) => link.atomId);
  return atoms.map((atom) => ({
    ...atom,
    facetTags: unique((tagsByAtom.get(atom.atomId) ?? []).map((tag) => displayTag(tag))),
    facetLinks: uniqueLinks((linksByAtom.get(atom.atomId) ?? []).map((link) => toLinkFacet(link, objects)))
  }));
}

export function filterPrismFacets(items: PrismFacetedAtomV1[], facets: PrismFacetFilterV1[] = []): PrismFacetedAtomV1[] {
  return items.filter((item) => facets.every((facet) => facetMatches(item, facet)));
}

export function collectPrismFacetBuckets(items: PrismFacetedAtomV1[]): PrismFacetBucketV1[] {
  const tagBuckets = new Map<string, PrismBucketAccumulator>();
  const linkBuckets = new Map<string, PrismBucketAccumulator>();
  for (const item of items) {
    for (const tag of item.facetTags) {
      pushBucket(tagBuckets, normalizeTag(tag), tag, item);
    }
    for (const link of relevantLinks(item)) {
      pushBucket(linkBuckets, link.key, link.label, item);
    }
  }
  return [
    ...bucketRows("tag", tagBuckets),
    ...bucketRows("link", linkBuckets)
  ];
}

export function relevantLinks(item: PrismFacetedAtomV1, role?: AtomLinkRecord["role"]): PrismLinkFacetV1[] {
  return item.facetLinks.filter((link) => role ? link.role === role : link.role !== "source");
}

export function prismItemMatchesLink(item: PrismFacetedAtomV1, value: string, role?: AtomLinkRecord["role"]): boolean {
  const targets = targetCandidates(value);
  return prismItemMatchesLinkTargets(item, targets, role);
}

export function prismItemMatchesLinkTargets(item: PrismFacetedAtomV1, targets: Set<string>, role?: AtomLinkRecord["role"]): boolean {
  return relevantLinks(item, role).some((link) => {
    return prismLinkMatchesTargets(link, targets);
  });
}

export function normalizeTag(value: string): string {
  return value.replace(/^#/, "").trim().toLowerCase();
}

export function normalizeTarget(value: string): string {
  return value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim().toLowerCase();
}

export function prismLinkBucket(item: PrismFacetedAtomV1, role?: AtomLinkRecord["role"]): PrismLinkFacetV1[] {
  return relevantLinks(item, role);
}

export function targetCandidatesForValues(values: string[]): Set<string> {
  const result = new Set<string>();
  for (const value of values) {
    for (const candidate of targetCandidates(value)) result.add(candidate);
  }
  return result;
}

export function prismLinkMatchesTargets(link: PrismLinkFacetV1, targets: Set<string>): boolean {
  return !!prismLinkMatchBasis(link, targets);
}

export function prismLinkMatchBasis(link: PrismLinkFacetV1, targets: Set<string>): PrismLinkFacetV1["objectMatchBasis"] | undefined {
  const values = [link.targetPath, link.targetName, link.alias].filter((candidate): candidate is string => !!candidate);
  for (const candidate of values) {
    const normalized = normalizeTarget(candidate);
    if (targets.has(normalized)) {
      if (candidate === link.targetPath) return "targetPath";
      if (candidate === link.targetName) return "targetName";
      return "alias";
    }
  }
  for (const candidate of values) {
    if (targets.has(basenameTarget(normalizeTarget(candidate)))) return "basename";
  }
  return undefined;
}

function facetMatches(item: PrismFacetedAtomV1, facet: PrismFacetFilterV1): boolean {
  const required = facet.include ?? [];
  const excluded = facet.exclude ?? [];
  const matches = facet.dimension === "tag"
    ? (value: string) => item.facetTags.some((tag) => normalizeTag(tag) === normalizeTag(value))
    : (value: string) => prismItemMatchesLink(item, value, facet.linkRole);
  const includes = !required.length
    || (facet.match === "any" ? required.some(matches) : required.every(matches));
  return includes && !excluded.some(matches);
}

function toLinkFacet(link: AtomLinkRecord, objects: Awaited<ReturnType<IndexStore["queryObjects"]>> = []): PrismLinkFacetV1 {
  const preferred = link.targetPath || link.targetName || link.alias || "unknown";
  const label = link.alias?.trim() || link.targetName?.trim() || basenameTarget(preferred) || preferred;
  const objectMatches = resolveAtomLinkObjectIdentity(link, objects);
  const objectMatch = objectMatches[0];
  return {
    key: `${link.role}:${normalizeTarget(preferred)}`,
    label,
    targetPath: link.targetPath,
    targetName: link.targetName,
    alias: link.alias,
    role: link.role,
    objectId: objectMatch?.object.objectId,
    objectSourcePath: objectMatch?.object.sourcePath,
    objectType: objectMatch?.object.objectType,
    supertag: objectMatch?.object.supertag,
    objectMatchBasis: objectMatch?.basis,
    objectCandidateCount: objectMatches.length || undefined
  };
}

function displayTag(tag: AtomTagRecord): string {
  return tag.tag.replace(/^#/, "").trim();
}

function targetCandidates(value: string): Set<string> {
  const normalized = normalizeTarget(value);
  return new Set([normalized, basenameTarget(normalized)].filter(Boolean));
}

function basenameTarget(value: string): string {
  return value.split("/").filter(Boolean).pop() ?? value;
}

function unique(values: string[]): string[] {
  const result = new Map<string, string>();
  for (const value of values) {
    const key = normalizeTag(value);
    if (key && !result.has(key)) result.set(key, value);
  }
  return [...result.values()];
}

function uniqueLinks(links: PrismLinkFacetV1[]): PrismLinkFacetV1[] {
  const result = new Map<string, PrismLinkFacetV1>();
  for (const link of links) {
    if (!result.has(link.key)) result.set(link.key, link);
  }
  return [...result.values()];
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const rows = new Map<string, T[]>();
  for (const item of items) {
    const itemKey = key(item);
    const row = rows.get(itemKey);
    if (row) row.push(item);
    else rows.set(itemKey, [item]);
  }
  return rows;
}

function pushBucket(
  buckets: Map<string, PrismBucketAccumulator>,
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

function bucketRows(
  dimension: PrismFacetBucketV1["dimension"],
  buckets: Map<string, PrismBucketAccumulator>
): PrismFacetBucketV1[] {
  return [...buckets.entries()]
    .map(([key, bucket]) => ({ dimension, key, label: bucket.label, count: bucket.items.length, items: bucket.items }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "zh-CN"));
}
