import { IndexedDbIndexStore } from "./indexeddb-index-store";
import type { IndexStore } from "./index-store";
import { MemoryIndexStore } from "./memory-index-store";

export async function createIndexStore(vaultIndexId: string): Promise<{ store: IndexStore; backend: "indexeddb" | "memory" }> {
  if (globalThis.indexedDB) {
    try {
      const store = new IndexedDbIndexStore(vaultIndexId);
      await store.open();
      return { store, backend: "indexeddb" };
    } catch (error) {
      console.warn("LifeOS IndexedDB unavailable, falling back to memory store", error);
    }
  }
  const store = new MemoryIndexStore();
  await store.open();
  return { store, backend: "memory" };
}

