import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { indexedDB } from "fake-indexeddb";

import { IndexedDbIndexStore } from "../src/index/indexeddb-index-store";
import type { AtomLinkRecord, AtomRecord, AtomTagRecord, ExtensionRecord, FileIndexResult, ObjectRecord, SourceFileRecord } from "../src/types";

Object.defineProperty(globalThis, "indexedDB", {
  value: indexedDB,
  configurable: true
});

describe("IndexedDbIndexStore", () => {
  it("coalesces same-source batch replacements so the latest index wins", async () => {
    const store = await openStore();
    try {
      const sourcePath = "journal/day.md";
      await Promise.all([
        store.replaceFileIndex(sourcePath, fileIndex(sourcePath, "old")),
        store.replaceFileIndex(sourcePath, fileIndex(sourcePath, "new"))
      ]);

      assert.equal((await store.getSourceFile(sourcePath))?.contentHash, "hash-new");
      assert.deepEqual((await store.queryObjects({ sourcePath })).map((record) => record.objectId), ["object-new"]);
      assert.deepEqual((await store.queryAtoms({ sourcePath })).map((record) => record.atomId), ["atom-new"]);
      assert.deepEqual((await store.queryLinks({ sourcePath })).map((record) => record.id), ["link-new"]);
      assert.deepEqual((await store.queryTags({ sourcePath })).map((record) => record.id), ["tag-new"]);
      assert.deepEqual((await store.queryExtensions({ sourcePath })).map((record) => record.extensionId), ["extension-new"]);
    } finally {
      await store.close();
    }
  });

  it("coalesces same-source replace and delete batches without leaving stale records", async () => {
    const store = await openStore();
    try {
      const sourcePath = "journal/delete.md";
      await store.replaceFileIndex(sourcePath, fileIndex(sourcePath, "initial"));

      await Promise.all([
        store.replaceFileIndex(sourcePath, fileIndex(sourcePath, "stale")),
        store.deleteFileIndex(sourcePath)
      ]);

      assert.equal((await store.getSourceFile(sourcePath))?.status, "deleted");
      assert.equal((await store.queryObjects({ sourcePath })).length, 0);
      assert.equal((await store.queryAtoms({ sourcePath })).length, 0);
      assert.equal((await store.queryLinks({ sourcePath })).length, 0);
      assert.equal((await store.queryTags({ sourcePath })).length, 0);
      assert.equal((await store.queryExtensions({ sourcePath })).length, 0);
    } finally {
      await store.close();
    }
  });

  it("waits for queued batch replacements before closing", async () => {
    const store = await openStore();
    const replacement = store.replaceFileIndex("journal/closing.md", fileIndex("journal/closing.md", "closing"));

    await store.close();
    await replacement;
    await assert.rejects(
      store.replaceFileIndex("journal/closed.md", fileIndex("journal/closed.md", "closed")),
      /IndexStore is not open/
    );
  });
});

async function openStore(): Promise<IndexedDbIndexStore> {
  const store = new IndexedDbIndexStore(`indexeddb-store-test-${Date.now()}-${Math.random()}`);
  await store.open();
  return store;
}

function fileIndex(sourcePath: string, suffix: string): FileIndexResult {
  return {
    sourceFile: sourceFile(sourcePath, suffix),
    objects: [objectRecord(sourcePath, suffix)],
    atoms: [atomRecord(sourcePath, suffix)],
    links: [linkRecord(sourcePath, suffix)],
    tags: [tagRecord(sourcePath, suffix)],
    extensions: [extensionRecord(sourcePath, suffix)]
  };
}

function sourceFile(path: string, suffix: string): SourceFileRecord {
  return {
    path,
    mtime: 1,
    size: suffix.length,
    contentHash: `hash-${suffix}`,
    indexedAt: 1,
    parserVersion: "test",
    contractFingerprint: "test",
    schemaVersion: 4,
    status: "indexed"
  };
}

function objectRecord(sourcePath: string, suffix: string): ObjectRecord {
  return {
    objectId: `object-${suffix}`,
    objectType: "project",
    supertag: "项目",
    sourcePath,
    name: `Project ${suffix}`,
    aliases: [],
    props: {},
    sourceHash: `hash-${suffix}`
  };
}

function atomRecord(sourcePath: string, suffix: string): AtomRecord {
  return {
    atomId: `atom-${suffix}`,
    atomType: "event",
    sourcePath,
    text: `Event ${suffix}`,
    cleanText: `Event ${suffix}`,
    displayText: `Event ${suffix}`,
    displayParts: [{ type: "text", text: `Event ${suffix}` }],
    value: {},
    rawText: `Event ${suffix}`,
    sourceHash: `hash-${suffix}`,
    parserVersion: "test"
  };
}

function linkRecord(sourcePath: string, suffix: string): AtomLinkRecord {
  return {
    id: `link-${suffix}`,
    atomId: `atom-${suffix}`,
    sourcePath,
    targetPath: `target-${suffix}.md`,
    targetName: `Target ${suffix}`,
    role: "object",
    position: 0
  };
}

function tagRecord(sourcePath: string, suffix: string): AtomTagRecord {
  return {
    id: `tag-${suffix}`,
    atomId: `atom-${suffix}`,
    sourcePath,
    tag: `tag-${suffix}`,
    role: "content"
  };
}

function extensionRecord(sourcePath: string, suffix: string): ExtensionRecord {
  return {
    extensionId: `extension-${suffix}`,
    ownerType: "atom",
    ownerId: `atom-${suffix}`,
    sourcePath,
    namespace: "test",
    version: "1",
    payload: { suffix },
    warnings: [],
    sourceHash: `hash-${suffix}`,
    updatedAt: 1
  };
}
