import type {
  AtomLinkRecord,
  AtomQuery,
  AtomRecord,
  AtomTagRecord,
  ExtensionQuery,
  ExtensionRecord,
  FileIndexResult,
  IndexStats,
  LinkQuery,
  ObjectQuery,
  ObjectRecord,
  ProjectionDirtyQuery,
  ProjectionQuery,
  ProjectionRecord,
  SourceFileRecord,
  TagQuery
} from "../types";
import {
  type IndexStore,
  matchAtom,
  matchExtension,
  matchLink,
  matchObject,
  matchProjection,
  matchProjectionDirty,
  matchTag
} from "./index-store";

export class MemoryIndexStore implements IndexStore {
  readonly sourceFiles = new Map<string, SourceFileRecord>();
  readonly objects = new Map<string, ObjectRecord>();
  readonly atoms = new Map<string, AtomRecord>();
  readonly atomLinks = new Map<string, AtomLinkRecord>();
  readonly atomTags = new Map<string, AtomTagRecord>();
  readonly extensions = new Map<string, ExtensionRecord>();
  readonly projectionDependencies = new Map<string, Set<string>>();
  readonly projections = new Map<string, ProjectionRecord>();
  readonly meta = new Map<string, unknown>();

  async open(): Promise<void> {}

  async close(): Promise<void> {}

  async reset(): Promise<void> {
    this.sourceFiles.clear();
    this.objects.clear();
    this.atoms.clear();
    this.atomLinks.clear();
    this.atomTags.clear();
    this.extensions.clear();
    this.projectionDependencies.clear();
    this.projections.clear();
    this.meta.clear();
  }

  async getMeta<T>(key: string): Promise<T | null> {
    return this.meta.has(key) ? (this.meta.get(key) as T) : null;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    this.meta.set(key, value);
  }

  async upsertSourceFile(record: SourceFileRecord): Promise<void> {
    this.sourceFiles.set(record.path, record);
  }

  async getSourceFile(path: string): Promise<SourceFileRecord | null> {
    return this.sourceFiles.get(path) ?? null;
  }

  async listSourceFiles(): Promise<SourceFileRecord[]> {
    return Array.from(this.sourceFiles.values());
  }

  async replaceFileIndex(sourcePath: string, data: FileIndexResult): Promise<void> {
    await this.deleteFileIndex(sourcePath);
    this.sourceFiles.set(data.sourceFile.path, data.sourceFile);
    for (const object of data.objects) this.objects.set(object.objectId, object);
    for (const atom of data.atoms) this.atoms.set(atom.atomId, atom);
    for (const link of data.links) this.atomLinks.set(link.id, link);
    for (const tag of data.tags) this.atomTags.set(tag.id, tag);
    for (const extension of data.extensions) this.extensions.set(extension.extensionId, extension);
  }

  async deleteFileIndex(sourcePath: string): Promise<void> {
    for (const [key, record] of this.objects) {
      if (record.sourcePath === sourcePath) this.objects.delete(key);
    }
    const deletedAtomIds = new Set<string>();
    for (const [key, record] of this.atoms) {
      if (record.sourcePath === sourcePath) {
        deletedAtomIds.add(record.atomId);
        this.atoms.delete(key);
      }
    }
    for (const [key, record] of this.atomLinks) {
      if (deletedAtomIds.has(record.atomId)) this.atomLinks.delete(key);
    }
    for (const [key, record] of this.atomTags) {
      if (deletedAtomIds.has(record.atomId)) this.atomTags.delete(key);
    }
    for (const [key, record] of this.extensions) {
      if (deletedAtomIds.has(record.ownerId) || record.sourcePath === sourcePath) {
        this.extensions.delete(key);
      }
    }
    this.sourceFiles.set(sourcePath, {
      path: sourcePath,
      mtime: 0,
      size: 0,
      contentHash: "",
      indexedAt: Date.now(),
      parserVersion: "",
      contractFingerprint: "",
      schemaVersion: 0,
      status: "deleted"
    });
  }

  async queryObjects(query: ObjectQuery = {}): Promise<ObjectRecord[]> {
    if (query.objectIds?.length) {
      const objectIds = new Set(query.objectIds);
      const narrowed = { ...query, objectIds: undefined };
      return Array.from(this.objects.values()).filter((record) => objectIds.has(record.objectId) && matchObject(record, narrowed));
    }
    return Array.from(this.objects.values()).filter((record) => matchObject(record, query));
  }

