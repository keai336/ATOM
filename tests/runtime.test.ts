import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { indexedDB } from "fake-indexeddb";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { SourceIndexer } from "../src/index/source-indexer";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine, ProjectionRegistry } from "../src/projection/projection-engine";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { IndexedDbIndexStore } from "../src/index/indexeddb-index-store";
import { IndexQueue } from "../src/indexer/IndexQueue";
import { ChartAdapter } from "../src/view/chart-adapter";
import { extractMarkdownListTree, extractMarkdownListTreeFromMetadata, flattenListTree } from "../src/parser/list-tree";
import { applyFilterBar, clearFilterState, loadFilterState, saveFilterState } from "../src/view/filter-bar";
import { ViewKit } from "../src/view/view-kit";
import { LifeOSUICore } from "../src/view/uicore";
import { atomToViewItem, financeCategoryToViewItem, financeDailyToViewItem, livingCostToViewItem, objectToViewItem } from "../src/view/view-items";
import { registerDefaultViews } from "../src/view/views";
import { renderDistributionRows, renderTimelineModule, renderTransactionModule } from "../src/view/views/shared";
import { LifeOSViewExtensionRegistry, registerLifeOSView, ViewRegistry } from "../src/view/view-registry";
import type { AtomRecord, ExtensionRecord } from "../src/types";

Object.defineProperty(globalThis, "indexedDB", {
  value: indexedDB,
  configurable: true
});

