import { INDEX_SCHEMA_VERSION } from "../constants";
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
  matchTag,
  STORE_NAMES,
  type StoreName
} from "./index-store";

export class IndexedDbIndexStore implements IndexStore {
  private db: IDBDatabase | null = null;
  private writeQueue: Array<{
    sourcePath: string;
    data: FileIndexResult;
    resolve: () => void;
    reject: (err: any) => void;
  }> = [];
  private isWriteScheduled = false;

  constructor(private readonly vaultIndexId: string) {}

  async open(): Promise<void> {
    if (this.db) return;
    const indexedDb = globalThis.indexedDB;
    if (!indexedDb) throw new Error("IndexedDB is not available");

    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDb.open(`atom-index-${this.vaultIndexId}`, INDEX_SCHEMA_VERSION);
      request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = () => {
        const db = request.result;
        const tx = request.transaction;
        if (!tx) throw new Error("IndexedDB upgrade transaction unavailable");
        ensureObjectStore(db, tx, "sourceFiles", "path", [
          "mtime",
          "contentHash",
          "status"
        ]);
        ensureObjectStore(db, tx, "objects", "objectId", [
          "objectType",
          "supertag",
          "sourcePath",
          "name"
        ]);
        ensureObjectStore(db, tx, "atoms", "atomId", [
          "atomType",
          "sourcePath",
          "occurredAt",
          "sourceHash"
        ]);
        ensureObjectStore(db, tx, "atomLinks", "id", [
          "atomId",
          "sourcePath",
          "targetPath",
          "targetName",
          "role"
        ]);
        ensureObjectStore(db, tx, "atomTags", "id", [
          "atomId",
          "sourcePath",
          "tag",
          "role"
        ]);
        ensureObjectStore(db, tx, "extensions", "extensionId", [
          "ownerId",
          "sourcePath",
          "ownerType",
          "namespace",
          "version"
        ]);
        ensureObjectStore(db, tx, "projectionDependencies", "projectionDependencyId", [
          "dependency",
          "projectionId",
          "namespace",
          "ownerId"
        ]);
        ensureObjectStore(db, tx, "projections", "projectionId", [
          "namespace",
          "key",
          "ownerId",
          "dirty"
        ]);
        ensureObjectStore(db, tx, "meta", "key", []);
      };
    });
  }

  async close(): Promise<void> {
    this.db?.close();
    this.db = null;
  }

  async reset(): Promise<void> {
    const db = this.requireDb();
    await this.transaction(STORE_NAMES, "readwrite", (stores) => {
      for (const store of stores.values()) store.clear();
    });
    await this.setMeta("schemaVersion", db.version);
  }

  async getMeta<T>(key: string): Promise<T | null> {
    const record = await this.get<MetaRecord>("meta", key);
    return record ? (record.value as T) : null;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    await this.put("meta", { key, value });
  }

  async upsertSourceFile(record: SourceFileRecord): Promise<void> {
    await this.put("sourceFiles", record);
  }

  async getSourceFile(path: string): Promise<SourceFileRecord | null> {
    return this.get<SourceFileRecord>("sourceFiles", path);
  }

  async listSourceFiles(): Promise<SourceFileRecord[]> {
    return this.all<SourceFileRecord>("sourceFiles");
  }

  async replaceFileIndex(sourcePath: string, data: FileIndexResult): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.writeQueue.push({ sourcePath, data, resolve, reject });
      this.scheduleBatchWrite();
    });
  }

  private scheduleBatchWrite(): void {
    if (this.isWriteScheduled) return;
    this.isWriteScheduled = true;
    Promise.resolve().then(async () => {
      this.isWriteScheduled = false;
      const batch = this.writeQueue;
      this.writeQueue = [];
      if (!batch.length) return;
      try {
        await this.executeBatchWrite(batch);
        for (const item of batch) item.resolve();
      } catch (err) {
        for (const item of batch) item.reject(err);
      }
    });
  }

  private async executeBatchWrite(batch: Array<{ sourcePath: string; data: FileIndexResult }>): Promise<void> {
    const db = this.requireDb();
    const storesList = ["sourceFiles", "objects", "atoms", "atomLinks", "atomTags", "extensions"] as const;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...storesList], "readwrite");
      const stores = new Map<string, IDBObjectStore>();
      for (const name of storesList) stores.set(name, tx.objectStore(name));
      for (const item of batch) {
        const { sourcePath, data } = item;
        stores.get("sourceFiles")?.put(data.sourceFile);
        queueReplaceBySourcePath(stores.get("objects"), sourcePath, data.objects);
        queueReplaceBySourcePath(stores.get("atoms"), sourcePath, data.atoms);
        queueReplaceBySourcePath(stores.get("atomLinks"), sourcePath, data.links);
        queueReplaceBySourcePath(stores.get("atomTags"), sourcePath, data.tags);
        queueReplaceBySourcePath(stores.get("extensions"), sourcePath, data.extensions);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB batch write transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB batch write transaction aborted"));
    });
  }

  async deleteFileIndex(sourcePath: string): Promise<void> {
    const deleted: SourceFileRecord = {
      path: sourcePath,
      mtime: 0,
      size: 0,
      contentHash: "",
      indexedAt: Date.now(),
      parserVersion: "",
      contractFingerprint: "",
      schemaVersion: 0,
      status: "deleted"
    };
    await this.replaceFileIndex(sourcePath, {
      sourceFile: deleted,
      objects: [],
      atoms: [],
      links: [],
      tags: [],
      extensions: []
    });
  }

  async queryObjects(query: ObjectQuery = {}): Promise<ObjectRecord[]> {
    if (query.objectIds?.length) return (await this.getMany<ObjectRecord>("objects", query.objectIds)).filter((record) => matchObject(record, { ...query, objectIds: undefined }));
    const indexed = await this.firstIndexedQuery<ObjectRecord>("objects", [
      ["sourcePath", query.sourcePath],
      ["objectType", query.objectType],
      ["supertag", query.supertag]
    ]);
    return indexed.filter((record) => matchObject(record, query));
  }

  async queryAtoms(query: AtomQuery = {}): Promise<AtomRecord[]> {
    if (query.atomIds?.length) return (await this.getMany<AtomRecord>("atoms", query.atomIds)).filter((record) => matchAtom(record, { ...query, atomIds: undefined }));
    const indexed = await this.firstIndexedQuery<AtomRecord>("atoms", [
      ["sourcePath", query.sourcePath],
      ["atomType", query.atomType]
    ]);
    return indexed.filter((record) => matchAtom(record, query));
  }

  async queryLinks(query: LinkQuery = {}): Promise<AtomLinkRecord[]> {
    if (query.atomIds?.length) return (await this.getManyByIndex<AtomLinkRecord>("atomLinks", "atomId", query.atomIds)).filter((record) => matchLink(record, { ...query, atomIds: undefined }));
    if (query.sourcePath) return (await this.allByIndex<AtomLinkRecord>("atomLinks", "sourcePath", query.sourcePath)).filter((record) => matchLink(record, query));
    const indexed = await this.firstIndexedQuery<AtomLinkRecord>("atomLinks", [
      ["atomId", query.atomId],
      ["sourcePath", query.sourcePath],
      ["targetPath", query.targetPath],
      ["targetName", query.targetName],
      ["role", query.role]
    ]);
    return indexed.filter((record) => matchLink(record, query));
  }

  async queryTags(query: TagQuery = {}): Promise<AtomTagRecord[]> {
    if (query.atomIds?.length) return (await this.getManyByIndex<AtomTagRecord>("atomTags", "atomId", query.atomIds)).filter((record) => matchTag(record, { ...query, atomIds: undefined }));
    if (query.sourcePath) return (await this.allByIndex<AtomTagRecord>("atomTags", "sourcePath", query.sourcePath)).filter((record) => matchTag(record, query));
    const indexed = await this.firstIndexedQuery<AtomTagRecord>("atomTags", [
      ["atomId", query.atomId],
      ["sourcePath", query.sourcePath],
      ["tag", query.tag],
      ["role", query.role]
    ]);
    return indexed.filter((record) => matchTag(record, query));
  }

  async queryExtensions(query: ExtensionQuery = {}): Promise<ExtensionRecord[]> {
    if (query.ownerIds?.length) return (await this.getManyByIndex<ExtensionRecord>("extensions", "ownerId", query.ownerIds)).filter((record) => matchExtension(record, { ...query, ownerIds: undefined }));
    if (query.sourcePath) return (await this.allByIndex<ExtensionRecord>("extensions", "sourcePath", query.sourcePath)).filter((record) => matchExtension(record, query));
    const indexed = await this.firstIndexedQuery<ExtensionRecord>("extensions", [
      ["ownerId", query.ownerId],
      ["sourcePath", query.sourcePath],
      ["namespace", query.namespace],
      ["ownerType", query.ownerType],
      ["version", query.version]
    ]);
    return indexed.filter((record) => matchExtension(record, query));
  }

  async queryProjections(query: ProjectionQuery = {}): Promise<ProjectionRecord[]> {
    const indexed = await this.firstIndexedQuery<ProjectionRecord>("projections", [
      ["ownerId", query.ownerId],
      ["namespace", query.namespace],
      ["key", query.key]
    ]);
    return indexed.filter((record) => matchProjection(record, query));
  }

  async upsertProjection(record: ProjectionRecord): Promise<void> {
    await this.transaction(["projections"], "readwrite", (stores) => {
      stores.get("projections")?.put(record);
    });
  }

  async replaceProjections(namespace: string, records: ProjectionRecord[]): Promise<void> {
    const normalizedNamespace = namespace.trim();
    await new Promise<void>((resolve, reject) => {
      const tx = this.requireDb().transaction(["projections"], "readwrite");
      const store = tx.objectStore("projections");
      const index = store.index("namespace");
      const request = index.getAllKeys(normalizedNamespace);
      request.onsuccess = () => {
        const keys = normalizeIndexedDbKeys(request.result ?? []);
        for (const key of keys) store.delete(key);
        for (const record of records) store.put({ ...record, namespace: normalizedNamespace });
      };
      request.onerror = () => reject(request.error ?? new Error("IndexedDB projection replace key lookup failed"));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }

  async markProjectionDirty(query: ProjectionDirtyQuery): Promise<void> {
    const projections = await this.queryProjections({
      namespace: query.namespace,
      ownerId: query.ownerId
    });
    await this.transaction(["projections"], "readwrite", (stores) => {
      const store = stores.get("projections");
      for (const projection of projections) {
        if (matchProjectionDirty(projection, query)) store?.put({ ...projection, dirty: true });
      }
    });
  }

  async stats(): Promise<IndexStats> {
    const [sourceFiles, atoms, objects, extensions, projections] = await Promise.all([
      this.all<SourceFileRecord>("sourceFiles"),
      this.all<AtomRecord>("atoms"),
      this.all<ObjectRecord>("objects"),
      this.all<ExtensionRecord>("extensions"),
      this.all<ProjectionRecord>("projections")
    ]);
    return {
      sourceFiles: sourceFiles.length,
      atoms: atoms.length,
      objects: objects.length,
      extensions: extensions.length,
      projections: projections.length,
      dirtyProjections: projections.filter((record) => record.dirty).length
    };
  }

  private requireDb(): IDBDatabase {
    if (!this.db) throw new Error("IndexStore is not open");
    return this.db;
  }

  private async get<T>(storeName: StoreName, key: IDBValidKey): Promise<T | null> {
    if (!isValidIndexedDbKey(key)) return null;
    return this.request<T | undefined>(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).get(key))
      .then((result) => result ?? null);
  }

  private async getMany<T>(storeName: StoreName, keys: IDBValidKey[]): Promise<T[]> {
    const uniqueKeys = normalizeIndexedDbKeys(keys);
    if (!uniqueKeys.length) return [];
    return new Promise<T[]>((resolve, reject) => {
      const tx = this.requireDb().transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const rows: T[] = [];
      let pending = uniqueKeys.length;
      
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB getMany failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB getMany aborted"));
      
      for (const key of uniqueKeys) {
        const req = store.get(key);
        req.onsuccess = () => {
          if (req.result !== undefined && req.result !== null) rows.push(req.result as T);
          pending--;
          if (pending === 0) resolve(rows);
        };
        req.onerror = () => {
          pending--;
          if (pending === 0) resolve(rows);
        };
      }
    });
  }

  private async put<T>(storeName: StoreName, value: T): Promise<void> {
    await this.request(this.requireDb().transaction(storeName, "readwrite").objectStore(storeName).put(value));
  }

  private async all<T>(storeName: StoreName): Promise<T[]> {
    return this.request<T[]>(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).getAll());
  }

  private async allByIndex<T>(storeName: StoreName, indexName: string, value: IDBValidKey): Promise<T[]> {
    const store = this.requireDb().transaction(storeName, "readonly").objectStore(storeName);
    if (!store.indexNames.contains(indexName)) return this.all<T>(storeName);
    if (!isValidIndexedDbKey(value)) return [];
    return this.request<T[]>(store.index(indexName).getAll(value));
  }

  private async getManyByIndex<T>(storeName: StoreName, indexName: string, values: IDBValidKey[]): Promise<T[]> {
    const uniqueValues = normalizeIndexedDbKeys(values);
    if (!uniqueValues.length) return [];
    const db = this.requireDb();
    if (!db.transaction(storeName, "readonly").objectStore(storeName).indexNames.contains(indexName)) {
      return this.all<T>(storeName);
    }
    return new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const index = store.index(indexName);
      const rows: T[] = [];
      let pending = uniqueValues.length;
      
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB getManyByIndex failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB getManyByIndex aborted"));
      
      for (const value of uniqueValues) {
        const req = index.getAll(value);
        req.onsuccess = () => {
          if (Array.isArray(req.result)) rows.push(...(req.result as T[]));
          pending--;
          if (pending === 0) resolve(rows);
        };
        req.onerror = () => {
          pending--;
          if (pending === 0) resolve(rows);
        };
      }
    });
  }

  private async firstIndexedQuery<T>(
    storeName: StoreName,
    candidates: Array<[string, unknown]>
  ): Promise<T[]> {
    const candidate = candidates.find(([, value]) => isValidIndexedDbKey(value));
    if (!candidate) return this.all<T>(storeName);
    return this.allByIndex<T>(storeName, candidate[0], candidate[1] as IDBValidKey);
  }

  private async request<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
    });
  }

  private async transaction(
    storeNames: readonly StoreName[],
    mode: IDBTransactionMode,
    run: (stores: Map<StoreName, IDBObjectStore>) => void
  ): Promise<void> {
    const tx = this.requireDb().transaction([...storeNames], mode);
    const stores = new Map<StoreName, IDBObjectStore>();
    for (const name of storeNames) stores.set(name, tx.objectStore(name));
    run(stores);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }

  private async deleteByIndexValue<T>(storeName: StoreName, indexName: string, value: IDBValidKey): Promise<void> {
    if (!isValidIndexedDbKey(value)) return;
    const tx = this.requireDb().transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const index = store.indexNames.contains(indexName) ? store.index(indexName) : null;
    if (!index) {
      await this.deleteFromStore<T>(storeName, (record) => matchIndexedRecord(record, indexName, value));
      return;
    }
    const cursorRequest = index.openCursor(value);
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    await new Promise<void>((resolve, reject) => {
      cursorRequest.onerror = () => reject(cursorRequest.error ?? new Error("IndexedDB cursor failed"));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }

  private async deleteFromStore<T>(storeName: StoreName, predicate: (record: T) => boolean): Promise<void> {
    const tx = this.requireDb().transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if (predicate(cursor.value as T)) cursor.delete();
      cursor.continue();
    };
    await new Promise<void>((resolve, reject) => {
      cursorRequest.onerror = () => reject(cursorRequest.error ?? new Error("IndexedDB cursor failed"));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }

}

function matchIndexedRecord<T>(record: T, indexName: string, value: IDBValidKey): boolean {
  if (indexName === "sourcePath") return (record as { sourcePath?: string }).sourcePath === value;
  if (indexName === "atomId") return (record as { atomId?: string }).atomId === value;
  if (indexName === "ownerId") return (record as { ownerId?: string }).ownerId === value;
  return false;
}

function normalizeIndexedDbKeys(values: readonly unknown[]): IDBValidKey[] {
  const unique = new Set<IDBValidKey>();
  for (const value of values) {
    if (isValidIndexedDbKey(value)) unique.add(value);
  }
  return [...unique];
}

function isValidIndexedDbKey(value: unknown): value is IDBValidKey {
  if (value === undefined || value === null) return false;
  const indexedDb = globalThis.indexedDB;
  if (!indexedDb || typeof indexedDb.cmp !== "function") {
    return typeof value === "string" || typeof value === "number" || value instanceof Date;
  }
  try {
    indexedDb.cmp(value as IDBValidKey, value as IDBValidKey);
    return true;
  } catch {
    return false;
  }
}

function ensureObjectStore(db: IDBDatabase, tx: IDBTransaction, name: StoreName, keyPath: string, indexes: string[]): void {
  const store = db.objectStoreNames.contains(name)
    ? tx.objectStore(name)
    : db.createObjectStore(name, { keyPath });
  for (const indexName of indexes) {
    if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName, { unique: false });
  }
}

function queueReplaceBySourcePath<T extends { sourcePath?: string }>(store: IDBObjectStore | undefined, sourcePath: string, records: T[]): void {
  if (!store) return;
  if (!store.indexNames.contains("sourcePath")) {
    for (const record of records) store.put(record);
    return;
  }
  const request = store.index("sourcePath").getAllKeys(sourcePath);
  request.onsuccess = () => {
    const keys = normalizeIndexedDbKeys(request.result ?? []);
    for (const key of keys) store.delete(key);
    for (const record of records) store.put(record);
  };
}