  async queryAtoms(query: AtomQuery = {}): Promise<AtomRecord[]> {
    if (query.atomIds?.length) {
      const atomIds = new Set(query.atomIds);
      const narrowed = { ...query, atomIds: undefined };
      return Array.from(this.atoms.values()).filter((record) => atomIds.has(record.atomId) && matchAtom(record, narrowed));
    }
    return Array.from(this.atoms.values()).filter((record) => matchAtom(record, query));
  }

  async queryLinks(query: LinkQuery = {}): Promise<AtomLinkRecord[]> {
    if (query.atomIds?.length) {
      const atomIds = new Set(query.atomIds);
      const narrowed = { ...query, atomIds: undefined };
      return Array.from(this.atomLinks.values()).filter((record) => atomIds.has(record.atomId) && matchLink(record, narrowed));
    }
    return Array.from(this.atomLinks.values()).filter((record) => matchLink(record, query));
  }

  async queryTags(query: TagQuery = {}): Promise<AtomTagRecord[]> {
    if (query.atomIds?.length) {
      const atomIds = new Set(query.atomIds);
      const narrowed = { ...query, atomIds: undefined };
      return Array.from(this.atomTags.values()).filter((record) => atomIds.has(record.atomId) && matchTag(record, narrowed));
    }
    return Array.from(this.atomTags.values()).filter((record) => matchTag(record, query));
  }

  async queryExtensions(query: ExtensionQuery = {}): Promise<ExtensionRecord[]> {
    if (query.ownerIds?.length) {
      const ownerIds = new Set(query.ownerIds);
      const narrowed = { ...query, ownerIds: undefined };
      return Array.from(this.extensions.values()).filter((record) => ownerIds.has(record.ownerId) && matchExtension(record, narrowed));
    }
    return Array.from(this.extensions.values()).filter((record) => matchExtension(record, query));
  }

  async queryProjections(query: ProjectionQuery = {}): Promise<ProjectionRecord[]> {
    return Array.from(this.projections.values()).filter((record) => matchProjection(record, query));
  }

  async upsertProjection(record: ProjectionRecord): Promise<void> {
    const previous = this.projections.get(record.projectionId);
    this.projections.set(record.projectionId, record);
    this.replaceProjectionDependencies(record, previous);
  }

  async replaceProjections(namespace: string, records: ProjectionRecord[]): Promise<void> {
    const normalizedNamespace = namespace.trim();
    const current = Array.from(this.projections.values()).filter((record) => record.namespace === normalizedNamespace);
    for (const record of current) {
      this.projections.delete(record.projectionId);
      this.removeProjectionDependencies(record);
    }
    for (const record of records) {
      const next = { ...record, namespace: normalizedNamespace };
      this.projections.set(next.projectionId, next);
      this.replaceProjectionDependencies(next, undefined);
    }
  }

  async markProjectionDirty(query: ProjectionDirtyQuery): Promise<void> {
    const targetIds = query.dependencies?.length
      ? this.collectProjectionIds(query.dependencies)
      : Array.from(this.projections.values())
        .filter((record) => matchProjectionDirty(record, query))
        .map((record) => record.projectionId);
    for (const projectionId of new Set(targetIds)) {
      const record = this.projections.get(projectionId);
      if (!record || !matchProjectionDirty(record, query)) continue;
      this.projections.set(projectionId, { ...record, dirty: true });
    }
  }

  async stats(): Promise<IndexStats> {
    return {
      sourceFiles: this.sourceFiles.size,
      atoms: this.atoms.size,
      objects: this.objects.size,
      extensions: this.extensions.size,
      projections: this.projections.size,
      dirtyProjections: Array.from(this.projections.values()).filter((record) => record.dirty).length
    };
  }

  private replaceProjectionDependencies(record: ProjectionRecord, previous: ProjectionRecord | undefined): void {
    if (previous) {
      this.removeProjectionDependencies(previous);
    }
    for (const dependency of record.dependencies) {
      if (!this.projectionDependencies.has(dependency)) this.projectionDependencies.set(dependency, new Set());
      this.projectionDependencies.get(dependency)!.add(record.projectionId);
    }
  }

  private removeProjectionDependencies(record: ProjectionRecord): void {
    for (const dependency of record.dependencies) {
      const ids = this.projectionDependencies.get(dependency);
      ids?.delete(record.projectionId);
      if (ids && ids.size === 0) this.projectionDependencies.delete(dependency);
    }
  }

  private collectProjectionIds(dependencies: string[]): string[] {
    const ids = new Set<string>();
    for (const dependency of dependencies) {
      for (const projectionId of this.projectionDependencies.get(dependency) ?? []) ids.add(projectionId);
    }
    return [...ids];
  }
}
