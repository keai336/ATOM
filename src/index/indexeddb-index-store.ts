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

  constructor(private readonly vaultIndexId: string) {}

  async open(): Promise<void> {
    if (this.db) return;
    const indexedDb = globalThis.indexedDB;
    if (!indexedDb) throw new Error("IndexedDB is not available");

    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDb.open(`lifeos-index-${this.vaultIndexId}`, INDEX_SCHEMA_VERSION);
      request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = () => {
        const db = request.result;
        ensureObjectStore(db, "sourceFiles", "path", [
          "mtime",
          "contentHash",
          "status"
        ]);
        ensureObjectStore(db, "objects", "objectId", [
          "objectType",
          "supertag",
          "sourcePath",
          "name"
        ]);
        ensureObjectStore(db, "atoms", "atomId", [
          "atomType",
          "sourcePath",
          "occurredAt",
          "sourceHash"
        ]);
        ensureObjectStore(db, "atomLinks", "id", [
          "atomId",
          "targetPath",
          "role"
        ]);
        ensureObjectStore(db, "atomTags", "id", [
          "atomId",
          "tag",
          "role"
        ]);
        ensureObjectStore(db, "extensions", "extensionId", [
          "ownerId",
          "ownerType",
          "namespace",
          "version"
        ]);
        ensureObjectStore(db, "projections", "projectionId", [
          "namespace",
          "key",
          "ownerId",
          "dirty"
        ]);
        ensureObjectStore(db, "meta", "key", []);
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
    await this.transaction(["sourceFiles", "objects", "atoms", "atomLinks", "atomTags", "extensions"], "readwrite", (stores) => {
      deleteByPredicate(stores.get("objects"), (record: ObjectRecord) => record.sourcePath === sourcePath);
      const deletedAtomIds = new Set<string>();
      deleteByPredicate(stores.get("atoms"), (record: AtomRecord) => {
        if (record.sourcePath !== sourcePath) return false;
        deletedAtomIds.add(record.atomId);
        return true;
      });
      deleteByPredicate(stores.get("atomLinks"), (record: AtomLinkRecord) => deletedAtomIds.has(record.atomId));
      deleteByPredicate(stores.get("atomTags"), (record: AtomTagRecord) => deletedAtomIds.has(record.atomId));
      deleteByPredicate(stores.get("extensions"), (record: ExtensionRecord) => deletedAtomIds.has(record.ownerId) || record.payload.sourcePath === sourcePath);
      stores.get("sourceFiles")?.put(data.sourceFile);
      for (const object of data.objects) stores.get("objects")?.put(object);
      for (const atom of data.atoms) stores.get("atoms")?.put(atom);
      for (const link of data.links) stores.get("atomLinks")?.put(link);
      for (const tag of data.tags) stores.get("atomTags")?.put(tag);
      for (const extension of data.extensions) stores.get("extensions")?.put(extension);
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
    return (await this.all<ObjectRecord>("objects")).filter((record) => matchObject(record, query));
  }

  async queryAtoms(query: AtomQuery = {}): Promise<AtomRecord[]> {
    return (await this.all<AtomRecord>("atoms")).filter((record) => matchAtom(record, query));
  }

  async queryLinks(query: LinkQuery = {}): Promise<AtomLinkRecord[]> {
    return (await this.all<AtomLinkRecord>("atomLinks")).filter((record) => matchLink(record, query));
  }

  async queryTags(query: TagQuery = {}): Promise<AtomTagRecord[]> {
    return (await this.all<AtomTagRecord>("atomTags")).filter((record) => matchTag(record, query));
  }

  async queryExtensions(query: ExtensionQuery = {}): Promise<ExtensionRecord[]> {
    return (await this.all<ExtensionRecord>("extensions")).filter((record) => matchExtension(record, query));
  }

  async queryProjections(query: ProjectionQuery = {}): Promise<ProjectionRecord[]> {
    return (await this.all<ProjectionRecord>("projections")).filter((record) => matchProjection(record, query));
  }

  async upsertProjection(record: ProjectionRecord): Promise<void> {
    await this.put("projections", record);
  }

  async markProjectionDirty(query: ProjectionDirtyQuery): Promise<void> {
    const projections = await this.queryProjections({});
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
    return this.request<T | undefined>(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).get(key))
      .then((result) => result ?? null);
  }

  private async put<T>(storeName: StoreName, value: T): Promise<void> {
    await this.request(this.requireDb().transaction(storeName, "readwrite").objectStore(storeName).put(value));
  }

  private async all<T>(storeName: StoreName): Promise<T[]> {
    return this.request<T[]>(this.requireDb().transaction(storeName, "readonly").objectStore(storeName).getAll());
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
}

function ensureObjectStore(db: IDBDatabase, name: StoreName, keyPath: string, indexes: string[]): void {
  if (db.objectStoreNames.contains(name)) return;
  const store = db.createObjectStore(name, { keyPath });
  for (const indexName of indexes) {
    if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName, { unique: false });
  }
}

function deleteByPredicate<T>(store: IDBObjectStore | undefined, predicate: (record: T) => boolean): void {
  if (!store) return;
  const cursorRequest = store.openCursor();
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (!cursor) return;
    if (predicate(cursor.value as T)) cursor.delete();
    cursor.continue();
  };
}
