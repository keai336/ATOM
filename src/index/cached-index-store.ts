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
import type { IndexStore } from "./index-store";

type CacheEntry<T> = {
  generation: number;
  promise: Promise<T>;
};

export class CachedIndexStore implements IndexStore {
  private readonly cache = new Map<string, CacheEntry<unknown>>();

  constructor(
    private readonly store: IndexStore,
    private readonly getGeneration: () => number
  ) {}

  clear(): void {
    this.cache.clear();
  }

  async open(): Promise<void> {
    await this.store.open();
  }

  async close(): Promise<void> {
    this.clear();
    await this.store.close();
  }

  async reset(): Promise<void> {
    await this.store.reset();
    this.clear();
  }

  getMeta<T>(key: string): Promise<T | null> {
    return this.store.getMeta(key);
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    await this.store.setMeta(key, value);
    this.clear();
  }

  async upsertSourceFile(record: SourceFileRecord): Promise<void> {
    await this.store.upsertSourceFile(record);
    this.clear();
  }

  getSourceFile(path: string): Promise<SourceFileRecord | null> {
    return this.memoize(`sourceFile:${path}`, () => this.store.getSourceFile(path));
  }

  listSourceFiles(): Promise<SourceFileRecord[]> {
    return this.memoize("sourceFiles", () => this.store.listSourceFiles());
  }

  async replaceFileIndex(sourcePath: string, data: FileIndexResult): Promise<void> {
    await this.store.replaceFileIndex(sourcePath, data);
    this.clear();
  }

  async deleteFileIndex(sourcePath: string): Promise<void> {
    await this.store.deleteFileIndex(sourcePath);
    this.clear();
  }

  queryObjects(query: ObjectQuery = {}): Promise<ObjectRecord[]> {
    return this.memoize(`objects:${cacheKey(query)}`, () => this.store.queryObjects(query));
  }

  queryAtoms(query: AtomQuery = {}): Promise<AtomRecord[]> {
    return this.memoize(`atoms:${cacheKey(query)}`, () => this.store.queryAtoms(query));
  }

  queryLinks(query: LinkQuery = {}): Promise<AtomLinkRecord[]> {
    return this.memoize(`links:${cacheKey(query)}`, () => this.store.queryLinks(query));
  }

  queryTags(query: TagQuery = {}): Promise<AtomTagRecord[]> {
    return this.memoize(`tags:${cacheKey(query)}`, () => this.store.queryTags(query));
  }

  queryExtensions(query: ExtensionQuery = {}): Promise<ExtensionRecord[]> {
    return this.memoize(`extensions:${cacheKey(query)}`, () => this.store.queryExtensions(query));
  }

  queryProjections(query: ProjectionQuery = {}): Promise<ProjectionRecord[]> {
    return this.memoize(`projections:${cacheKey(query)}`, () => this.store.queryProjections(query));
  }

  async upsertProjection(record: ProjectionRecord): Promise<void> {
    await this.store.upsertProjection(record);
    this.clear();
  }

  async replaceProjections(namespace: string, records: ProjectionRecord[]): Promise<void> {
    await this.store.replaceProjections(namespace, records);
    this.clear();
  }

  async markProjectionDirty(query: ProjectionDirtyQuery): Promise<void> {
    await this.store.markProjectionDirty(query);
    this.clear();
  }

  stats(): Promise<IndexStats> {
    return this.memoize("stats", () => this.store.stats());
  }

  private memoize<T>(key: string, load: () => Promise<T>): Promise<T> {
    const generation = this.getGeneration();
    const cacheKey = `${generation}:${key}`;
    const entry = this.cache.get(cacheKey);
    if (entry) return entry.promise.then((value) => cloneValue(value) as T);

    let promise: Promise<T>;
    promise = load().catch((error) => {
      if (this.cache.get(cacheKey)?.promise === promise) this.cache.delete(cacheKey);
      throw error;
    });
    this.cache.set(cacheKey, { generation, promise });
    return promise.then((value) => cloneValue(value) as T);
  }
}

function cacheKey(value: unknown): string {
  return JSON.stringify(normalizeCacheValue(value));
}

function normalizeCacheValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    const normalized = value.map((item) => normalizeCacheValue(item));
    if (normalized.every((item) => item === null || typeof item !== "object")) {
      return [...normalized].map((item) => String(item)).sort();
    }
    return normalized;
  }
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, normalizeCacheValue(item)])
  );
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as T;
  }
  if (isPlainRecord(value)) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, cloneValue(item)])
    ) as T;
  }
  return value;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
