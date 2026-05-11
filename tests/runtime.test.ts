import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { SourceIndexer } from "../src/index/source-indexer";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine } from "../src/projection/projection-engine";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { IndexedDbIndexStore } from "../src/index/indexeddb-index-store";
import { IndexQueue } from "../src/indexer/IndexQueue";
import { extractMarkdownListTree, flattenListTree } from "../src/parser/list-tree";

Object.defineProperty(globalThis, "indexedDB", {
  value: indexedDB,
  configurable: true
});

describe("LifeOS IndexedDB runtime", () => {
  let store: MemoryIndexStore;
  let parser: MarkdownParserRuntime;

  beforeEach(async () => {
    store = new MemoryIndexStore();
    parser = new MarkdownParserRuntime();
    await store.open();
  });

  it("indexes sourceFiles, objects, atoms, links, tags, extensions, and projections", async () => {
    const snapshot = snapshotFromMarkdown("03 人物/小刘.md", `---
tags: [人物]
aliases: [Liu]
---
- [[钱包A]] 咖啡 20 元 BILL:2026-05-10 LIFE:7 SOURCE:[[订单001]] #记账
`);
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    assert.equal((await store.listSourceFiles()).length, 1);
    assert.equal((await store.queryObjects({ objectType: "person" })).length, 1);
    assert.equal((await store.queryAtoms({ atomType: "bill" })).length, 1);
    assert.equal((await store.queryLinks({ targetPath: "钱包A.md" })).length, 1);
    assert.equal((await store.queryTags({ tag: "记账" })).length, 1);
    assert.equal((await store.queryExtensions({ namespace: "wallet" })).length, 1);
    assert.equal((await store.queryExtensions({ namespace: "livingCost" })).length, 1);
    assert.equal((await store.queryExtensions({ namespace: "source" })).length, 1);
    assert.ok((await store.queryProjections({ namespace: "personSummary" })).length >= 1);
  });

  it("recognizes objects only from frontmatter supertags, not inline tags", async () => {
    const inlineOnly = snapshotFromMarkdown("01 日记/2026-05-10.md", "- 讨论 [[钱包A]] #钱包\n");
    const walletPage = snapshotFromMarkdown("钱包A.md", `---
tags: [钱包]
---
- 普通记录
`);
    await store.replaceFileIndex(inlineOnly.path, { ...(await parser.parse(inlineOnly)), extensions: [] });
    await store.replaceFileIndex(walletPage.path, { ...(await parser.parse(walletPage)), extensions: [] });

    assert.equal((await store.queryObjects({ objectType: "wallet" })).length, 1);
    assert.equal((await store.queryObjects({ sourcePath: inlineOnly.path })).length, 0);
  });

  it("keeps wallet protocol data in extensions instead of atom value fields", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[钱包A]] 午餐 35 元 BILL:2026-05-10 MULTI:3@105 LIFE:30\n");
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);

    assert.equal(parsed.atoms[0].value.amount, 35);
    assert.equal(Object.hasOwn(parsed.atoms[0].value, "installment"), false);
    assert.equal(extensions.some((extension) => extension.namespace === "wallet" && extension.payload.multiRule === "3@105"), true);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 30), true);
  });

  it("replaces only the changed file index", async () => {
    const a1 = snapshotFromMarkdown("A.md", "- [[钱包A]] 咖啡 20 元\n");
    const b1 = snapshotFromMarkdown("B.md", "- [[钱包B]] 茶 12 元\n");
    await store.replaceFileIndex(a1.path, { ...(await parser.parse(a1)), extensions: [] });
    await store.replaceFileIndex(b1.path, { ...(await parser.parse(b1)), extensions: [] });
    const a2 = snapshotFromMarkdown("A.md", "- [[钱包A]] 咖啡 22 元\n");
    await store.replaceFileIndex(a2.path, { ...(await parser.parse(a2)), extensions: [] });

    assert.equal((await store.queryAtoms({ sourcePath: "A.md" })).length, 1);
    assert.equal((await store.queryAtoms({ sourcePath: "B.md" })).length, 1);
    assert.equal((await store.queryAtoms({})).length, 2);
    assert.equal((await store.queryAtoms({ sourcePath: "A.md" }))[0].value.amount, 22);
  });

  it("consumer reads projections and does not require Markdown access", async () => {
    const wallet = snapshotFromMarkdown("钱包A.md", "---\ntags: [钱包]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[钱包A]] 咖啡 20 元 BILL:2026-05-10\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const dataset = await new LifeOSConsumers(store).wallet.collection();

    assert.equal(dataset.source, "projection");
    assert.equal(dataset.items.length, 1);
    assert.equal(dataset.items[0].name, "钱包A");
  });

  it("source indexer can rebuild from Markdown snapshots and delete derived rows", async () => {
    const indexer = new SourceIndexer({
      store,
      parser,
      batchSize: 10,
      getDiagnosticsBase: () => ({
        schemaVersion: 1,
        parserVersion: "0.1.0",
        contractFingerprint: "test",
        sourceFiles: 0,
        atoms: 0,
        objects: 0,
        extensions: 0,
        projections: 0,
        dirtyProjections: 0
      })
    });
    const snapshot = snapshotFromMarkdown("钱包A.md", "---\ntags: [钱包]\n---\n- test\n");
    await indexer.reindexSnapshot(snapshot);
    await indexer.deleteFile(snapshot.path);

    assert.equal((await store.queryObjects({})).length, 0);
    assert.equal((await store.getSourceFile(snapshot.path))?.status, "deleted");
  });

  it("IndexedDB store opens, writes, queries, and resets", async () => {
    const idbStore = new IndexedDbIndexStore(`test-${Date.now()}`);
    await idbStore.open();
    const snapshot = snapshotFromMarkdown("钱包A.md", "---\ntags: [钱包]\n---\n- test\n");
    await idbStore.replaceFileIndex(snapshot.path, { ...(await parser.parse(snapshot)), extensions: [] });

    assert.equal((await idbStore.queryObjects({ objectType: "wallet" })).length, 1);
    await idbStore.reset();
    assert.equal((await idbStore.queryObjects({})).length, 0);
    await idbStore.close();
  });

  it("extracts nested markdown list tree with line and block refs", () => {
    const tree = extractMarkdownListTree("- parent ^a\n  - child\n- peer\n");
    const flat = flattenListTree(tree);
    assert.equal(tree.length, 2);
    assert.equal(tree[0].children.length, 1);
    assert.equal(flat[0].line, 1);
    assert.equal(flat[0].blockId, "a");
    assert.equal(flat[1].parent?.text, "parent");
  });

  it("dedupes queued files and supports pause resume", async () => {
    const queue = new IndexQueue<{ path: string }>(2);
    const visited: string[] = [];
    queue.enqueue({ path: "A.md" });
    queue.enqueue({ path: "A.md" });
    queue.enqueue({ path: "B.md" });
    assert.equal(queue.state().pending, 2);
    queue.pause();
    await queue.drain(async (item) => {
      visited.push(item.path);
    });
    assert.equal(visited.length, 0);
    queue.resume();
    await queue.drain(async (item) => {
      visited.push(item.path);
    });
    assert.deepEqual(visited.sort(), ["A.md", "B.md"]);
  });
});
