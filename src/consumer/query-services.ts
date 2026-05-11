import type { IndexStore } from "../index/index-store";
import type {
  AtomQuery,
  AtomRecord,
  ExtensionQuery,
  ExtensionRecord,
  ObjectQuery,
  ObjectRecord,
  ProjectionQuery,
  ProjectionRecord
} from "../types";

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
    const links = await this.store.queryLinks({ targetPath });
    return links.length ? this.store.queryAtoms({ atomIds: links.map((link) => link.atomId) }) : [];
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
  constructor(private readonly store: IndexStore) {}
  query(query: ProjectionQuery = {}) {
    return this.store.queryProjections(query);
  }

  byNamespace(namespace: string): Promise<ProjectionRecord[]> {
    return this.store.queryProjections({ namespace });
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