function pos(startLine: number, endLine: number) {
  return {
    start: { line: startLine, col: 0, offset: 0 },
    end: { line: endLine, col: 0, offset: 0 }
  };
}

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

  it("recognizes Obsidian multiline frontmatter lists", async () => {
    const snapshot = snapshotFromMarkdown("03 人物/钱包/样例信用卡.md", `---
tags:
  - 钱包
aliases:
  - 信用卡
类型: credit-card
---
# 样例信用卡
`);
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.objects.length, 1);
    assert.equal(parsed.objects[0].objectType, "wallet");
    assert.deepEqual(parsed.objects[0].aliases, ["信用卡"]);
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

  it("projection registry accepts custom projections and supports unregister", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-12.md", "- 自定义投影验收\n  - 2, 1\n");
    const parsed = await parser.parse(snapshot);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions: [] });

    const registry = new ProjectionRegistry();
    registry.register({
      namespace: "weeklyDigest",
      version: "weeklyDigest@1",
      async compute(indexStore) {
        const atoms = await indexStore.queryAtoms({});
        return [{
          projectionId: "weeklyDigest:all",
          namespace: "weeklyDigest",
          key: "all",
          payload: { atomCount: atoms.length },
          dependencies: atoms.map((atom) => atom.sourcePath),
          dirty: false,
          computedAt: Date.now(),
          version: "weeklyDigest@1"
        }];
      }
    });

    assert.equal(registry.has("weeklyDigest"), true);
    await new ProjectionEngine(store, registry).rebuildAll();
    const [projection] = await store.queryProjections({ namespace: "weeklyDigest" });
    assert.equal(projection?.payload.atomCount, 1);
    assert.equal(registry.unregister("weeklyDigest"), true);
    assert.equal(registry.has("weeklyDigest"), false);
  });

  it("wallet profile dataset includes config, kpis, transactions, related events, and extensions", async () => {
    const wallet = snapshotFromMarkdown("钱包A.md", "---\ntags: [钱包]\n信用: 1000\n初始余额: 50\n---\n");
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
      summary: Record<string, number>;
      transactions: unknown[];
      relatedEvents: unknown[];
      extensions: ExtensionRecord[];
    };

    assert.equal(profile.config.creditLimit, 1000);
    assert.equal(profile.kpis.net, -20);
    assert.equal(profile.summary.currentBalance, -20);
    assert.equal(profile.transactions.length, 1);
    assert.equal(profile.relatedEvents.length, 1);
    assert.ok(profile.extensions.some((extension) => extension.namespace === "walletConfig"));
  });

  it("wallet config accepts legacy credit field and exposes JS-era summary fields", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/信用钱包.md", "---\ntags: [钱包]\n信用: 1000\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-20.md", "- [[03 人物/钱包/信用钱包|信用钱包]] 会员 #记账 #贷款\n  - -120\n  - BILL:2026-05-20\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const dataset = await new LifeOSConsumers(store).wallet.profile({ path: "03 人物/钱包/信用钱包.md" });
    const profile = dataset.items[0] as { config: Record<string, unknown>; summary: Record<string, number> };

    assert.equal(profile.config.creditLimit, 1000);
    assert.equal(profile.summary.currentBalance, -120);
    assert.equal(profile.summary.debt, -120);
    assert.equal(profile.summary.availableCredit, 880);
    assert.equal(profile.summary.futureOutflow, -120);
  });

  it("wallet profile expands loan repayment and installment schedules", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/信用钱包.md", "---\ntags: [钱包]\n信用: 1000\n还款日: [15, 14, 15]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-20.md", "- [[03 人物/钱包/信用钱包|信用钱包]] 分期设备 #记账 #贷款\n  - -120\n  - BILL:2026-05-20; MULTI:3\n- [[03 人物/钱包/信用钱包|信用钱包]] 手动计划 #记账 #贷款\n  - -200\n  - 20260601@-100#20260701@-100\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const dataset = await new LifeOSConsumers(store).wallet.profile({ path: "03 人物/钱包/信用钱包.md" });
    const profile = dataset.items[0] as {
      repaymentBills: Array<Record<string, unknown>>;
      upcomingBills: Array<Record<string, unknown>>;
      summary: Record<string, number>;
    };

    assert.equal(profile.repaymentBills.length, 5);
    assert.deepEqual(
      profile.repaymentBills.filter((bill) => bill.type === "installment").map((bill) => [bill.date, bill.value]),
      [["2026-06-15", -40], ["2026-07-15", -40], ["2026-08-15", -40]]
    );
    assert.deepEqual(
      profile.repaymentBills.filter((bill) => bill.type === "manual").map((bill) => [bill.date, bill.value]),
      [["2026-06-01", -100], ["2026-07-01", -100]]
    );
    assert.equal(profile.upcomingBills.length, 5);
    assert.equal(profile.summary.futureOutflow, -320);
  });

  it("wallet credit contract keeps ordinary credit-card consumption out of liabilities", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/普通信用卡.md", "---\ntags: [钱包]\n信用: 12000\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-21.md", "- [[03 人物/钱包/普通信用卡|普通信用卡]] 普通消费 #记账\n  - -5000\n  - BILL:2026-05-21\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const consumers = new LifeOSConsumers(store);
    const collection = await consumers.wallet.collection();
    const item = collection.items.find((row) => row.name === "普通信用卡") as Record<string, number>;
    const profile = (await consumers.wallet.profile({ path: "03 人物/钱包/普通信用卡.md" })).items[0] as {
      summary: Record<string, number>;
      repaymentBills: Array<Record<string, unknown>>;
    };

    assert.equal(item.balance, -5000);
    assert.equal(item.liabilities, 0);
    assert.equal(item.availableCredit, 7000);
    assert.equal(profile.summary.currentBalance, -5000);
    assert.equal(profile.summary.debt, 0);
    assert.equal(profile.summary.availableCredit, 7000);
    assert.equal(profile.repaymentBills.length, 0);
  });

  it("wallet loan and installment contracts enter liabilities and repayment plans", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/授信钱包.md", "---\ntags: [钱包]\n信用: 3000\n还款日: [15, 14, 15]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-22.md", "- [[03 人物/钱包/授信钱包|授信钱包]] 贷款消费 #记账 #贷款\n  - -600\n  - BILL:2026-05-22\n- [[03 人物/钱包/授信钱包|授信钱包]] 分期消费 #记账 #贷款\n  - -900\n  - BILL:2026-05-22; MULTI:3\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const profile = (await new LifeOSConsumers(store).wallet.profile({ path: "03 人物/钱包/授信钱包.md" })).items[0] as {
      summary: Record<string, number>;
      repaymentBills: Array<Record<string, unknown>>;
    };

    assert.equal(profile.summary.currentBalance, -1500);
    assert.equal(profile.summary.debt, -1500);
    assert.equal(profile.summary.availableCredit, 1500);
    assert.equal(profile.repaymentBills.length, 4);
    assert.deepEqual(
      profile.repaymentBills.filter((bill) => bill.type === "default").map((bill) => [bill.date, bill.value]),
      [["2026-06-15", -600]]
    );
    assert.deepEqual(
      profile.repaymentBills.filter((bill) => bill.type === "installment").map((bill) => [bill.date, bill.value]),
      [["2026-06-15", -300], ["2026-07-15", -300], ["2026-08-15", -300]]
    );
  });

  it("wallet MULTI without loan tag stays ordinary balance and creates no repayment plan", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/普通分期钱包.md", "---\ntags: [钱包]\n信用: 3000\n还款日: [15, 14, 15]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-22.md", "- [[03 人物/钱包/普通分期钱包|普通分期钱包]] 普通分期消费 #记账\n  - -900\n  - BILL:2026-05-22; MULTI:3\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const profile = (await new LifeOSConsumers(store).wallet.profile({ path: "03 人物/钱包/普通分期钱包.md" })).items[0] as {
      summary: Record<string, number>;
      repaymentBills: Array<Record<string, unknown>>;
    };

    assert.equal(profile.summary.positiveBalance, -900);
    assert.equal(profile.summary.debt, 0);
    assert.equal(profile.summary.currentBalance, -900);
    assert.equal(profile.summary.availableCredit, 2100);
    assert.equal(profile.repaymentBills.length, 0);
  });

  it("composite wallet splits ordinary balance and explicit loan liabilities", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/支付宝复合钱包.md", "---\ntags: [钱包]\n信用: 8000\n还款日: [15, 14, 15]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-23.md", "- [[03 人物/钱包/支付宝复合钱包|支付宝复合钱包]] 余额消费 #记账\n  - -1000\n  - BILL:2026-05-23\n- [[03 人物/钱包/支付宝复合钱包|支付宝复合钱包]] 花呗贷款消费 #记账 #贷款\n  - -300\n  - BILL:2026-05-23\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const profile = (await new LifeOSConsumers(store).wallet.profile({ path: "03 人物/钱包/支付宝复合钱包.md" })).items[0] as {
      summary: Record<string, number>;
      repaymentBills: Array<Record<string, unknown>>;
    };

    assert.equal(profile.summary.positiveBalance, -1000);
    assert.equal(profile.summary.debt, -300);
    assert.equal(profile.summary.currentBalance, -1300);
    assert.equal(profile.summary.availableCredit, 6700);
    assert.equal(profile.repaymentBills.length, 1);
  });

  it("wallet without credit limit uses balance as available credit", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/现金钱包.md", "---\ntags: [钱包]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-24.md", "- [[03 人物/钱包/现金钱包|现金钱包]] 现金消费 #记账\n  - -40\n  - BILL:2026-05-24\n");
    for (const snapshot of [wallet, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const collection = await new LifeOSConsumers(store).wallet.collection();
    const item = collection.items.find((row) => row.name === "现金钱包") as Record<string, number>;

    assert.equal(item.balance, -40);
    assert.equal(item.liabilities, 0);
    assert.equal(item.availableCredit, -40);
  });

  it("wallet collection ledger only consumes bills linked to wallet objects", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/现金钱包.md", "---\ntags: [钱包]\n---\n");
    const person = snapshotFromMarkdown("03 人物/人/小刘.md", "---\ntags: [人物]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-05-25.md", "- [[03 人物/钱包/现金钱包|现金钱包]] 钱包消费 #记账\n  - -40\n  - BILL:2026-05-25\n- [[03 人物/人/小刘|小刘]] 人物借款记录 #记账\n  - -999\n  - BILL:2026-05-25\n");
    for (const snapshot of [wallet, person, diary]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const collection = await new LifeOSConsumers(store).wallet.collection();

    assert.equal(collection.recentTransactions.length, 1);
    assert.equal(collection.recentTransactions[0].wallet, "现金钱包");
    assert.equal(collection.recentTransactions[0].value, -40);
  });

  it("person profile exposes solar and lunar birthday countdown", async () => {
    const solarPerson = snapshotFromMarkdown("03 人物/人/小明.md", "---\ntags: [人物]\n生日: 2000-12-31\n生日类型: 公历\n---\n");
    const lunarPerson = snapshotFromMarkdown("03 人物/人/弟弟.md", "---\ntags: [人物]\n生日: 10-15\n生日类型: 阴历\n---\n");
    for (const snapshot of [solarPerson, lunarPerson]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const consumers = new LifeOSConsumers(store);

    const solarProfile = (await consumers.person.profile({ path: "03 人物/人/小明.md" })).items[0] as { birthday: Record<string, unknown> };
    const lunarProfile = (await consumers.person.profile({ path: "03 人物/人/弟弟.md" })).items[0] as { birthday: Record<string, unknown> };
    const expectedSolarYear = new Date().getMonth() === 11 && new Date().getDate() === 31
      ? new Date().getFullYear()
      : new Date().getFullYear();

    assert.equal(typeof solarProfile.birthday.days, "number");
    assert.equal(solarProfile.birthday.targetDate, `${expectedSolarYear}-12-31`);
    assert.equal(typeof lunarProfile.birthday.days, "number");
    assert.equal(lunarProfile.birthday.isLunar, true);
  });

  it("profile consumers resolve object selectors by path and name", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/样例信用卡.md", "---\ntags: [钱包]\n信用: 1000\n---\n");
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
    assert.equal((projectDataset.items[0] as { transactions: unknown[] }).transactions.length, 0);
    assert.equal((projectDataset.items[0] as { events: unknown[] }).events.length, 1);
    assert.equal(projectDataset.metrics?.totalTime, 2);
    assert.equal(projectDataset.metrics?.net, 0);
  });

  it("default plugin views render acceptance datasets from registered view types", async () => {
    const snapshots = [
      snapshotFromMarkdown("03 人物/钱包/样例信用卡.md", "---\ntags: [钱包]\n信用: 1000\n---\n"),
      snapshotFromMarkdown("03 人物/人/小明.md", "---\ntags: [人物]\n关系: friend\n---\n"),
      snapshotFromMarkdown("04 项目/验收项目.md", "---\ntags: [项目]\n状态: 进行中\n---\n"),
      snapshotFromMarkdown("04 项目/插件任务验收.md", "---\ntags: [任务]\n状态: 进行中\n---\n"),
      snapshotFromMarkdown("01 日记/2026-05-11.md", "- [[03 人物/钱包/样例信用卡|样例信用卡]] 午餐 #记账 #餐饮\n  - -38\n  - BILL:2026-05-11\n- [[03 人物/钱包/样例信用卡|样例信用卡]] [[05 商家/瑞幸咖啡|瑞幸咖啡]] #记账 #贷款 #餐饮\n  - -99\n  - BILL:2026-06-01\n- 和 [[03 人物/人/小明|小明]] 讨论验收\n  - 2, 1\n- [[04 项目/验收项目|验收项目]]\n  - 替换默认视图\n    - 1, 0\n- [[04 项目/插件任务验收|插件任务验收]] 检查渲染\n  - 1, 1\n")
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
    const app = {
      workspace: {
        openLinkText: async () => undefined,
        getActiveFile: () => ({ path: "03 人物/钱包/样例信用卡.md" })
      }
    };
    const context = { app, consumers: new LifeOSConsumers(store) } as never;
    const cases: Array<[string, Record<string, string>, string]> = [
      ["wallet-collection", {}, "样例信用卡"],
      ["person-compass", {}, "小明"],
      ["project-compass", {}, "验收项目"],
      ["task-compass", {}, "插件任务验收"],
      ["wallet-profile", {}, "38.00"],
      ["person-profile", { path: "03 人物/人/小明.md" }, "讨论验收"],
      ["project-profile", { path: "04 项目/验收项目.md" }, "替换默认视图"],
      ["task-profile", { path: "04 项目/插件任务验收.md" }, "任务活动"],
      ["object-profile", { path: "04 项目/验收项目.md" }, "对象画像"],
      ["finance-analysis", {}, "分类排行"],
      ["living-cost", {}, "成本项目明细"],
      ["diary-profile", { path: "01 日记/2026-05-11.md" }, "日记事件"],
      ["event-stream", {}, "事件流"],
      ["calendar-heatmap", {}, "日历热力"],
      ["emotion-chart", {}, "情绪趋势"]
    ];

    for (const [view, params, expectedText] of cases) {
      const container = new FakeElement("div");
      await registry.render(view, container as never, context, params);
      assert.match(container.text(), new RegExp(escapeRegExp(expectedText)));
      if (view === "wallet-profile") assert.match(container.text(), /\bR:\d{4}-\d{2}-\d{2}/);
      if (view === "wallet-collection") {
        assert.match(container.text(), /internal-link/);
        assert.match(container.text(), /lifeos-table-link/);
        assert.match(container.text(), /lifeos-wallet-prediction/);
        assert.match(container.text(), /lifeos-wallet-js-layout/);
        assert.match(container.text(), /lifeos-wallet-js-column is-bills/);
        assert.match(container.text(), /lifeos-wallet-js-column is-wallets/);
        assert.match(container.text(), /lifeos-uicore-roster/);
        assert.match(container.text(), /钱包详情/);
        assert.match(container.text(), /日消费/);
        assert.match(container.text(), /预测天数/);
        assert.match(container.text(), /余额预测/);
        assert.match(container.text(), /lifeos-wallet-forecast-chart/);
        assert.match(container.text(), /资金雷达/);
        assert.match(container.text(), /lifeos-bill-wallet-link/);
        assert.match(container.text(), /lifeos-display-link/);
        assert.match(container.text(), /综合/);
        assert.match(container.text(), /正值/);
        assert.match(container.text(), /负债/);
      }
      if (view === "person-compass") {
        assert.match(container.text(), /lifeos-filterbar-facets/);
        assert.match(container.text(), /lifeos-uicore-roster/);
        assert.match(container.text(), /lifeos-roster-table/);
        assert.match(container.text(), /lifeos-roster-cards/);
        assert.match(container.text(), /lifeos-table-link/);
        assert.match(container.text(), /人物/);
        assert.match(container.text(), /小明/);
        assert.doesNotMatch(container.text(), /03 人物\/人/);
      }
      if (view === "project-compass") {
        assert.match(container.text(), /lifeos-filterbar-facets/);
        assert.match(container.text(), /lifeos-uicore-roster/);
        assert.match(container.text(), /lifeos-roster-table/);
        assert.match(container.text(), /lifeos-roster-cards/);
        assert.match(container.text(), /lifeos-table-link/);
        assert.match(container.text(), /项目/);
        assert.match(container.text(), /进行中/);
        assert.doesNotMatch(container.text(), /04 项目/);
      }
      if (view === "task-compass") {
        assert.match(container.text(), /lifeos-filterbar-facets/);
        assert.match(container.text(), /lifeos-uicore-roster/);
        assert.match(container.text(), /lifeos-roster-table/);
        assert.match(container.text(), /lifeos-roster-cards/);
        assert.match(container.text(), /lifeos-table-link/);
        assert.match(container.text(), /任务/);
        assert.match(container.text(), /插件任务验收/);
        assert.doesNotMatch(container.text(), /04 项目\/插件任务验收/);
      }
      if (["wallet-profile", "person-profile", "project-profile", "task-profile", "diary-profile", "event-stream", "calendar-heatmap", "emotion-chart"].includes(view)) {
        assert.match(container.text(), /lifeos-filterbar-facets/);
      }
      if (["wallet-profile", "person-profile", "project-profile", "task-profile", "object-profile", "diary-profile", "event-stream"].includes(view)) {
        assert.match(container.text(), /lifeos-uicore-bounded-list/);
      }
      if (view === "diary-profile") {
        assert.match(container.text(), /今日关联/);
        assert.match(container.text(), /日均成本/);
        assert.match(container.text(), /日记账单/);
      }
      if (view === "living-cost") {
        assert.match(container.text(), /lifeos-living-cost-collection-bar/);
        assert.match(container.text(), /lifeos-living-cost-collection-chip/);
        assert.match(container.text(), /lifeos-uicore-page-stack/);
        assert.match(container.text(), /lifeos-uicore-chart-shell/);
        assert.match(container.text(), /lifeos-uicore-bounded-list/);
        assert.match(container.text(), /月度成本趋势/);
        assert.match(container.text(), /预期/);
        assert.match(container.text(), /实际/);
        assert.match(container.text(), /lifeos-filterbar-facets/);
        assert.match(container.text(), /生活成本/);
      }
      if (view === "finance-analysis") {
        assert.match(container.text(), /lifeos-uicore-page-stack/);
        assert.match(container.text(), /lifeos-uicore-chart-shell/);
        assert.match(container.text(), /lifeos-finance-dashboard-tabs/);
        assert.match(container.text(), /现金流趋势/);
        assert.ok(findByAttr(container, "data-value", "trend"));
        assert.ok(findByAttr(container, "data-value", "rank"));
        assert.doesNotMatch(container.text(), /lifeos-rank-list/);
        findByAttr(container, "data-value", "rank")?.click();
        assert.match(container.text(), /lifeos-rank-list/);
        assert.match(container.text(), /分类排行/);
        assert.match(container.text(), /收入/);
        assert.match(container.text(), /支出/);
      }
      if (view === "calendar-heatmap") {
        assert.match(container.text(), /lifeos-uicore-chart-shell/);
        assert.match(container.text(), /净值热力图/);
        assert.match(container.text(), /专注热力图/);
        assert.match(container.text(), /上一/);
      }
      if (view === "emotion-chart") {
        assert.match(container.text(), /lifeos-uicore-chart-shell/);
        assert.match(container.text(), /lifeos-uicore-chart-fallback/);
        assert.match(container.text(), /E-I/);
      }
    }

    const chartAdapter = ChartAdapter as unknown as {
      createChart: (
        container: HTMLElement,
        config: {
          type?: string;
          options?: {
            plugins?: { tooltip?: { callbacks?: { label?: (item: { dataIndex: number }) => string } } };
            onClick?: (event: unknown, elements: Array<{ index?: number }>) => void;
          };
        }
      ) => unknown;
    };
    const originalCreateChart = chartAdapter.createChart;
    const doughnutConfigs: Array<{
      options?: {
        plugins?: { tooltip?: { callbacks?: { label?: (item: { dataIndex: number }) => string } } };
        onClick?: (event: unknown, elements: Array<{ index?: number }>) => void;
      };
    }> = [];
    try {
      chartAdapter.createChart = ((container: HTMLElement, config: {
        type?: string;
        options?: {
          plugins?: { tooltip?: { callbacks?: { label?: (item: { dataIndex: number }) => string } } };
          onClick?: (event: unknown, elements: Array<{ index?: number }>) => void;
        };
      }) => {
        if (config.type === "doughnut") doughnutConfigs.push(config);
        return { destroy: () => undefined, update: () => undefined };
      }) as typeof chartAdapter.createChart;

      const drillHost = new FakeElement("div");
      await registry.render("finance-analysis", drillHost as never, context, {});
      const sentinel = drillHost.createDiv({ text: "sentinel" });
      assert.ok(doughnutConfigs.length >= 1);

      const firstDoughnut = doughnutConfigs[0];
      if (!firstDoughnut) throw new Error("Expected at least one doughnut chart");
      const tooltipLabel = firstDoughnut.options?.plugins?.tooltip?.callbacks?.label;
      assert.match(tooltipLabel?.({ dataIndex: 0 }) ?? "", /%/);
      firstDoughnut.options?.onClick?.(undefined, [{ index: 0 }]);

      assert.ok(drillHost.children.includes(sentinel));
      assert.match(drillHost.text(), /下钻明细/);
      assert.match(drillHost.text(), /sentinel/);
    } finally {
      chartAdapter.createChart = originalCreateChart;
    }

    const templateContext = {
      app: {
        workspace: {
          openLinkText: async () => undefined,
          getActiveFile: () => ({ path: "10 模板/钱包详情模板.md" })
        }
      },
      consumers: new LifeOSConsumers(store)
    } as never;
    const templateContainer = new FakeElement("div");
    await registry.render("wallet-profile", templateContainer as never, templateContext, {});
    assert.match(templateContainer.text(), /未匹配到钱包对象/);
    assert.doesNotMatch(templateContainer.text(), /样例信用卡/);
  });

  it("person compass renders upcoming birthday radar in day order", async () => {
    const snapshots = [
      snapshotFromMarkdown("03 人物/人/近生日.md", `---\ntags: [人物]\n生日: ${monthDayFromToday(3)}\n---\n`),
      snapshotFromMarkdown("03 人物/人/远生日.md", `---\ntags: [人物]\n生日: ${monthDayFromToday(40)}\n---\n`)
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
      atoms: 0,
      objects: snapshots.length,
      extensions: 0,
      projections: 0,
      dirtyProjections: 0,
      queuePending: 0,
      queueCompleted: 0,
      lastIndexDuration: 0,
      errors: [],
      warnings: []
    }));
    const context = {
      app: { workspace: { openLinkText: async () => undefined, getActiveFile: () => null } },
      consumers: new LifeOSConsumers(store)
    } as never;
    const container = new FakeElement("div");
    await registry.render("person-compass", container as never, context, {});
    const rendered = container.text();

    assert.match(rendered, /未来30天生日/);
    assert.match(rendered, /1\/1/);
    assert.match(rendered, /D-3/);
    const birthdayModule = rendered.slice(0, rendered.indexOf("互动时长排行"));
    assert.doesNotMatch(birthdayModule, /远生日/);
  });

  it("project compass renders status and progress distributions", async () => {
    const snapshots = [
      snapshotFromMarkdown("04 项目/进行项目.md", "---\ntags: [项目]\n状态: 进行中\n进度: 85\n---\n"),
      snapshotFromMarkdown("04 项目/完成项目.md", "---\ntags: [项目]\n状态: 已完成\n进度: 100\n---\n")
    ];
    for (const snapshot of snapshots) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const consumers = new LifeOSConsumers(store);
    const collection = await consumers.project.collection();
    assert.equal((collection.items.find((item) => item.name === "进行项目") as { progress?: number }).progress, 85);
    assert.equal((collection.items.find((item) => item.name === "完成项目") as { status?: string }).status, "已完成");

    const registry = new ViewRegistry();
    registerDefaultViews(registry, async () => ({
      schemaVersion: 1,
      parserVersion: "test",
      contractFingerprint: "test",
      sourceFiles: snapshots.length,
      atoms: 0,
      objects: snapshots.length,
      extensions: 0,
      projections: 0,
      dirtyProjections: 0,
      queuePending: 0,
      queueCompleted: 0,
      lastIndexDuration: 0,
      errors: [],
      warnings: []
    }));
    const context = {
      app: { workspace: { openLinkText: async () => undefined, getActiveFile: () => null } },
      consumers
    } as never;
    const container = new FakeElement("div");
    await registry.render("project-compass", container as never, context, {});
    const rendered = container.text();

    assert.match(rendered, /状态分布/);
    assert.match(rendered, /进度分布/);
    assert.match(rendered, /进行中/);
    assert.match(rendered, /已完成/);
    assert.match(rendered, /80-99%/);
    assert.match(rendered, /100%\+/);
  });

  it("living cost view renders active daily trend and lifecycle status", async () => {
    const activeDate = dateKeyFromToday(-2);
    const retiredDate = dateKeyFromToday(-10);
    const snapshots = [
      snapshotFromMarkdown(`01 日记/${activeDate}.md`, "- [[钱包A]] 视频会员 #记账\n  - -300\n  - LIFE:30\n"),
      snapshotFromMarkdown(`01 日记/${retiredDate}.md`, "- [[钱包A]] 临时服务 #记账\n  - -100\n  - LIFE:20@1\n")
    ];
    for (const snapshot of snapshots) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const consumers = new LifeOSConsumers(store);
    const items = await consumers.livingCost.items();
    assert.equal(items.metrics?.activeCount, 1);
    assert.equal(items.metrics?.activeDailyCost, 10);

    const registry = new ViewRegistry();
    registerDefaultViews(registry, async () => ({
      schemaVersion: 1,
      parserVersion: "test",
      contractFingerprint: "test",
      sourceFiles: snapshots.length,
      atoms: (await store.queryAtoms({})).length,
      objects: 0,
      extensions: (await store.queryExtensions({})).length,
      projections: (await store.queryProjections({})).length,
      dirtyProjections: 0,
      queuePending: 0,
      queueCompleted: 0,
      lastIndexDuration: 0,
      errors: [],
      warnings: []
    }));
    const context = {
      app: { workspace: { openLinkText: async () => undefined, getActiveFile: () => null } },
      consumers
    } as never;
    const container = new FakeElement("div");
    await registry.render("living-cost", container as never, context, {});
    const rendered = container.text();

    assert.match(rendered, /在役日均/);
    assert.match(rendered, /月度成本趋势/);
    assert.match(rendered, /lifeos-uicore-chart-fallback/);
    assert.match(rendered, /预期/);
    assert.match(rendered, /实际/);
    assert.match(rendered, /生命周期状态/);
    assert.match(rendered, /成本项目明细/);
    assert.match(rendered, /全部/);
    assert.match(rendered, /视频会员/);
    assert.match(rendered, /¥10\.00\/天/);
    assert.match(rendered, /已退役/);
  });

  it("living cost summary dedupes duplicate LIFE examples from the same source", async () => {
    const snapshot = snapshotFromMarkdown("03 docs/wallet-guide.md", "- [[WalletA]] phone #\u8bb0\u8d26 #loan\n  - -3000\n  - LIFE:730\n- [[WalletA]] phone #\u8bb0\u8d26 #loan\n  - -3000\n  - LIFE:730\n");
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
    const consumers = new LifeOSConsumers(store);
    const summary = await consumers.livingCost.summary();
    const items = await consumers.livingCost.items();

    assert.equal(summary.items[0]?.count, 1);
    assert.equal(summary.items[0]?.totalDays, 730);
    assert.equal(summary.items[0]?.totalAmount, -3000);
    assert.equal(items.items.length, 1);
  });

  it("bill heatmap view renders parameterized tag and linked-object templates", async () => {
    const snapshots = [
      snapshotFromMarkdown("04 项目/FSWB.md", "---\ntags: [项目]\n---\n"),
      snapshotFromMarkdown("01 日记/2026-05-12.md", "- [[钱包A]] 薯片 #记账 #零食\n  - -18\n  - BILL:2026-05-12\n- [[钱包A]] [[04 项目/FSWB|FSWB]] 材料 #记账\n  - -80\n  - BILL:2026-05-12\n- 刷题 #零食\n  - 2\n")
    ];
    for (const snapshot of snapshots) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    const registry = new ViewRegistry();
    registerDefaultViews(registry, async () => ({
      schemaVersion: 1,
      parserVersion: "test",
      contractFingerprint: "test",
      sourceFiles: snapshots.length,
      atoms: (await store.queryAtoms({})).length,
      objects: (await store.queryObjects({})).length,
      extensions: (await store.queryExtensions({})).length,
      projections: 0,
      dirtyProjections: 0,
      queuePending: 0,
      queueCompleted: 0,
      lastIndexDuration: 0,
      errors: [],
      warnings: []
    }));
    const context = {
      app: { workspace: { openLinkText: async () => undefined, getActiveFile: () => null } },
      consumers: new LifeOSConsumers(store)
    } as never;

    const tagHost = new FakeElement("div");
    await registry.render("bill-heatmap", tagHost as never, context, { tag: "零食" });
    assert.match(tagHost.text(), /#零食 账单热力图/);
    assert.match(tagHost.text(), /薯片/);
    assert.doesNotMatch(tagHost.text(), /材料/);

    const linkHost = new FakeElement("div");
    await registry.render("bill-heatmap", linkHost as never, context, { link: "04 项目/FSWB.md" });
    assert.match(linkHost.text(), /FSWB 账单热力图/);
    assert.match(linkHost.text(), /材料/);
    assert.doesNotMatch(linkHost.text(), /薯片/);

    const focusHost = new FakeElement("div");
    await registry.render("bill-heatmap", focusHost as never, context, { kind: "专注", tag: "零食" });
    assert.match(focusHost.text(), /#零食 专注热力图/);
    assert.match(focusHost.text(), /刷题/);
    assert.doesNotMatch(focusHost.text(), /薯片/);

    const allHost = new FakeElement("div");
    await registry.render("bill-heatmap", allHost as never, context, { kind: "全部", tag: "零食" });
    assert.match(allHost.text(), /薯片/);
    findByAttr(allHost, "data-value", "time")?.click();
    assert.match(allHost.text(), /刷题/);
    assert.doesNotMatch(allHost.text(), /薯片/);

    const excludedHost = new FakeElement("div");
    await registry.render("bill-heatmap", excludedHost as never, context, { kind: "全部", tags: "零食,!记账", measure: "专注" });
    assert.match(excludedHost.text(), /刷题/);
    assert.doesNotMatch(excludedHost.text(), /薯片/);
  });

  it("ViewKit renders rank lists and opt-in debug panels", () => {
    const moduleHost = new FakeElement("div");
    const moduleBody = ViewKit.renderModuleShell(moduleHost as never, { title: "模块", count: 1, detail: "初始" });
    assert.match(moduleHost.text(), /模块/);
    assert.match(moduleHost.text(), /1 条/);
    moduleBody.setCount(3, "更新");
    assert.match(moduleHost.text(), /3 条/);
    assert.match(moduleHost.text(), /更新/);

    const actionHost = new FakeElement("div");
    ViewKit.renderModuleShell(actionHost as never, { title: "Exportable", actionLabel: "导出 CSV", onAction: () => undefined });
    assert.match(actionHost.text(), /导出 CSV/);

    const openedRank: string[] = [];
    const rankHost = new FakeElement("div");
    ViewKit.renderRankList(rankHost as never, {
      app: { workspace: { openLinkText: async (path: string) => { openedRank.push(path); } } } as never,
      rows: [
        { label: "项目A", target: "04 项目/项目A.md", value: 10, meta: "2 个事件" },
        { label: "项目B", target: "04 项目/项目B.md", value: 4, meta: "1 个事件" }
      ]
    });
    assert.match(rankHost.text(), /lifeos-rank-list/);
    assert.match(rankHost.text(), /internal-link/);
    assert.doesNotMatch(rankHost.text(), /lifeos-chartjs-canvas/);
    assert.match(rankHost.text(), /lifeos-microbar-track/);
    assert.match(rankHost.text(), /lifeos-microbar-fill/);
    assert.doesNotMatch(rankHost.text(), /lifeos-rank-chart/);
    assert.match(rankHost.text(), /项目A/);
    assert.match(rankHost.text(), /2 个事件/);

    findByClass(rankHost, "lifeos-rank-name")?.click();
    assert.equal(openedRank.length, 1);
    assert.match(openedRank[0] ?? "", /\.md$/);

    const distributionHost = new FakeElement("div");
    renderDistributionRows(distributionHost as never, [["进行中", 2], ["完成", 1]], 3, (label) => label === "完成" ? "is-done" : "is-active");
    assert.match(distributionHost.text(), /lifeos-distribution-list/);
    assert.doesNotMatch(distributionHost.text(), /lifeos-chartjs-canvas/);
    assert.match(distributionHost.text(), /lifeos-microbar-fill/);
    assert.match(distributionHost.text(), /2 · 67%/);

    const debugHost = new FakeElement("div");
    ViewKit.renderDebugPanel(debugHost as never, {
      dataset: { kind: "test.dataset", source: "query", items: [{ id: 1 }], metrics: { count: 1 } },
      interaction: { debug: true, path: "C:\\secret\\vault\\file.md" }
    });
    assert.match(debugHost.text(), /Debug/);
    assert.match(debugHost.text(), /test\.dataset/);
    assert.doesNotMatch(debugHost.text(), /C:\\secret/);

    const csv = ViewKit.atomsToCsv([{
      atomId: "a1",
      atomType: "bill",
      sourcePath: "01 日记/2026-05-11.md",
      line: 7,
      occurredAt: Date.parse("2026-05-11T00:00:00Z"),
      text: "Lunch",
      cleanText: "Lunch",
      displayText: "Lunch, quoted",
      displayParts: [{ type: "text", text: "Lunch, quoted" }],
      value: { amount: -38, time: 0, emotion: 1 },
      rawText: "- Lunch",
      sourceHash: "hash",
      parserVersion: "test",
      tags: ["餐饮"],
      links: ["样例信用卡"]
    } as AtomRecord & { tags: string[]; links: string[] }]);
    assert.match(csv, /^"date","type","text","amount","time","emotion","tags","links","source","line"/);
    assert.match(csv, /"Lunch, quoted"/);
    assert.match(csv, /"餐饮"/);
    assert.match(csv, /"样例信用卡"/);
  });

  it("ViewKit renderProgressiveList exposes old ViewKit progressive API", () => {
    const host = new FakeElement("div");
    const handle = ViewKit.renderProgressiveList(host as never, {
      items: ["一", "二", "三"],
      pageSize: 2,
      label: "条目",
      renderItem: (list, item) => {
        list.createDiv({ cls: "row", text: item });
      }
    });

    assert.equal(handle.total, 3);
    assert.equal(handle.shown(), 2);
    assert.match(host.text(), /lifeos-progressive-list/);
    assert.match(host.text(), /条目 2 \/ 3/);
    assert.match(host.text(), /一/);
    assert.match(host.text(), /二/);
    assert.doesNotMatch(host.text(), /三/);
  });

  it("ViewKit renders source-aware timeline and transaction modules as warm lists", () => {
    const app = {
      workspace: {
        openLinkText: () => undefined
      }
    };
    const atoms = [{
      atomId: "a0",
      atomType: "bill",
      sourcePath: "01 日记/2026-05-01.md",
      line: 2,
      occurredAt: Date.parse("2026-05-01T00:00:00Z"),
      text: "Breakfast",
      cleanText: "Breakfast",
      displayText: "早餐",
      displayParts: [{ type: "text", text: "早餐" }],
      value: { amount: -12, time: 0, emotion: 0 },
      rawText: "- Breakfast",
      sourceHash: "hash-old",
      parserVersion: "test",
      tags: ["记账", "餐饮"]
    } as AtomRecord & { tags: string[] }, {
      atomId: "a1",
      atomType: "bill",
      sourcePath: "01 日记/2026-05-11.md",
      line: 7,
      occurredAt: Date.parse("2026-05-11T00:00:00Z"),
      text: "Lunch",
      cleanText: "Lunch",
      displayText: "午餐",
      displayParts: [{ type: "text", text: "午餐" }],
      value: { amount: -38, time: 0, emotion: 0 },
      rawText: "- Lunch",
      sourceHash: "hash",
      parserVersion: "test",
      tags: ["记账", "餐饮", "转账"]
    } as AtomRecord & { tags: string[] }];

    const timelineHost = new FakeElement("div");
    ViewKit.renderTimeline(app as never, timelineHost as never, atoms, 10);
    assert.match(timelineHost.text(), /lifeos-timeline/);
    assert.match(timelineHost.text(), /2026-05-11/);
    assert.match(timelineHost.text(), /lifeos-source-ref/);
    assert.match(timelineHost.text(), /R:2026-05-11/);
    assert.match(timelineHost.text(), /午餐/);
    assert.ok(timelineHost.text().indexOf("午餐") < timelineHost.text().indexOf("早餐"));

    const timelineModuleHost = new FakeElement("div");
    renderTimelineModule({ app: app as never }, timelineModuleHost as never, "事件排序", atoms as never);
    assert.ok(timelineModuleHost.text().indexOf("午餐") < timelineModuleHost.text().indexOf("早餐"));

    const transactionHost = new FakeElement("div");
    ViewKit.renderTransactionList(app as never, transactionHost as never, atoms, 10);
    assert.match(transactionHost.text(), /lifeos-record-list/);
    assert.match(transactionHost.text(), /lifeos-transaction-list/);
    assert.match(transactionHost.text(), /lifeos-transaction-row/);
    assert.match(transactionHost.text(), /lifeos-transaction-tag/);
    assert.match(transactionHost.text(), /餐饮/);
    assert.match(transactionHost.text(), /转账/);
    assert.match(transactionHost.text(), /-¥38\.00/);
    assert.ok(transactionHost.text().indexOf("午餐") < transactionHost.text().indexOf("早餐"));
    assert.doesNotMatch(transactionHost.text(), /lifeos-table/);

    let exportedCount = 0;
    const originalExport = ViewKit.exportAtomsToCsv;
    ViewKit.exportAtomsToCsv = ((rows: AtomRecord[]) => {
      exportedCount = rows.length;
      return "";
    }) as typeof ViewKit.exportAtomsToCsv;
    try {
      const moduleHost = new FakeElement("div");
      renderTransactionModule({ app: app as never }, moduleHost as never, "交易导出", atoms as never);
      assert.match(moduleHost.text(), /导出 CSV/);
      assert.match(moduleHost.text(), /餐饮/);
      assert.doesNotMatch(moduleHost.text(), /转账/);
      assert.ok(moduleHost.text().indexOf("午餐") < moduleHost.text().indexOf("早餐"));
      findByClass(moduleHost, "lifeos-module-action")?.click();
      assert.equal(exportedCount, 2);
    } finally {
      ViewKit.exportAtomsToCsv = originalExport;
    }
  });

  it("ViewItem maps atom values to shared filter fields and hides current object self links", () => {
    const item = atomToViewItem({
      atomId: "a1",
      atomType: "bill",
      sourcePath: "01 日记/2026-05-11.md",
      occurredAt: Date.parse("2026-05-11T00:00:00"),
      text: "午餐",
      cleanText: "午餐",
      displayText: "样例信用卡 午餐 验收项目",
      displayParts: [
        { type: "link", target: "03 人物/钱包/样例信用卡.md", text: "样例信用卡" },
        { type: "text", text: " 午餐 " },
        { type: "link", target: "04 项目/验收项目.md", text: "验收项目" }
      ],
      value: { amount: -38, time: 2, emotion: 1 },
      rawText: "raw",
      sourceHash: "hash",
      parserVersion: "test",
      tags: ["#记账", "餐饮"],
      links: ["样例信用卡.md", "验收项目.md"]
    }, {
      hideSelfLinks: ["03 人物/钱包/样例信用卡.md", "样例信用卡"]
    });

    assert.equal(item.amount, -38);
    assert.equal(item.time, 2);
    assert.equal(item.emotion, 1);
    assert.equal(item.date, Date.parse("2026-05-11T00:00:00"));
    assert.deepEqual(item.tags, ["记账", "餐饮"]);
    assert.deepEqual(item.links, ["样例信用卡", "验收项目"]);
    assert.equal(item.displayParts.some((part) => part.type === "link" && part.target === "03 人物/钱包/样例信用卡.md"), false);
    assert.equal(item.displayParts.some((part) => part.type === "link" && part.target === "04 项目/验收项目.md"), true);
  });

  it("ViewItem keeps sentence self links but removes context-only self links", () => {
    const base = {
      atomId: "a-inline",
      atomType: "event" as const,
      sourcePath: "Daily.md",
      occurredAt: Date.parse("2026-06-23T00:00:00"),
      text: "pick up Alex, late",
      cleanText: "pick up Alex, late",
      displayText: "pick up Alex, late",
      value: { amount: 0, time: 1, emotion: 0 },
      rawText: "raw",
      sourceHash: "hash",
      parserVersion: "test"
    };
    const inline = atomToViewItem({
      ...base,
      displayParts: [
        { type: "text" as const, text: "pick up " },
        { type: "link" as const, target: "People/Alex.md", text: "Alex" },
        { type: "text" as const, text: ", late" }
      ]
    }, {
      hideSelfLinks: ["People/Alex.md", "Alex"],
      objectType: "person"
    });
    const trailing = atomToViewItem({
      ...base,
      atomId: "a-trailing",
      displayParts: [
        { type: "text" as const, text: "pick up " },
        { type: "link" as const, target: "People/Alex.md", text: "Alex" }
      ]
    }, {
      hideSelfLinks: ["People/Alex.md", "Alex"],
      objectType: "person"
    });

    assert.equal(inline.displayText, "pick up Alex, late");
    assert.equal(trailing.displayText, "pick up");
  });

  it("ViewItem maps object, finance, and living cost rows to shared filter fields", () => {
    const objectItem = objectToViewItem({
      objectType: "project",
      name: "验收项目",
      status: "进行中",
      fieldFacets: ["验收"],
      tags: ["项目", "重点"],
      sourcePath: "04 项目/验收项目.md",
      atomCount: 2,
      totalAmount: -120
    });
    assert.deepEqual(objectItem.tags, ["进行中", "验收", "重点"]);
    assert.deepEqual(objectItem.links, ["验收项目", "04 项目/验收项目"]);
    assert.match(objectItem.cleanText, /验收项目/);

    const daily = financeDailyToViewItem({ day: "2026-05-11", amount: -303 }, (value) => `¥${value}`);
    assert.equal(daily.date, "2026-05-11");
    assert.deepEqual(daily.tags, ["支出"]);
    assert.deepEqual(daily.links, ["2026-05-11"]);

    const category = financeCategoryToViewItem({ category: "餐饮", amount: -38 }, (value) => `¥${value}`);
    assert.deepEqual(category.tags, ["餐饮", "支出"]);
    assert.deepEqual(category.links, ["餐饮"]);

    const living = livingCostToViewItem({
      name: "年度会员",
      displayText: "年度会员",
      sourcePath: "02 事件/年度会员.md",
      occurredAt: 1778457600000,
      tags: ["订阅", "#生活成本"]
    });
    assert.equal(living.date, 1778457600000);
    assert.deepEqual(living.tags, ["订阅", "生活成本"]);
    assert.deepEqual(living.links, ["02 事件/年度会员"]);
  });

  it("object collection facets use page fields instead of supertag identity", async () => {
    const person = snapshotFromMarkdown("03 人物/弟弟.md", "---\ntags: [人物]\n类型: 家人\n生日类型: 阴历\n---\n");
    const parsed = await parser.parse(person);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(person.path, { ...parsed, extensions });

    const dataset = await new LifeOSConsumers(store).person.collection();
    const item = dataset.items[0] as Record<string, unknown>;
    assert.deepEqual(item.fieldFacets, ["家人", "阴历"]);

    const viewItem = objectToViewItem(item);
    assert.equal(viewItem.tags.includes("人物"), false);
    assert.equal(viewItem.tags.includes("家人"), true);
    assert.equal(viewItem.tags.includes("阴历"), true);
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

    const generic = await new LifeOSConsumers(store).object.profile({ path: "项目A.md" });
    assert.equal(generic.kind, "object.profile");
    assert.equal((generic.items[0] as { object?: { objectType?: string } }).object?.objectType, "project");
    assert.equal(generic.metrics?.transactions, 1);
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
    const activity = await consumers.activity.all();

    assert.equal(overview.metrics?.income, 100);
    assert.equal(overview.metrics?.expense, -30);
    assert.equal(overview.metrics?.net, 70);
    assert.equal(daily.items[0].amount, 70);
    assert.equal(category.items.find((item) => item.category === "餐饮")?.amount, -30);
    assert.equal(category.items.find((item) => item.category === "收入")?.amount, 100);
    assert.equal(category.items.some((item) => item.category === "转账"), false);
    assert.equal(activity.metrics?.transactions, 2);
    assert.equal(activity.metrics?.net, 70);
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

  it("extracts markdown list tree from Obsidian metadata and skips code sections", () => {
    const content = [
      "```markdown",
      "- [[支付宝0991]] 手机 #记账 #贷款",
      "  - -3000",
      "```",
      "- [[支付宝0991]] #记账",
      "  - 午餐",
      "    - -43"
    ].join("\n");
    const tree = extractMarkdownListTreeFromMetadata(content, {
      sections: [
        { type: "code", position: pos(0, 3) },
        { type: "list", position: pos(4, 6) }
      ],
      listItems: [
        { parent: -1, position: pos(1, 1) },
        { parent: 1, position: pos(2, 2) },
        { parent: -4, position: pos(4, 4) },
        { parent: 4, position: pos(5, 5) },
        { parent: 5, position: pos(6, 6) }
      ]
    });
    const flat = flattenListTree(tree);

    assert.equal(tree.length, 1);
    assert.equal(flat.length, 3);
    assert.equal(flat[0].line, 5);
    assert.equal(flat[0].text, "[[支付宝0991]] #记账");
    assert.equal(flat[1].parent?.text, "[[支付宝0991]] #记账");
  });

  it("uses Obsidian metadata list items for atom parsing so fenced examples do not create bills", async () => {
    const content = [
      "---",
      "tags: [说明]",
      "---",
      "```markdown",
      "- [[支付宝0991]] 手机 #记账 #贷款",
      "  - -3000",
      "```",
      "- [[支付宝0991]] #记账",
      "  - 午餐",
      "    - -43"
    ].join("\n");
    const snapshot = {
      ...snapshotFromMarkdown("钱包脚本使用说明.md", content),
      markdownMetadata: {
        sections: [
          { type: "yaml", position: pos(0, 2) },
          { type: "code", position: pos(3, 6) },
          { type: "list", position: pos(7, 9) }
        ],
        listItems: [
          { parent: -4, position: pos(4, 4) },
          { parent: 4, position: pos(5, 5) },
          { parent: -7, position: pos(7, 7) },
          { parent: 7, position: pos(8, 8) },
          { parent: 8, position: pos(9, 9) }
        ]
      }
    };
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].atomType, "bill");
    assert.equal(parsed.atoms[0].displayText, "午餐");
    assert.equal(parsed.atoms[0].value.amount, -43);
    assert.equal(parsed.atoms[0].line, 9);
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

  it("ports core parser case: inherited journal context creates wallet bills", async () => {
    const snapshot = snapshotFromMarkdown("01 journal/2026-07-10.md", "- [[WalletA]] #\u8bb0\u8d26 #food\n  - noodles #snack\n    - -12\n");
    const parsed = await parser.parse(snapshot);
    const atom = parsed.atoms[0];

    assert.equal(parsed.atoms.length, 1);
    assert.equal(atom.atomType, "bill");
    assert.equal(atom.value.amount, -12);
    assert.equal(parsed.links.find((link) => link.role === "wallet")?.targetName, "WalletA");
    assert.equal(parsed.tags.some((tag) => tag.tag === "\u8bb0\u8d26"), true);
    assert.equal(parsed.tags.some((tag) => tag.tag === "food"), true);
    assert.equal(parsed.tags.some((tag) => tag.tag === "snack"), true);
  });

  it("ports core parser case: journal tags without explicit values are ignored", async () => {
    const snapshot = snapshotFromMarkdown("01 鏃ヨ/2026-07-11.md", "- 鍗犱綅璁拌处 #璁拌处 #鍚冮キ\n");
    const parsed = await parser.parse(snapshot);
    const escaped = await parser.parse(snapshotFromMarkdown("01 journal/2026-07-11.md", "- placeholder #\u8bb0\u8d26 #food\n"));
    const inlineAmount = await parser.parse(snapshotFromMarkdown("01 journal/2026-07-11-inline.md", "- [[钱包A]] inline amount #\u8bb0\u8d26 -20\n"));

    assert.equal(parsed.atoms.length, 0);
    assert.equal(escaped.atoms.length, 0);
    assert.equal(inlineAmount.atoms.length, 0);
  });

  it("ports core parser case: wallet-only rows under one journal parent share the parent description", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-18.md", "- 买胶布 #记账\n  - [[中国银行]] #转账\n    - -10\n  - [[微信0991]] #转账\n    - 10\n  - [[中国银行]] #杂费\n    - -3\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 3);
    assert.deepEqual(parsed.atoms.map((atom) => atom.cleanText), ["买胶布", "买胶布", "买胶布"]);
    assert.deepEqual(parsed.atoms.map((atom) => atom.displayText), ["买胶布", "买胶布", "买胶布"]);
    assert.deepEqual(parsed.atoms.map((atom) => atom.value.amount), [-10, 10, -3]);
  });

  it("ports core parser case: direct wallet journal rows do not display the wallet name", async () => {
    const walletPage = snapshotFromMarkdown("03 人物/钱包/中国银行.md", "---\ntags: [钱包]\n---\n");
    const snapshot = snapshotFromMarkdown("01 日记/2026-07-20.md", "- [[中国银行]] 午饭 #记账 #吃饭\n  - -25\n");
    for (const file of [walletPage, snapshot]) {
      const parsed = await parser.parse(file);
      await store.replaceFileIndex(file.path, { ...parsed, extensions: [] });
    }
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].atomType, "bill");
    assert.equal(parsed.atoms[0].cleanText, "午饭");
    assert.equal(parsed.atoms[0].displayText, "午饭");
    assert.ok(parsed.links.some((link) => link.role === "wallet" && link.targetName === "中国银行"));
  });

  it("person profile and collection only consume atoms that explicitly link to the person", async () => {
    const people = [
      snapshotFromMarkdown("03 人物/人/小明.md", "---\ntags: [人物]\n---\n"),
      snapshotFromMarkdown("03 人物/人/弟弟.md", "---\ntags: [人物]\naliases: [弟弟]\n---\n"),
      snapshotFromMarkdown("03 人物/钱包/抖音月付.md", "---\ntags: [钱包]\n---\n")
    ];
    const diary = snapshotFromMarkdown("01 日记/2026-05-11.md", "- 和 [[小明]] 讨论验收\n  - 2, 1\n- [[抖音月付]] 方块酥 #记账\n  - -26\n- [[抖音月付]] 还款 #记账 #贷款\n  - 15.6\n- 给 [[弟弟]] 转，让他换成现金给姥姥 #记账\n  - [[抖音月付]]\n    - 280.3\n");
    for (const file of [...people, diary]) {
      const parsed = await parser.parse(file);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(file.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const consumers = new LifeOSConsumers(store);
    const profile = (await consumers.person.profile({ path: "03 人物/人/弟弟.md" })).items[0] as {
      timeline: AtomRecord[];
      transactions: AtomRecord[];
    };
    const collection = await consumers.person.collection();
    const brother = (collection.items as Array<Record<string, unknown>>).find((item) => item.name === "弟弟");

    assert.equal(profile.timeline.length, 1);
    assert.equal(profile.transactions.length, 1);
    assert.equal(profile.timeline[0]?.displayText, "给 弟弟 转，让他换成现金给姥姥");
    assert.equal(brother?.atomCount, 1);
    assert.equal(brother?.transactionCount, 1);
  });

  it("ports core parser case: nested repayment wallet rows inherit parent repayment description", async () => {
    const wallet = snapshotFromMarkdown("03 人物/钱包/抖音月付.md", "---\ntags: [钱包]\n还款日: [15, 14, 15]\n---\n");
    const diary = snapshotFromMarkdown("01 日记/2026-01-15.md", "- 还款 #记账 #转账\n  - [[中国银行]]\n    - -15.6\n  - [[抖音月付]] #贷款\n    - 15.6\n");
    for (const file of [wallet, diary]) {
      const parsed = await parser.parse(file);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(file.path, { ...parsed, extensions });
    }

    const parsed = await parser.parse(diary);
    const repaymentAtom = parsed.atoms.find((atom) => atom.value.amount === 15.6);
    assert.equal(repaymentAtom?.cleanText, "还款");
    assert.equal(repaymentAtom?.displayText, "还款");

    const profile = (await new LifeOSConsumers(store).wallet.profile({ path: "03 人物/钱包/抖音月付.md" })).items[0] as {
      transactions: AtomRecord[];
    };
    assert.equal(profile.transactions.find((atom) => atom.value.amount === 15.6)?.displayText, "还款");
    assert.equal(profile.transactions.find((atom) => atom.value.amount === 15.6)?.displayParts.map((part) => part.text).join(""), "还款");

    const rendered = new FakeElement("div");
    ViewKit.renderTransactionList({ workspace: { openLinkText: () => undefined } } as never, rendered as never, profile.transactions, 10);
    assert.match(rendered.text(), /还款/);
  });

  it("ports core parser case: frontmatter structured journal creates a virtual atom", async () => {
    const snapshot = snapshotFromMarkdown("02 事件/021 账本/塔斯汀-4304.md", "---\ntags:\n  - 记账\n值: -12\n关联:\n  - \"[[抖音月付]]\"\n标签:\n  - 吃饭\n创建时间: 2025-02-19 10:42\n---\n自己一个人去吃\n");
    const parsed = await parser.parse(snapshot);
    const atom = parsed.atoms[0];

    assert.equal(parsed.atoms.length, 1);
    assert.equal(atom.line, -1);
    assert.equal(atom.atomType, "bill");
    assert.equal(atom.cleanText, "塔斯汀-4304");
    assert.equal(atom.value.amount, -12);
    assert.equal(new Date(atom.occurredAt ?? 0).toISOString().slice(0, 10), "2025-02-19");
    assert.equal(parsed.links.find((link) => link.role === "wallet")?.targetName, "抖音月付");
    assert.equal(parsed.tags.some((tag) => tag.tag === "吃饭"), true);
  });

  it("ports core parser case: plain amount prose is not a bill without journal context", async () => {
    const snapshot = snapshotFromMarkdown("06 归档/prose.md", "- **注意** 每位同学有10元打印费用\n- [[项目A]] 100元挑战 ❌ 2025-05-17\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].atomType, "event");
    assert.equal(parsed.atoms[0].value.time, 0);
  });

  it("ports core parser case: narrative parents suppress link-only detail atoms", async () => {
    const snapshot = snapshotFromMarkdown("01 鏃ヨ/2026-07-12.md", "- talk [[Mom]]\n  - [[Brother]] bought flowers\n");
    const parsed = await parser.parse(snapshot);

    assert.equal(parsed.atoms.length, 1);
    assert.equal(parsed.atoms[0].line, 1);
    assert.equal(parsed.atoms[0].atomType, "event");
    assert.equal(parsed.atoms[0].cleanText, "talk");
    assert.equal(parsed.links[0].targetName, "Mom");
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
    assert.equal(new Date(atom.occurredAt ?? 0).toISOString().slice(0, 10), "2026-05-10");
    assert.equal(atom.value.billDate, "2026-05-20");
    assert.equal(parsed.links.find((link) => link.role === "wallet")?.targetName, "样例信用卡");
    assert.equal(parsed.links.find((link) => link.role === "source")?.targetName, "样例订单001");
  });

  it("ports core parser case: only explicit @date overrides the source day", async () => {
    const implicitTaskDate = await parser.parse(snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[项目A]] 任务完成 ✅ 2026-05-20\n  - 1, 0\n"));
    const explicitDate = await parser.parse(snapshotFromMarkdown("01 日记/2026-05-10.md", "- [[项目A]] 异日事件 @2026-05-20\n  - 1, 0\n"));

    assert.equal(new Date(implicitTaskDate.atoms[0].occurredAt ?? 0).toISOString().slice(0, 10), "2026-05-10");
    assert.equal(new Date(explicitDate.atoms[0].occurredAt ?? 0).toISOString().slice(0, 10), "2026-05-20");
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

  it("ViewKit FilterBar renders JS-era facets, mode, clear, and result counters", () => {
    const host = new FakeElement("div");
    const items = [
      { displayText: "A", tags: ["工作", "会议"], links: ["项目A"], occurredAt: Date.parse("2026-05-10") },
      { displayText: "B", tags: ["生活"], links: ["小明"], occurredAt: Date.parse("2026-05-11") },
      { displayText: "C", tags: ["工作"], links: ["小明"], occurredAt: Date.parse("2026-05-12") }
    ];
    let emitted = 0;
    let emittedState: { startDate?: unknown; endDate?: unknown } = {};
    ViewKit.renderFilterBar(host as never, items, (visible, state) => {
      emitted = visible.length;
      emittedState = state;
    }, { tags: ["工作"], matchMode: "and" }, { emitInitial: true, dateRange: true });

    const rendered = host.text();
    assert.equal(emitted, 2);
    assert.match(rendered, /lifeos-filterbar-facets/);
    assert.match(rendered, /is-collapsed/);
    assert.equal(findByClass(host, "lifeos-filterbar-content")?.style.display ?? "", "none");
    assert.match(rendered, /标签/);
    assert.match(rendered, /链接/);
    assert.match(rendered, /工作/);
    assert.match(rendered, /项目A/);
    assert.match(rendered, /AND/);
    assert.match(rendered, /本周/);
    assert.match(rendered, /本月/);
    assert.match(rendered, /近30天/);
    findByText(host, "近30天")?.click();
    assert.match(String(emittedState.startDate ?? ""), /^\d{4}-\d{2}-\d{2}$/);
    assert.match(String(emittedState.endDate ?? ""), /^\d{4}-\d{2}-\d{2}$/);
    assert.match(rendered, /清除/);
    assert.match(rendered, /2 \/ 3/);
  });

  it("ViewKit FilterBar expands hidden facet chips and fully collapses content", () => {
    const host = new FakeElement("div");
    const items = [
      { displayText: "A", tags: ["a"], links: ["L1"] },
      { displayText: "B", tags: ["b"], links: ["L2"] },
      { displayText: "C", tags: ["c"], links: ["L3"] },
      { displayText: "D", tags: ["d"], links: ["L4"] }
    ];
    ViewKit.renderFilterBar(host as never, items, () => undefined, {}, {
      emitInitial: true,
      maxFacetChips: 2
    });

    assert.equal(findByClass(host, "lifeos-filterbar-content")?.style.display ?? "", "none");
    assert.match(host.text(), /\+2/);
    assert.doesNotMatch(host.text(), /\bd\b/);
    findByText(host, "+2")?.click();
    assert.match(host.text(), /\bd\b/);
    assert.match(host.text(), /收起/);
  });

  it("ViewKit FilterBar facet policy can hide collection links", () => {
    const host = new FakeElement("div");
    const items = [
      { displayText: "钱包A", tags: ["钱包"], links: ["03 人物/钱包/钱包A"] },
      { displayText: "钱包B", tags: ["钱包"], links: ["03 人物/钱包/钱包B"] }
    ];
    ViewKit.renderFilterBar(host as never, items, () => undefined, {}, {
      emitInitial: true,
      facetPolicy: { links: false, maxVisible: 8, excludePathLike: true }
    });
    const rendered = host.text();
    assert.match(rendered, /标签/);
    assert.doesNotMatch(rendered, /链接/);
    assert.doesNotMatch(rendered, /03 人物\/钱包/);
  });

  it("M3.4 keeps mobile layout contracts in CSS", () => {
    const css = readFileSync("styles.css", "utf8");

    assert.match(css, /container-type:\s*inline-size/);
    assert.match(css, /@container \(max-width:\s*520px\)[\s\S]*\.lifeos-roster-table[\s\S]*display:\s*none/);
    assert.match(css, /@container \(max-width:\s*520px\)[\s\S]*\.lifeos-roster-cards[\s\S]*display:\s*block/);
    assert.match(css, /@media \(max-width:\s*640px\)[\s\S]*\.lifeos-diary-columns[\s\S]*grid-template-columns:\s*1fr/);
    assert.match(css, /\.lifeos-uicore-chart-shell\s*\{[\s\S]*overflow-x:\s*auto/);
    assert.match(css, /\.lifeos-uicore-chart-shell\s*\{[\s\S]*-webkit-overflow-scrolling:\s*touch/);
    assert.match(css, /@container \(max-width:\s*520px\)[\s\S]*min-height:\s*44px/);
    assert.match(css, /\.lifeos-filterbar\.is-collapsed \.lifeos-filterbar-content\s*\{[\s\S]*display:\s*none/);
    assert.match(css, /\.lifeos-bill-source\s*\{[\s\S]*grid-column:\s*2\s*\/\s*-1/);

    const uiCore = readFileSync("src/view/uicore.ts", "utf8");
    assert.doesNotMatch(uiCore, /createEl\("svg"/);
    assert.doesNotMatch(uiCore, /createSvg/);
  });

  it("LifeOSUICore renderRoster provides responsive table and card surfaces", () => {
    const host = new FakeElement("div");
    const openedRoster: string[] = [];
    const app = { workspace: { openLinkText: async (path: string) => { openedRoster.push(path); } } };
    LifeOSUICore.renderRoster(host as never, {
      title: "钱包详情",
      storageKey: "wallet-roster-test",
      items: [
        { name: "现金", displayText: "现金", cleanText: "现金", tags: ["钱包"], links: ["03 人物/钱包/现金"], sourcePath: "03 人物/钱包/现金.md", balance: 100 },
        { name: "信用卡", displayText: "信用卡", cleanText: "信用卡", tags: ["钱包"], links: ["03 人物/钱包/信用卡"], sourcePath: "03 人物/钱包/信用卡.md", balance: -20 }
      ],
      columns: [
        { key: "name", label: "钱包" },
        { key: "balance", label: "余额", numeric: true }
      ],
      app: app as never,
      sourcePath: (item) => String(item.sourcePath ?? ""),
      mobileCard: {
        title: (item) => String(item.name),
        sourcePath: (item) => String(item.sourcePath ?? ""),
        stats: [{ label: "余额", value: (item) => String(item.balance) }]
      },
      filters: { tags: { enabled: true, maxVisible: 8, excludePathLike: true }, links: false },
      sort: [{ key: "balance", label: "余额", numeric: true, direction: "desc" }],
      pageSize: 1
    });
    const rendered = host.text();
    assert.match(rendered, /lifeos-uicore-roster/);
    assert.match(rendered, /lifeos-roster-table/);
    assert.match(rendered, /lifeos-roster-cards/);
    assert.match(rendered, /lifeos-table-link/);
    assert.match(rendered, /lifeos-source-openable/);
    findByClass(host, "lifeos-table-link")?.click();
    findByClass(host, "lifeos-roster-card")?.click();
    assert.equal(openedRoster.length, 2);
    assert.ok(openedRoster.every((path) => path.endsWith(".md")));
    assert.match(rendered, /钱包详情/);
    assert.doesNotMatch(rendered, /链接/);
  });

  it("LifeOSUICore renderPageStack and renderBoundedList provide shared layout and list primitives", async () => {
    const host = new FakeElement("div");
    await LifeOSUICore.renderPageStack(host as never, {
      modules: [
        {
          key: "metrics",
          priority: "primary",
          title: "指标",
          render: (container) => {
            container.createDiv({ text: "核心指标" });
          }
        },
        {
          key: "items",
          priority: "secondary",
          render: (container) => LifeOSUICore.renderBoundedList(container, {
            title: "条目",
            items: ["A", "B"],
            pageSize: 1,
            renderItem: (list, item) => list.createDiv({ text: item })
          })
        }
      ]
    });
    const rendered = host.text();
    assert.match(rendered, /lifeos-uicore-page-stack/);
    assert.match(rendered, /lifeos-uicore-layout-module is-primary/);
    assert.match(rendered, /lifeos-uicore-bounded-list/);
    assert.match(rendered, /核心指标/);
    assert.match(rendered, /条目/);
  });

  it("LifeOSUICore renderChartShell provides shared chart module surface", () => {
    const host = new FakeElement("div");
    const body = LifeOSUICore.renderChartShell(host as never, {
      title: "图表",
      count: 3,
      detail: "稳定高度",
      height: 240,
      className: "demo-chart is-wallet",
      priority: "primary"
    });
    body.createDiv({ text: "chart-body" });
    const rendered = host.text();
    assert.match(rendered, /lifeos-uicore-chart-shell/);
    assert.match(rendered, /demo-chart/);
    assert.match(rendered, /is-wallet/);
    assert.match(rendered, /图表/);
    assert.match(rendered, /chart-body/);
  });

  it("LifeOSUICore splits addClass tokens for Obsidian DOM compatibility", () => {
    const host = new FakeElement("div");
    LifeOSUICore.renderBoundedList(host as never, {
      title: "列表",
      items: ["A"],
      className: "custom-list is-compact",
      renderItem: (list, item) => list.createDiv({ text: item })
    });
    LifeOSUICore.renderLineChart(host as never, {
      title: "现金流趋势",
      detail: "公共折线图",
      className: "lifeos-finance-trend",
      points: [{ key: "2026-05-13", values: { net: 12 } }],
      series: [{ key: "net", label: "净流量" }],
      valueLabel: (value) => `￥${value.toFixed(2)}`
    });
    LifeOSUICore.renderDualAxisLineChart(host as never, {
      title: "情绪趋势",
      detail: "SVG 双线",
      className: "lifeos-emotion-chart",
      points: [{ key: "2026-05-13", leftValue: 1, rightValue: -2 }],
      leftAxis: { label: "当日情绪", valueLabel: String },
      rightAxis: { label: "E-I", valueLabel: String }
    });

    const rendered = host.text();
    assert.match(rendered, /lifeos-uicore-bounded-list/);
    assert.match(rendered, /custom-list/);
    assert.match(rendered, /is-compact/);
    assert.match(rendered, /lifeos-uicore-chart-shell/);
    assert.match(rendered, /lifeos-finance-trend/);
    assert.match(rendered, /lifeos-emotion-chart/);
  });

  it("LifeOSUICore renders shared chart renderer fallbacks for extensions", () => {
    const host = new FakeElement("div");
    LifeOSUICore.renderDivergingBarChart(host as never, {
      title: "收支分布",
      detail: "公共柱状图",
      className: "lifeos-finance-chart is-wallet",
      rows: [
        { label: "收入", value: 120 },
        { label: "支出", value: -45, meta: "餐饮" },
        { label: "零值", value: 0 }
      ],
      valueLabel: (value) => `￥${value.toFixed(2)}`
    });
    LifeOSUICore.renderLineChart(host as never, {
      title: "趋势",
      detail: "公共折线图",
      points: [
        { key: "2026-05-12", values: { income: 120, expense: -45, net: 75 }, meta: { count: 2 } },
        { key: "2026-05-13", values: { income: 40, expense: -10, net: 30 }, meta: { count: 1 } }
      ],
      series: [
        { key: "income", label: "收入" },
        { key: "expense", label: "支出" },
        { key: "net", label: "净流量" }
      ],
      valueLabel: (value) => `￥${value.toFixed(2)}`
    });

    const rendered = host.text();
    assert.match(rendered, /lifeos-uicore-chart-shell/);
    assert.match(rendered, /lifeos-uicore-chart-fallback/);
    assert.match(rendered, /收支分布/);
    assert.match(rendered, /支出 ￥-45\.00 · 餐饮/);
    assert.doesNotMatch(rendered, /零值/);
    assert.match(rendered, /趋势/);
    assert.match(rendered, /2026-05-12 收入 ￥120\.00 · 支出 ￥-45\.00 · 净流量 ￥75\.00/);
    assert.match(rendered, /lifeos-finance-legend/);
  });

  it("LifeOSUICore exposes shared heatmap cell and gradient legend primitives", () => {
    const host = new FakeElement("div");
    LifeOSUICore.renderHeatmapCell(host as never, {
      label: ["Mon", "5/13"],
      value: -12,
      valueLabel: "-12",
      background: "red",
      title: "Mon -12",
      className: "demo-cell",
      labelClassName: "demo-label",
      valueClassName: "demo-value",
      onClick: () => undefined
    });
    LifeOSUICore.renderGradientLegend(host as never, [
      { label: "Expense", maxValue: "-100", gradientClassName: "demo-gradient" }
    ], "demo-legend");

    const rendered = host.text();
    assert.match(rendered, /lifeos-uicore-heatmap-cell/);
    assert.match(rendered, /demo-cell/);
    assert.match(rendered, /has-data/);
    assert.match(rendered, /is-negative/);
    assert.match(rendered, /Mon/);
    assert.match(rendered, /5\/13/);
    assert.match(rendered, /-12/);
    assert.match(rendered, /lifeos-uicore-gradient-legend/);
    assert.match(rendered, /demo-legend/);
    assert.match(rendered, /demo-gradient/);
    assert.match(rendered, /Expense -100/);
  });

  it("LifeOSUICore exposes openable display, timeline, and calendar heatmap primitives", () => {
    const opened: Array<{ path: string; line?: number }> = [];
    const app = {
      workspace: {
        openLinkText: async (path: string, _source: string, _newLeaf: boolean, state?: { eState?: { line?: number } }) => {
          opened.push({ path, line: state?.eState?.line });
        }
      }
    };
    const host = new FakeElement("div");
    const display = host.createDiv();
    LifeOSUICore.renderDisplay(display as never, {
      app: app as never,
      text: "可打开标题",
      sourcePath: "Daily.md",
      line: 7
    });
    display.click();
    LifeOSUICore.renderTimeline(host as never, {
      app: app as never,
      title: "UICore 时间线",
      items: [{
        title: "讨论验收",
        displayParts: [{ type: "text" as const, text: "讨论验收" }],
        occurredAt: Date.parse("2026-05-14"),
        time: 2,
        emotion: -1,
        sourcePath: "Daily.md",
        line: 8
      }],
      item: (item) => item
    });
    LifeOSUICore.renderCalendarHeatmap(host as never, {
      app: app as never,
      title: "UICore 热力图",
      days: [{
        day: "2026-05-14",
        count: 1,
        totalTime: 2,
        net: -30,
        items: [{ sourcePath: "Daily.md", line: 9, displayText: "午餐", amount: -30, time: 2 }]
      }]
    });

    const rendered = host.text();
    assert.match(rendered, /lifeos-source-openable/);
    assert.match(rendered, /lifeos-uicore-timeline/);
    assert.match(rendered, /UICore 时间线/);
    assert.match(rendered, /讨论验收/);
    assert.match(rendered, /T 2/);
    assert.match(rendered, /♥-1/);
    assert.match(rendered, /R:Daily/);
    assert.match(rendered, /UICore 热力图/);
    assert.match(rendered, /lifeos-calendar-controls/);
    assert.match(rendered, /lifeos-calendar-month-grid/);
    assert.deepEqual(opened, [{ path: "Daily.md", line: 7 }]);
  });

  it("registerLifeOSView provides stable extension context with ui and openSource", async () => {
    const registry = new ViewRegistry();
    const opened: Array<{ path: string; line?: number }> = [];
    const app = {
      workspace: {
        openLinkText: async (path: string, _source: string, _newLeaf: boolean, state?: { eState?: { line?: number } }) => {
          opened.push({ path, line: state?.eState?.line });
        }
      }
    };
    registerLifeOSView(registry, "extension-roster", async (ctx) => {
      assert.equal(ctx.params.scope, "demo");
      ctx.ui.renderRoster(ctx.container, {
        title: "扩展列表",
        items: [{ name: "条目", displayText: "条目", cleanText: "条目", tags: ["demo"], links: ["Vault/条目.md"] }],
        columns: [{ key: "name", label: "名称" }],
        mobileCard: { title: (item) => String(item.name) },
        filters: { links: false, tags: { maxVisible: 4, excludePathLike: true } },
        pageSize: 10
      });
      await ctx.openSource("Vault/条目.md", 12);
    });

    const host = new FakeElement("div");
    await registry.render("extension-roster", host as never, { app, consumers: {} } as never, { scope: "demo" });
    const rendered = host.text();
    assert.match(rendered, /扩展列表/);
    assert.match(rendered, /lifeos-uicore-roster/);
    assert.doesNotMatch(rendered, /Vault\/条目/);
    assert.deepEqual(opened, [{ path: "Vault/条目.md", line: 12 }]);
  });

  it("LifeOSViewExtensionRegistry registers, lists, renders, and unregisters public UICore extensions", async () => {
    const registry = new ViewRegistry();
    const extensions = new LifeOSViewExtensionRegistry(registry);
    const app = { workspace: { openLinkText: async () => undefined } };
    const unregister = extensions.register("reading-roster", async (ctx) => {
      ctx.ui.renderRoster(ctx.container, {
        title: "阅读视图",
        items: [{ name: "书籍", displayText: "书籍", cleanText: "书籍", tags: ["阅读"], links: [] }],
        columns: [{ key: "name", label: "名称" }],
        mobileCard: { title: (item) => String(item.name) },
        filters: { tags: { maxVisible: 4 }, links: false },
        pageSize: 10
      });
    }, { description: "阅读条目示例" });

    assert.deepEqual(extensions.list(), [{ id: "reading-roster", description: "阅读条目示例", source: "extension" }]);

    const host = new FakeElement("div");
    await registry.render("reading-roster", host as never, { app, consumers: {} } as never, {});
    assert.match(host.text(), /阅读视图/);
    assert.match(host.text(), /lifeos-uicore-roster/);

    unregister();
    assert.equal(extensions.has("reading-roster"), false);
    const missingHost = new FakeElement("div");
    await registry.render("reading-roster", missingHost as never, { app, consumers: {} } as never, {});
    assert.match(missingHost.text(), /Unknown LifeOS view/);
  });
});

class FakeElement {
  readonly children: FakeElement[] = [];
  private textValue = "";
  private classText = "";
  private readonly listeners = new Map<string, Array<(event: FakeEvent) => void>>();
  value = "";
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};

  constructor(readonly tagName: string) {}

  get textContent(): string {
    return this.textValue;
  }

  set textContent(value: string) {
    this.textValue = String(value ?? "");
  }

  empty(): void {
    this.children.length = 0;
    this.textValue = "";
  }

  addClass(cls: string): void {
    if (/\s/.test(cls)) throw new Error(`addClass received multiple class tokens: ${cls}`);
    this.classText += ` ${cls}`;
  }

  toggleClass(cls: string, active: boolean): void {
    if (active) this.addClass(cls);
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
    if (options.cls) child.setClassName(options.cls);
    if (options.type) child.setClassName([child.className, options.type].filter(Boolean).join(" "));
    if (options.type) child.setAttribute("type", options.type);
    for (const [key, value] of Object.entries(options.attr ?? {})) child.setAttribute(key, value);
    this.children.push(child);
    return child;
  }

  addEventListener(type: string, listener: (event: FakeEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  click(): void {
    this.dispatch("click");
  }

  setAttribute(key: string, value: string): void {
    this.attributes[key] = value;
    this.dataset[key] = value;
  }

  hasAttribute(key: string): boolean {
    return Object.hasOwn(this.dataset, key);
  }

  querySelectorAll(): FakeElement[] {
    return this.children;
  }

  private dispatch(type: string): void {
    const event: FakeEvent = {
      preventDefault: () => undefined,
      stopPropagation: () => undefined
    };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  text(): string {
    return [this.classText, this.textValue, ...this.children.map((child) => child.text())].join(" ");
  }

  get className(): string {
    return this.classText.trim();
  }

  private setClassName(value: string): void {
    this.classText = value;
  }
}

interface FakeElementOptions {
  cls?: string;
  text?: string | number;
  type?: string;
  placeholder?: string;
  attr?: Record<string, string>;
}

interface FakeEvent {
  preventDefault: () => void;
  stopPropagation: () => void;
}

function findByClass(root: FakeElement, className: string): FakeElement | null {
  if (root.className.split(/\s+/).includes(className)) return root;
  for (const child of root.children) {
    const match = findByClass(child, className);
    if (match) return match;
  }
  return null;
}

function findByText(root: FakeElement, text: string): FakeElement | null {
  if (root.textContent.includes(text)) return root;
  for (const child of root.children) {
    const match = findByText(child, text);
    if (match) return match;
  }
  return null;
}

function findByAttr(root: FakeElement, key: string, value: string): FakeElement | null {
  if (root.attributes[key] === value) return root;
  for (const child of root.children) {
    const match = findByAttr(child, key, value);
    if (match) return match;
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function monthDayFromToday(offsetDays: number): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateKeyFromToday(offsetDays: number): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
