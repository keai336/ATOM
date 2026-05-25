import type { IndexStore } from "../index/index-store";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord } from "../types";
import type {
  PrismFacetBucketV1,
  PrismFacetFilterV1,
  PrismFacetedAtomV1,
  PrismLinkFacetV1
} from "./prism-spec";

export async function hydratePrismFacets(store: IndexStore, atoms: AtomRecord[]): Promise<PrismFacetedAtomV1[]> {
  if (!atoms.length) return [];
  const atomIds = atoms.map((atom) => atom.atomId);
  const [tags, links] = await Promise.all([
    store.queryTags({ atomIds }),
    store.queryLinks({ atomIds })
  ]);
  const tagsByAtom = groupBy(tags, (tag) => tag.atomId);
  const linksByAtom = groupBy(links, (link) => link.atomId);
  return atoms.map((atom) => ({
    ...atom,
    facetTags: unique((tagsByAtom.get(atom.atomId) ?? []).map((tag) => displayTag(tag))),
    facetLinks: uniqueLinks((linksByAtom.get(atom.atomId) ?? []).map(toLinkFacet))
  }));
}

export function filterPrismFacets(items: PrismFacetedAtomV1[], facets: PrismFacetFilterV1[] = []): PrismFacetedAtomV1[] {
  return items.filter((item) => facets.every((facet) => facetMatches(item, facet)));
}

export function collectPrismFacetBuckets(items: PrismFacetedAtomV1[]): PrismFacetBucketV1[] {
  const tagBuckets = new Map<string, { label: string; items: PrismFacetedAtomV1[] }>();
  const linkBuckets = new Map<string, { label: string; items: PrismFacetedAtomV1[] }>();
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
  return relevantLinks(item, role).some((link) => {
    const values = [link.targetPath, link.targetName, link.alias].filter((candidate): candidate is string => !!candidate);
    return values.some((candidate) => {
      const normalized = normalizeTarget(candidate);
      return targets.has(normalized) || targets.has(basenameTarget(normalized));
    });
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

function toLinkFacet(link: AtomLinkRecord): PrismLinkFacetV1 {
  const preferred = link.targetPath || link.targetName || link.alias || "unknown";
  const label = link.alias?.trim() || link.targetName?.trim() || basenameTarget(preferred) || preferred;
  return {
    key: `${link.role}:${normalizeTarget(preferred)}`,
    label,
    targetPath: link.targetPath,
    targetName: link.targetName,
    alias: link.alias,
    role: link.role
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
  for (const item of items) rows.set(key(item), [...(rows.get(key(item)) ?? []), item]);
  return rows;
}

function pushBucket(
  buckets: Map<string, { label: string; items: PrismFacetedAtomV1[] }>,
  key: string,
  label: string,
  item: PrismFacetedAtomV1
): void {
  const bucket = buckets.get(key) ?? { label, items: [] };
  if (!bucket.items.some((current) => current.atomId === item.atomId)) bucket.items.push(item);
  buckets.set(key, bucket);
}

function bucketRows(
  dimension: PrismFacetBucketV1["dimension"],
  buckets: Map<string, { label: string; items: PrismFacetedAtomV1[] }>
): PrismFacetBucketV1[] {
  return [...buckets.entries()]
    .map(([key, bucket]) => ({ dimension, key, label: bucket.label, count: bucket.items.length, items: bucket.items }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "zh-CN"));
}
