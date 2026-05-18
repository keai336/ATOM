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
  MetaRecord,
  ObjectQuery,
  ObjectRecord,
  ProjectionDirtyQuery,
  ProjectionQuery,
  ProjectionRecord,
  ProjectionDependencyRecord,
  SourceFileRecord,
  TagQuery
} from "../types";

export interface IndexStore {
  open(): Promise<void>;
  close(): Promise<void>;
  reset(): Promise<void>;

  getMeta<T>(key: string): Promise<T | null>;
  setMeta(key: string, value: unknown): Promise<void>;

  upsertSourceFile(record: SourceFileRecord): Promise<void>;
  getSourceFile(path: string): Promise<SourceFileRecord | null>;
  listSourceFiles(): Promise<SourceFileRecord[]>;

  replaceFileIndex(sourcePath: string, data: FileIndexResult): Promise<void>;
  deleteFileIndex(sourcePath: string): Promise<void>;

  queryObjects(query?: ObjectQuery): Promise<ObjectRecord[]>;
  queryAtoms(query?: AtomQuery): Promise<AtomRecord[]>;
  queryLinks(query?: LinkQuery): Promise<AtomLinkRecord[]>;
  queryTags(query?: TagQuery): Promise<AtomTagRecord[]>;
  queryExtensions(query?: ExtensionQuery): Promise<ExtensionRecord[]>;
  queryProjections(query?: ProjectionQuery): Promise<ProjectionRecord[]>;

  upsertProjection(record: ProjectionRecord): Promise<void>;
  replaceProjections(namespace: string, records: ProjectionRecord[]): Promise<void>;
  markProjectionDirty(query: ProjectionDirtyQuery): Promise<void>;
  stats(): Promise<IndexStats>;
}

export const STORE_NAMES = [
  "sourceFiles",
  "objects",
  "atoms",
  "atomLinks",
  "atomTags",
  "extensions",
  "projectionDependencies",
  "projections",
  "meta"
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

export function matchObject(record: ObjectRecord, query: ObjectQuery = {}): boolean {
  return (!query.objectType || record.objectType === query.objectType)
    && (!query.supertag || record.supertag === query.supertag)
    && (!query.sourcePath || record.sourcePath === query.sourcePath)
    && (!query.objectIds || query.objectIds.includes(record.objectId));
}

export function matchAtom(record: AtomRecord, query: AtomQuery = {}): boolean {
  return (!query.atomType || record.atomType === query.atomType)
    && (!query.sourcePath || record.sourcePath === query.sourcePath)
    && (!query.atomIds || query.atomIds.includes(record.atomId))
    && (query.occurredAfter === undefined || (record.occurredAt ?? 0) >= query.occurredAfter)
    && (query.occurredBefore === undefined || (record.occurredAt ?? Number.MAX_SAFE_INTEGER) <= query.occurredBefore);
}

export function matchLink(record: AtomLinkRecord, query: LinkQuery = {}): boolean {
  return (!query.atomId || record.atomId === query.atomId)
    && (!query.atomIds || query.atomIds.includes(record.atomId))
    && (!query.sourcePath || record.sourcePath === query.sourcePath)
    && (!query.targetPath || record.targetPath === query.targetPath)
    && (!query.targetName || record.targetName === query.targetName)
    && (!query.alias || record.alias === query.alias)
    && (!query.role || record.role === query.role);
}

export function matchTag(record: AtomTagRecord, query: TagQuery = {}): boolean {
  return (!query.atomId || record.atomId === query.atomId)
    && (!query.atomIds || query.atomIds.includes(record.atomId))
    && (!query.sourcePath || record.sourcePath === query.sourcePath)
    && (!query.tag || record.tag === query.tag)
    && (!query.role || record.role === query.role);
}

export function matchExtension(record: ExtensionRecord, query: ExtensionQuery = {}): boolean {
  return (!query.ownerType || record.ownerType === query.ownerType)
    && (!query.ownerId || record.ownerId === query.ownerId)
    && (!query.ownerIds || query.ownerIds.includes(record.ownerId))
    && (!query.sourcePath || record.sourcePath === query.sourcePath)
    && (!query.namespace || record.namespace === query.namespace)
    && (!query.version || record.version === query.version);
}

export function matchProjection(record: ProjectionRecord, query: ProjectionQuery = {}): boolean {
  return (!query.namespace || record.namespace === query.namespace)
    && (!query.key || record.key === query.key)
    && (!query.ownerId || record.ownerId === query.ownerId)
    && (query.dirty === undefined || record.dirty === query.dirty);
}

export function matchProjectionDirty(record: ProjectionRecord, query: ProjectionDirtyQuery): boolean {
  const dependencyHit = !query.dependencies?.length
    || query.dependencies.some((dep) => record.dependencies.includes(dep));
  return (!query.namespace || record.namespace === query.namespace)
    && (!query.ownerId || record.ownerId === query.ownerId)
    && dependencyHit;
}

export type IndexRow =
  | SourceFileRecord
  | ObjectRecord
  | AtomRecord
  | AtomLinkRecord
  | AtomTagRecord
  | ExtensionRecord
  | ProjectionDependencyRecord
  | ProjectionRecord
  | MetaRecord;
