import type { IndexStore } from "../index/index-store";
import type {
  AtomQuery,
  AtomLinkRecord,
  AtomRecord,
  ExtensionQuery,
  ExtensionRecord,
  ObjectQuery,
  ObjectRecord,
  ProjectionQuery,
  ProjectionRecord
} from "../types";
import {
  projectionRecordWithOwnedPayloadForNamespace,
  projectionRecordWithReadablePayload,
  type ProjectionPayloadFieldResolver
} from "../projection/projection-payload";

export class AtomQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: AtomQuery = {}) {
    return this.store.queryAtoms(query);
  }

  async byType(atomType: string): Promise<AtomRecord[]> {
    return this.store.queryAtoms({ atomType });
  }

  async byDateRange(start?: number, end?: number): Promise<AtomRecord[]> {
    return this.store.queryAtoms({ occurredAfter: start, occurredBefore: end });
  }

  async byLinkedObject(targetPath: string): Promise<AtomRecord[]> {
    return linkedAtomsForTargets(this.store, [targetPath]);
  }

  async byTag(tag: string): Promise<AtomRecord[]> {
    const tags = await this.store.queryTags({ tag });
    return tags.length ? this.store.queryAtoms({ atomIds: tags.map((record) => record.atomId) }) : [];
  }

  async withExtensions(query: AtomQuery = {}): Promise<Array<{ atom: AtomRecord; extensions: ExtensionRecord[] }>> {
    const atoms = await this.store.queryAtoms(query);
    const extensions = atoms.length ? await this.store.queryExtensions({ ownerType: "atom", ownerIds: atoms.map((atom) => atom.atomId) }) : [];
    const byOwner = groupBy(extensions, (extension) => extension.ownerId);
    return atoms.map((atom) => ({ atom, extensions: byOwner.get(atom.atomId) ?? [] }));
  }
}

export async function linkedAtomsForObject(store: IndexStore, object: ObjectRecord): Promise<AtomRecord[]> {
  return linkedAtomsForTargets(store, objectTargetValues(object));
}

export async function profileAtomsForObject(store: IndexStore, object: ObjectRecord, allAtoms?: AtomRecord[]): Promise<AtomRecord[]> {
  void allAtoms;
  return linkedAtomsForObject(store, object);
}

export async function linkedAtomsForTargets(store: IndexStore, targets: string[]): Promise<AtomRecord[]> {
  const targetSet = targetCandidates(targets);
  if (!targetSet.size) return [];
  const links = await linksForTargetCandidates(store, targetSet);
  const atomIds = Array.from(new Set(links
    .filter((link) => link.role !== "source" && linkMatchesTargetSet(link, targetSet))
    .map((link) => link.atomId)));
  return atomIds.length ? store.queryAtoms({ atomIds }) : [];
}

export class ObjectQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: ObjectQuery = {}) {
    return this.store.queryObjects(query);
  }

  byType(objectType: string): Promise<ObjectRecord[]> {
    return this.store.queryObjects({ objectType });
  }

  bySupertag(supertag: string): Promise<ObjectRecord[]> {
    return this.store.queryObjects({ supertag });
  }

  async byPath(sourcePath: string): Promise<ObjectRecord | null> {
    return (await this.store.queryObjects({ sourcePath }))[0] ?? null;
  }

  async withExtensions(query: ObjectQuery = {}): Promise<Array<{ object: ObjectRecord; extensions: ExtensionRecord[] }>> {
    const objects = await this.store.queryObjects(query);
    const extensions = objects.length ? await this.store.queryExtensions({ ownerType: "object", ownerIds: objects.map((object) => object.objectId) }) : [];
    const byOwner = groupBy(extensions, (extension) => extension.ownerId);
    return objects.map((object) => ({ object, extensions: byOwner.get(object.objectId) ?? [] }));
  }
}

export class ExtensionQueryService {
  constructor(private readonly store: IndexStore) {}
  query(query: ExtensionQuery = {}) {
    return this.store.queryExtensions(query);
  }
}

export class ProjectionQueryService {
  constructor(
    private readonly store: IndexStore,
    private readonly projectionFields: ProjectionPayloadFieldResolver = () => []
  ) {}

  async query(query: ProjectionQuery = {}) {
    return (await this.store.queryProjections(query)).map(projectionRecordWithReadablePayload);
  }

  async byNamespace(namespace: string): Promise<ProjectionRecord[]> {
    return (await this.store.queryProjections({ namespace })).map(projectionRecordWithReadablePayload);
  }

  async queryOwned(query: ProjectionQuery = {}) {
    return (await this.store.queryProjections(query))
      .map((projection) => projectionRecordWithOwnedPayloadForNamespace(projection, this.projectionFields));
  }

  async byNamespaceOwned(namespace: string): Promise<ProjectionRecord[]> {
    return this.queryOwned({ namespace });
  }
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    map.set(value, [...(map.get(value) ?? []), item]);
  }
  return map;
}

export function objectTargetValues(object: ObjectRecord): string[] {
  return [
    object.sourcePath,
    object.name,
    ...object.aliases,
    basenameWithoutMd(object.sourcePath)
  ];
}

export function targetCandidates(values: string[]): Set<string> {
  const candidates = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    const raw = value.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim();
    if (raw) candidates.add(raw);
    const normalized = normalizeTarget(value);
    if (normalized) candidates.add(normalized);
    const basename = basenameWithoutMd(value);
    if (basename) {
      candidates.add(basename);
      candidates.add(normalizeTarget(basename));
    }
  }
  return candidates;
}

export function linkMatchesTargetSet(link: AtomLinkRecord, targets: Set<string>): boolean {
  return [link.targetPath, link.targetName, link.alias]
    .filter((value): value is string => !!value)
    .some((value) => targets.has(normalizeTarget(value)) || targets.has(normalizeTarget(basenameWithoutMd(value))));
}

async function linksForTargetCandidates(store: IndexStore, targets: Set<string>): Promise<AtomLinkRecord[]> {
  const candidates = [...targets];
  const rows = await Promise.all(candidates.flatMap((target) => [
    store.queryLinks({ targetPath: `${target}.md` }),
    store.queryLinks({ targetName: target }),
    store.queryLinks({ targetName: basenameWithoutMd(target) }),
    store.queryLinks({ alias: target })
  ]));
  const byId = new Map<string, AtomLinkRecord>();
  for (const link of rows.flat()) byId.set(link.id, link);
  return [...byId.values()];
}

function normalizeTarget(value: string): string {
  return value
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\.md$/i, "")
    .trim()
    .toLowerCase();
}

function basenameWithoutMd(value: string): string {
  const normalized = value.replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
}
