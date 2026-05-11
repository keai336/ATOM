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
import { applyFilterBar, clearFilterState, loadFilterState, saveFilterState } from "../src/view/filter-bar";
import { registerDefaultViews } from "../src/view/views";
import { ViewRegistry } from "../src/view/view-registry";
import type { ExtensionRecord } from "../src/types";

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

  it("wallet profile dataset includes config, kpis, transactions, related events, and extensions", async () => {
    const wallet = snapshotFromMarkdown("钱包A.md", "---\ntags: [钱包]\n信用额度: 1000\n初始余额: 50\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[钱包A]] 咖啡 #记账\n  - -20\n  - BILL:2026-05-10\n- [[钱包A]] 复盘\n  - 1, 1\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const walletObject = (await store.queryObjects({ objectType: "wallet" }))[0];
    const dataset = await new LifeOSConsumers(store).wallet.profile(walletObject.objectId);
    const profile = dataset.items[0] as {
      config: Record<string, unknown>;
      kpis: Record<string, number>;
      transactions: unknown[];
      relatedEvents: unknown[];
      extensions: ExtensionRecord[];
    };

    assert.equal(profile.config.creditLimit, 1000);
    assert.equal(profile.kpis.net, -20);
    assert.equal(profile.transactions.length, 1);
    assert.equal(profile.relatedEvents.length, 1);
    assert.ok(profile.extensions.some((extension) => extension.namespace === "walletConfig"));
  });

  it("profile consumers resolve object selectors by path and name", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/样例信用卡.md", "---\ntags: [钱包]\n信用额度: 1000\n---\n");
    const project = snapshotFromMarkdown("04 项目/验收项目.md", "---\ntags: [项目]\n状态: 进行中\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-11.md", "- [[03 人物/钱包/样例信用卡|样例信用卡]] 会员 #记账\n  - -365\n  - BILL:2026-05-11; LIFE:365\n- [[04 项目/验收项目|验收项目]] 写报告\n  - 2, 1\n");
    for (const snapshot of [wallet, project, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const consumers = new LifeOSConsumers(store);

    const walletDataset = await consumers.wallet.profile({ path: "03 人物/钱包/样例信用卡.md" });
    const projectDataset = await consumers.project.profile({ name: "验收项目" });

    assert.equal((walletDataset.items[0] as { transactions: unknown[] }).transactions.length, 1);
    assert.equal((projectDataset.items[0] as { events: unknown[] }).events.length, 1);
    assert.equal(projectDataset.metrics?.totalTime, 2);
  });

  it("default plugin views render acceptance datasets from registered view types", async () => {
    const snapshots = [
      snapshotFromMarkdown("03 人物/钱包/样例信用卡.md", "---\ntags: [钱包]\n信用额度: 1000\n---\n"),
      snapshotFromMarkdown("03 人物/人/小明.md", "---\ntags: [人物]\n关系: friend\n---\n"),
      snapshotFromMarkdown("04 项目/验收项目.md", "---\ntags: [项目]\n状态: 进行中\n---\n"),
      snapshotFromMarkdown("04 项目/插件任务验收.md", "---\ntags: [任务]\n状态: 进行中\n---\n"),
      snapshotFromMarkdown("01 日记/2026-05-11.md", "- [[03 人物/钱包/样例信用卡|样例信用卡]] 午餐 #记账 #餐饮\n  - -38\n  - BILL:2026-05-11\n- 和 [[03 人物/人/小明|小明]] 讨论验收\n  - 2, 1\n- [[04 项目/验收项目|验收项目]]\n  - 替换默认视图\n    - 1, 0\n- [[04 项目/插件任务验收|插件任务验收]] 检查渲染\n  - 1, 1\n")
    ];
    for (const snapshot of snapshots) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const registry = new ViewRegistry();
    registerDefaultViews(registry, async () => ({
      schemaVersion: 1,
      parserVersion: "test",
      contractFingerprint: "test",
      sourceFiles: snapshots.length,
      atoms: (await store.queryAtoms({})).length,
      objects: (await store.queryObjects({})).length,
      extensions: (await store.queryExtensions({})).length,
      projections: (await store.queryProjections({})).length,
      dirtyProjections: 0,
      queuePending: 0,
      queueCompleted: 0,
      lastIndexDuration: 0,
      errors: [],
      warnings: []
    }));
    const app = { workspace: { openLinkText: async () => undefined } };
    const context = { app, consumers: new LifeOSConsumers(store) } as never;
    const cases: Array<[string, Record<string, string>, string]> = [
      ["wallet-collection", {}, "样例信用卡"],
      ["person-compass", {}, "小明"],
      ["project-compass", {}, "验收项目"],
      ["task-compass", {}, "插件任务验收"],
      ["wallet-profile", { path: "03 人物/钱包/样例信用卡.md" }, "-38"],
      ["person-profile", { path: "03 人物/人/小明.md" }, "讨论验收"],
      ["project-profile", { path: "04 项目/验收项目.md" }, "替换默认视图"],
      ["finance-analysis", {}, "餐饮"],
      ["living-cost", {}, "count"]
    ];

    for (const [view, params, expectedText] of cases) {
      const container = new FakeElement("div");
      await registry.render(view, container as never, context, params);
      assert.match(container.text(), new RegExp(escapeRegExp(expectedText)));
    }
  });

  it("object profile consumers expose metrics, transactions, events, and config extensions", async () => {
    const project = snapshotFromMarkdown("项目A.md", "---\ntags: [项目]\n状态: 进行中\n预算: 500\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[项目A]] 评审\n  - 2, 1\n- [[钱包A]] 原型工具 [[项目A]] #记账\n  - -120\n");
    for (const snapshot of [project, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const projectObject = (await store.queryObjects({ objectType: "project" }))[0];
    const dataset = await new LifeOSConsumers(store).project.profile(projectObject.objectId);
    const profile = dataset.items[0] as {
      config: Record<string, unknown>;
      transactions: unknown[];
      events: unknown[];
    };

    assert.equal(profile.config.status, "进行中");
    assert.equal(profile.transactions.length, 1);
    assert.equal(profile.events.length, 1);
    assert.equal(dataset.metrics?.transactions, 1);
    assert.equal(dataset.metrics?.events, 1);
    assert.equal(dataset.metrics?.totalTime, 2);
  });

  it("finance projections and consumer exclude transfer rows from analysis summaries", async () => {
    const diary = snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[钱包A]] 午餐 #记账 #餐饮\n  - -30\n  - BILL:2026-05-10\n- [[钱包A]] 工资 #记账 #收入\n  - 100\n  - BILL:2026-05-10\n- [[钱包A]] 转到现金 #记账 #转账\n  - -50\n  - BILL:2026-05-10\n");
    const parsed = await parser.parse(diary);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(diary.path, { ...parsed, extensions });
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const consumers = new LifeOSConsumers(store);
    const overview = await consumers.finance.overview();
    const daily = await consumers.finance.dailySummary();
    const category = await consumers.finance.categoryBreakdown();

    assert.equal(overview.metrics?.income, 100);
    assert.equal(overview.metrics?.expense, -30);
    assert.equal(overview.metrics?.net, 70);
    assert.equal(daily.items[0].amount, 70);
    assert.equal(category.items.find((item) => item.category === "餐饮")?.amount, -30);
    assert.equal(category.items.find((item) => item.category === "收入")?.amount, 100);
    assert.equal(category.items.some((item) => item.category === "转账"), false);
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

  it("ports core parser case: value children become parent event values, not standalone atoms", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2025-12-09.md", "- education devaluation civil service exam fever sleep reading @20251209\n  - 1\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].line, 1);
    assert.equal(parsed.atoms[0].atomType, "event");
    assert.equal(parsed.atoms[0].value.time, 1);
    assert.equal(parsed.atoms.some((atom) => atom.cleanText === "1"), false);
  });

  it("ports core parser case: inherited ancestor link supplies event context", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-10.md", "- [[样例项目]]\n  - 问意愿\n    - 1, 0\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].cleanText, "问意愿");
    assert.equal(parsed.atoms[0].displayText, "问意愿 样例项目");
    assert.equal(parsed.links[0].targetName, "样例项目");
    assert.equal(parsed.atoms[0].value.time, 1);
    assert.equal(parsed.atoms[0].value.emotion, 0);
  });

  it("ports core parser case: semantic ancestor text is not inherited into child event descriptions", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-10.md", "- 分模块 [[样例项目]]\n  - 问意愿地方，随便。可以留总部，没留\n    - 2, 1\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].cleanText, "问意愿地方，随便。可以留总部，没留");
    assert.equal(parsed.atoms[0].displayText, "问意愿地方，随便。可以留总部，没留 样例项目");
    assert.equal(parsed.links[0].targetName, "样例项目");
  });

  it("ports core parser case: first direct value child wins", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-13.md", "- 和 [[小明]] 打球\n  - 2, 1\n  - 3, 0\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].displayText, "和 小明 打球");
    assert.equal(parsed.atoms[0].value.time, 2);
    assert.equal(parsed.atoms[0].value.emotion, 1);
  });

  it("ports core parser case: parent tags are unioned into child event tags", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-13-extra.md", "- [[项目A]] #工作 #长期\n  - 评审方案 #会议\n    - 2, 1\n");
    const parsed = await parser.parse(snapshot);
    const tagNames = parsed.tags.map((tag) => tag.tag);

    assert.equal(parsed.atoms.length, 1);
    assert.ok(tagNames.includes("工作"));
    assert.ok(tagNames.includes("长期"));
    assert.ok(tagNames.includes("会议"));
  });

  it("ports core parser case: tags touching wikilinks are normalized", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-13-tags.md", "- 买零食 #零食[[03 人物/钱包/微信0991|微信0991]] #记账\n  - -8\n");
    const parsed = await parser.parse(snapshot);
    const tagNames = parsed.tags.map((tag) => tag.tag);

    assert.equal(parsed.atoms.length, 1);
    assert.ok(tagNames.includes("零食"));
    assert.ok(tagNames.includes("记账"));
    assert.equal(tagNames.some((tag) => tag.includes("[[")), false);
  });

  it("ports core parser case: journal display keeps business links but excludes wallet and source links", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[样例信用卡|信用卡]] 原型工具 [[项目A]] #记账 #项目 #工具\n  - -120, 0\n  - BILL:2026-05-20; LIFE:365; SOURCE:[[样例订单001]]\n");
    const parsed = await parser.parse(snapshot);
    const atom = parsed.atoms[0];

    assert.equal(atom.atomType, "bill");
    assert.equal(atom.cleanText, "原型工具");
    assert.equal(atom.displayText, "原型工具 项目A");
    assert.deepEqual(atom.displayParts, [
      { type: "text", text: " 原型工具 " },
      { type: "link", target: "项目A", alias: undefined, text: "项目A" }
    ]);
    assert.equal(parsed.links.find((link) => link.role === "wallet")?.targetName, "样例信用卡");
    assert.equal(parsed.links.find((link) => link.role === "source")?.targetName, "样例订单001");
  });

  it("ports core parser case: LIFE suffix metadata is isolated in livingCost extensions", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-14-life.md", "- [[03 人物/钱包/信用卡|信用卡]] 会员 #记账 #订阅\n  - -365\n  - LIFE:365@@\n- [[03 人物/钱包/信用卡|信用卡]] 试用会员 #记账 #订阅\n  - -30\n  - LIFE:30@12\n- [[03 人物/钱包/信用卡|信用卡]] 临时服务 #记账 #订阅\n  - -100\n  - LIFE:100@2026-06-01\n");
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);

    assert.equal(parsed.atoms.length, 3);
    assert.equal(parsed.atoms.every((atom) => atom.value.lifeDays === undefined), true);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 365 && extension.payload.lifetime === true), true);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 30 && extension.payload.actualDays === 12), true);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 100 && extension.payload.retiredDate === "2026-06-01"), true);
  });

  it("ports core parser case: completed journal does not leak into nested ordinary events", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-15.md", "- [[03 人物/钱包/中国银行|中国银行]] 给姥姥转 #记账 #社交\n  - -550\n  - 给[[弟弟]]转，让他换成现金给姥姥\n    - 1\n");
    const parsed = await parser.parse(snapshot);
    const byLine = new Map(parsed.atoms.map((atom) => [atom.line, atom]));

    assert.equal(parsed.atoms.length, 2);
    assert.equal(byLine.get(1)?.atomType, "bill");
    assert.equal(byLine.get(1)?.cleanText, "给姥姥转");
    assert.equal(byLine.get(1)?.value.amount, -550);
    assert.equal(byLine.get(3)?.atomType, "event");
    assert.equal(byLine.get(3)?.displayText, "给 弟弟 转，让他换成现金给姥姥");
    assert.equal(byLine.get(3)?.value.time, 1);
    assert.equal(parsed.tags.filter((tag) => tag.atomId === byLine.get(3)?.atomId).some((tag) => tag.tag === "记账"), false);
  });

  it("ports FilterBar case: search scans display and clean text", () => {
    const items = [
      { cleanText: "午餐", displayText: "午餐 项目A" },
      { cleanText: "晚饭", displayText: "晚饭 小明" }
    ];
    assert.deepEqual(applyFilterBar(items, { search: "项目A" }), [items[0]]);
    assert.deepEqual(applyFilterBar(items, { search: "晚饭" }), [items[1]]);
  });

  it("ports FilterBar case: tag and link chips support AND and OR semantics", () => {
    const items = [
      { tags: ["工作", "会议"], links: ["项目A", "小明"] },
      { tags: ["工作"], links: ["项目B"] },
      { tags: ["生活"], links: ["小明"] }
    ];
    assert.deepEqual(applyFilterBar(items, { tags: ["工作", "会议"] }), [items[0]]);
    assert.deepEqual(applyFilterBar(items, { tags: ["会议", "生活"], matchMode: "or" }), [items[0], items[2]]);
    assert.deepEqual(applyFilterBar(items, { links: ["小明", "项目A"] }), [items[0]]);
    assert.deepEqual(applyFilterBar(items, { links: ["项目B", "小明"], matchMode: "or" }), [items[0], items[1], items[2]]);
  });

  it("ports FilterBar case: date range includes the full end date", () => {
    const items = [
      { date: "2026-05-10T23:59:00", text: "included" },
      { date: "2026-05-11T00:00:00", text: "excluded" }
    ];
    assert.deepEqual(applyFilterBar(items, { startDate: "2026-05-10", endDate: "2026-05-10" }), [items[0]]);
  });

  it("ports FilterBar case: absolute numeric sort and persistence", () => {
    const items = [
      { amount: -5, text: "small" },
      { amount: -20, text: "large" },
      { amount: 10, text: "middle" }
    ];
    assert.deepEqual(applyFilterBar(items, { sort: { key: "amount", numeric: true, absolute: true, direction: "desc" } }).map((item) => item.text), ["large", "middle", "small"]);
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key)
    };
    saveFilterState(storage, "wallet", { search: "咖啡", tags: ["餐饮"] });
    assert.deepEqual(loadFilterState(storage, "wallet"), { search: "咖啡", tags: ["餐饮"] });
    clearFilterState(storage, "wallet");
    assert.deepEqual(loadFilterState(storage, "wallet"), {});
  });
});

class FakeElement {
  readonly children: FakeElement[] = [];
  private textValue = "";
  value = "";

  constructor(readonly tagName: string) {}

  empty(): void {
    this.children.length = 0;
    this.textValue = "";
  }

  addClass(cls: string): void {
    this.textValue += ` ${cls}`;
  }

  appendText(text: string): void {
    this.textValue += text;
  }

  createDiv(options: FakeElementOptions = {}): FakeElement {
    return this.createEl("div", options);
  }

  createEl(tagName: string, options: FakeElementOptions = {}): FakeElement {
    const child = new FakeElement(tagName);
    if (options.text !== undefined) child.appendText(String(options.text));
    if (options.cls) child.addClass(options.cls);
    this.children.push(child);
    return child;
  }

  addEventListener(): void {}

  text(): string {
    return [this.textValue, ...this.children.map((child) => child.text())].join(" ");
  }
}

interface FakeElementOptions {
  cls?: string;
  text?: string | number;
  type?: string;
  placeholder?: string;
  attr?: Record<string, string>;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
