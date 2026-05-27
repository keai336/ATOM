import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { indexedDB } from "fake-indexeddb";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { IndexedDbIndexStore } from "../src/index/indexeddb-index-store";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { createDefaultProjectionRegistry } from "../src/projection/builtin-projections";
import { ProjectionEngine } from "../src/projection/projection-engine";
import { projectionPayloadLegacyView } from "../src/projection/projection-payload";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { registerDefaultViews } from "../src/view/views";
import { ViewRegistry } from "../src/view/view-registry";
import { INDEX_SCHEMA_VERSION } from "../src/constants";
import { FakeElement, findByAttr } from "./test-utils";

Object.defineProperty(globalThis, "indexedDB", {
  value: indexedDB,
  configurable: true
});

describe("LifeOS living cost runtime", () => {
  let store: MemoryIndexStore;
  let parser: MarkdownParserRuntime;

  beforeEach(async () => {
    store = new MemoryIndexStore();
    parser = new MarkdownParserRuntime();
    await store.open();
  });

  it("keeps expected and actual LIFE semantics aligned", async () => {
    const snapshot = snapshotFromMarkdown("01 journal/2026-07-14-life.md", `- [[WalletA]] lifetime #journal
  - -365
  - LIFE:365@@
- [[WalletA]] short-run #journal
  - -30
  - LIFE:30@12
- [[WalletA]] date-run #journal
  - -100
  - LIFE:100@20260601
`);
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);

    assert.equal(parsed.atoms.length, 3);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 365 && extension.payload.lifetime === true && extension.payload.retired === false && extension.payload.actualDays === 365), true);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 30 && extension.payload.actualDays === 12), true);
    assert.equal(extensions.some((extension) => extension.namespace === "livingCost" && extension.payload.days === 100 && extension.payload.retiredDate === "2026-06-01"), true);
  });

  it("strips task markers from bill display text while preserving wallet and project links", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-02-13 周五.md", `---
tags:
  - 日记
创建时间: 2026-02-13T00:07:00
---
- [ ] [[中国银行]] 火车票 #记账 #通勤 #报销 [[华鼎装饰]]
  - -329.92
  - 回项目的
`);
    const parsed = await parser.parse(snapshot);
    const bill = parsed.atoms.find((atom) => atom.atomType === "bill");

    assert.ok(bill);
    assert.equal(bill?.cleanText, "火车票");
    assert.equal(bill?.displayText, "火车票 华鼎装饰");
    assert.equal(bill?.displayParts?.some((part) => part.type === "text" && part.text.includes("[]")), false);
    assert.ok(parsed.links.some((link) => link.atomId === bill?.atomId && link.role === "wallet" && link.targetName === "中国银行"));
    assert.ok(parsed.links.some((link) => link.atomId === bill?.atomId && link.role === "object" && link.targetName === "华鼎装饰"));

    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    const profile = await new LifeOSConsumers(store).project.profile({ name: "华鼎装饰" });
    const transaction = (profile.items[0] as { transactions?: Array<Record<string, unknown>> }).transactions?.[0];
    assert.equal(transaction?.wallet, "中国银行");
    assert.equal(transaction?.walletPath, "中国银行.md");
  });

  it("defaults link-only bill descriptions to the source file label", async () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-11 去路何处-1530.md", `---
tags:
  - 日记
---
- [[中国银行]] [[华鼎装饰]] #记账
  - -1530
`);
    const parsed = await parser.parse(snapshot);
    const bill = parsed.atoms.find((atom) => atom.atomType === "bill");

    assert.ok(bill);
    assert.equal(bill?.cleanText, "2026-05-11 去路何处-1530");
    assert.equal(bill?.displayText, "2026-05-11 去路何处-1530");
    assert.deepEqual(bill?.displayParts, [{
      type: "link",
      target: "01 日记/2026-05-11 去路何处-1530",
      alias: "2026-05-11 去路何处-1530",
      text: "2026-05-11 去路何处-1530"
    }]);
    assert.ok(parsed.links.some((link) => link.atomId === bill?.atomId && link.role === "wallet" && link.targetName === "中国银行"));
    assert.ok(parsed.links.some((link) => link.atomId === bill?.atomId && link.role === "object" && link.targetName === "华鼎装饰"));
  });

  it("defaults link-only event descriptions to the source file label", async () => {
    const snapshot = snapshotFromMarkdown("02 事件/年度会员.md", `- [[华鼎装饰]]
  - 2,1
- [[验收项目]]
`);
    const parsed = await parser.parse(snapshot);
    const events = parsed.atoms.filter((atom) => atom.atomType === "event");

    assert.equal(events.length, 2);
    assert.equal(events[0]?.cleanText, "年度会员");
    assert.equal(events[0]?.displayText, "年度会员");
    assert.equal(events[0]?.value.time, 2);
    assert.equal(events[0]?.value.emotion, 1);
    assert.equal(events[1]?.cleanText, "年度会员");
    assert.equal(events[1]?.displayText, "年度会员");
    assert.equal(events[1]?.value.valueDefaulted, true);
    assert.ok(parsed.links.some((link) => link.atomId === events[0]?.atomId && link.role === "object" && link.targetName === "华鼎装饰"));
    assert.ok(parsed.links.some((link) => link.atomId === events[1]?.atomId && link.role === "object" && link.targetName === "验收项目"));
  });

  it("includes standalone bill pages linked to a diary in diary profile datasets", async () => {
    const diary = snapshotFromMarkdown("01 日记/2026-05-18 周一.md", `---
tags:
  - 日记
---
`);
    const standaloneBill = snapshotFromMarkdown("02 事件/022 事/哈哈-1024.md", `---
tags:
  - 记账
心情: Happy
创建时间: 2026-05-18 20:07
关联:
  - 样例工资卡
值: 1
类型: 钱包
---
`);
    const transferBill = snapshotFromMarkdown("02 事件/022 事/转账-1024.md", `---
tags:
  - 记账
  - 转账
创建时间: 2026-05-18 21:00
关联:
  - 样例工资卡
值: 99
类型: 钱包
---
`);
    for (const snapshot of [diary, standaloneBill]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    {
      const parsed = await parser.parse(transferBill);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(transferBill.path, { ...parsed, extensions });
    }

    const dataset = await new LifeOSConsumers(store).activity.diary(diary.path);
    const items = dataset.items as Array<Record<string, unknown>>;
    const bill = items.find((item) => item.sourcePath === standaloneBill.path && item.atomType === "bill");
    const transfer = items.find((item) => item.sourcePath === transferBill.path && item.atomType === "bill");
    const relatedSources = (dataset as typeof dataset & { relatedSources?: Array<Record<string, unknown>> }).relatedSources ?? [];

    assert.ok(bill);
    assert.equal(bill.displayText, "哈哈-1024");
    assert.equal(Number(bill.amount), 1);
    assert.equal(transfer, undefined);
    assert.ok(relatedSources.some((source) => source.sourcePath === standaloneBill.path && source.label === "哈哈-1024"));
  });

  it("exposes expected and actual daily totals in the consumer", async () => {
    const activeDate = dateKeyFromToday(-2);
    const retiredDate = dateKeyFromToday(-10);
    const snapshots = [
      snapshotFromMarkdown(`01 日记/${activeDate}.md`, `- [[钱包A]] 订阅会员 #记账
  - -300
  - LIFE:30
`),
      snapshotFromMarkdown(`01 日记/${retiredDate}.md`, `- [[钱包A]] 临时服务 #记账
  - -100
  - LIFE:20@1
`)
    ];

    for (const snapshot of snapshots) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const items = await new LifeOSConsumers(store).livingCost.items();
    const retiredItem = (items.items as Array<Record<string, unknown>>).find((item) => Number(item.cost ?? 0) === 100);

    assert.equal(items.metrics?.activeCount, 1);
    assert.equal(items.metrics?.expectedDailyCost, 15);
    assert.equal(items.metrics?.actualDailyCost, 10);
    assert.equal(Number(retiredItem?.expectedTodayCost ?? 0), 5);
    assert.equal(Number(retiredItem?.todayCost ?? 0), 0);
    assert.equal(Number(retiredItem?.actualDailyCost ?? 0), 100);
    assert.deepEqual(retiredItem?.expectedPlan, {
      startDate: dateKeyFromToday(-9),
      endDate: dateKeyFromToday(10),
      days: 20,
      dailyCost: 5
    });
    assert.deepEqual(retiredItem?.actualPlan, {
      startDate: dateKeyFromToday(-9),
      endDate: dateKeyFromToday(-9),
      days: 1,
      dailyCost: 100,
      declared: true
    });
  });

  it("keeps open-ended living cost actual daily cost at expected rate while still within expected days", async () => {
    const activeDate = dateKeyFromToday(-10);
    const snapshot = snapshotFromMarkdown(`01 日记/${activeDate}.md`, `- [[钱包A]] 老人桌面 #记账 #订阅
  - -90
  - LIFE:30
`);

    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });

    const items = await new LifeOSConsumers(store).livingCost.items();
    const item = (items.items as Array<Record<string, unknown>>)[0];

    assert.equal(item?.isActive, true);
    assert.equal(item?.isRetired, false);
    assert.equal(item?.elapsed, 10);
    assert.equal(item?.dailyCost, 3);
    assert.equal(item?.actualDailyCost, 3);
    assert.equal(item?.todayCost, 3);
    assert.equal(items.metrics?.expectedDailyCost, 3);
    assert.equal(items.metrics?.actualDailyCost, 3);
  });

  it("uses elapsed days for open-ended living cost actual daily cost only after expected days are exceeded", async () => {
    const activeDate = dateKeyFromToday(-40);
    const snapshot = snapshotFromMarkdown(`01 日记/${activeDate}.md`, `- [[钱包A]] 逾期服役 #记账 #订阅
  - -90
  - LIFE:30
`);

    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });

    const items = await new LifeOSConsumers(store).livingCost.items();
    const item = (items.items as Array<Record<string, unknown>>)[0];

    assert.equal(item?.isActive, true);
    assert.equal(item?.isRetired, false);
    assert.equal(item?.elapsed, 40);
    assert.equal(item?.dailyCost, 3);
    assert.equal(item?.actualDailyCost, 2.25);
    assert.equal(item?.todayCost, 2.25);
    assert.equal(item?.progressBaseDays, 40);
    assert.equal(item?.remaining, 0);
    assert.deepEqual(item?.expectedPlan, {
      startDate: dateKeyFromToday(-39),
      endDate: dateKeyFromToday(-10),
      days: 30,
      dailyCost: 3
    });
    assert.deepEqual(item?.actualPlan, {
      startDate: dateKeyFromToday(-39),
      endDate: dateKeyFromToday(0),
      days: 40,
      dailyCost: 2.25,
      declared: false
    });
  });

  it("renders living cost as expected and actual pairs", async () => {
    const activeDate = dateKeyFromToday(-2);
    const retiredDate = dateKeyFromToday(-10);
    const snapshots = [
      snapshotFromMarkdown(`01 日记/${activeDate}.md`, `- [[钱包A]] 订阅会员 #记账
  - -300
  - LIFE:30
`),
      snapshotFromMarkdown(`01 日记/${retiredDate}.md`, `- [[钱包A]] 临时服务 #记账
  - -100
  - LIFE:20@1
`)
    ];

    for (const snapshot of snapshots) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const consumers = new LifeOSConsumers(store);
    const registry = new ViewRegistry();
    registerDefaultViews(registry, async () => ({
      schemaVersion: INDEX_SCHEMA_VERSION,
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

    const container = new FakeElement("div");
    const context = {
      app: { workspace: { openLinkText: async () => undefined, getActiveFile: () => null } },
      consumers
    } as never;

    await registry.render("living-cost", container as never, context, {});
    assert.match(container.text(), /预期年化/);
    assert.match(container.text(), /实际年化/);
    assert.match(container.text(), /预期/);
    assert.match(container.text(), /实际/);

    findByAttr(container, "data-value", "retired")?.click();
    const retiredRendered = container.text();
    assert.match(retiredRendered, /预期/);
    assert.match(retiredRendered, /实际/);
    assert.match(retiredRendered, /100\.00/);
  });

  it("applies wallet initial balance to profile and summary projections", async () => {
    const snapshot = snapshotFromMarkdown("03 人物/钱包/测试钱包.md", `---
tags: [钱包]
信用: 12000
还款日: [15, 14, 15]
初始余额: 1000
---

# 测试钱包
`, {
      tags: ["钱包"],
      信用: 12000,
      还款日: [15, 14, 15],
      初始余额: 1000
    });

    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const projections = await store.queryProjections({ namespace: "walletSummary" });
    const walletSummary = projections.find((projection) => projection.ownerId === parsed.objects[0]?.objectId)?.payload;
    const readableSummary = walletSummary ? projectionPayloadLegacyView(walletSummary) : undefined;
    assert.equal(readableSummary?.initialBalance, 1000);
    assert.equal(readableSummary?.positiveBalance, 1000);
    assert.equal(readableSummary?.currentBalance, 1000);
    assert.equal(readableSummary?.availableCredit, 13000);

    const profile = await new LifeOSConsumers(store).wallet.profile({ path: snapshot.path });
    const summary = (profile.items[0] as Record<string, unknown>).summary as Record<string, unknown>;
    assert.equal(summary.initialBalance, 1000);
    assert.equal(summary.positiveBalance, 1000);
    assert.equal(summary.currentBalance, 1000);
    assert.equal(summary.availableCredit, 13000);
  });

  it("keeps wallet debt semantics aligned between projection and profile consumer", async () => {
    const walletSnapshot = snapshotFromMarkdown("03 人物/钱包/信用卡.md", `---
tags: [钱包]
类型: credit-card
信用额度: 12000
还款日: [15, 14, 15]
初始余额: 0
---

# 信用卡
`);
    const billSnapshot = snapshotFromMarkdown("01 日记/2099-05-20 钱包.md", `- [[03 人物/钱包/信用卡|信用卡]] 普通消费 #记账
  - -5000
  - BILL:2099-05-20
- [[03 人物/钱包/信用卡|信用卡]] 借款 #记账 #贷款
  - -1000
  - BILL:2099-05-20
- [[03 人物/钱包/信用卡|信用卡]] 还款 #记账 #贷款
  - 500
  - BILL:2099-05-21
- [[03 人物/钱包/信用卡|信用卡]] 普通分期 #记账
  - -1200
  - BILL:2099-06-15; MULTI:12
- [[03 人物/钱包/信用卡|信用卡]] 贷款分期 #记账 #贷款
  - -600
  - BILL:2099-06-15; MULTI:3
`);

    for (const snapshot of [walletSnapshot, billSnapshot]) {
      const parsed = await parser.parse(snapshot);
      const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }
    await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

    const projections = await store.queryProjections({ namespace: "walletSummary" });
    const walletSummary = projections
      .map((projection) => projectionPayloadLegacyView(projection.payload))
      .find((payload) => payload.sourcePath === walletSnapshot.path);
    assert.equal(walletSummary?.creditLimit, 12000);
    assert.equal(walletSummary?.positiveBalance, -6200);
    assert.equal(walletSummary?.debt, -1100);
    assert.equal(walletSummary?.liabilities, 1100);
    assert.equal(walletSummary?.currentBalance, -7300);
    assert.equal(walletSummary?.availableCredit, 4700);

    const consumers = new LifeOSConsumers(store);
    const profile = await consumers.wallet.profile({ path: walletSnapshot.path });
    const summary = (profile.items[0] as Record<string, unknown>).summary as Record<string, unknown>;
    assert.equal(summary.creditLimit, 12000);
    assert.equal(summary.positiveBalance, -6200);
    assert.equal(summary.debt, -1100);
    assert.equal(summary.liabilities, 1100);
    assert.equal(summary.currentBalance, -7300);
    assert.equal(summary.availableCredit, 4700);
    assert.equal(summary.futureOutflow, -1600);

    const repaymentBills = (profile.items[0] as Record<string, unknown>).repaymentBills as Array<Record<string, unknown>>;
    const plainLoanBill = repaymentBills.find((bill) => bill.type === "repayment" && bill.value === -1000);
    assert.equal(plainLoanBill?.date, "2099-06-15");
    assert.equal(plainLoanBill?.sourcePath, billSnapshot.path);
    const repaymentBill = repaymentBills.find((bill) => bill.type === "repayment" && bill.value === 500);
    assert.equal(repaymentBill?.date, "2099-05-21");
    assert.equal(repaymentBills.filter((bill) => bill.type === "installment").length, 3);
    assert.equal(repaymentBills.some((bill) => bill.description === "普通分期"), false);

    const collection = await consumers.wallet.collection();
    const collectionLoanBill = collection.futureBills.find((bill) => bill.type === "repayment" && bill.value === -1000);
    assert.equal(collectionLoanBill?.date, "2099-06-15");
    assert.equal(collectionLoanBill?.walletPath, walletSnapshot.path);
  });

  it("queries dirty projections without using invalid IndexedDB keys", async () => {
    const store = new IndexedDbIndexStore(`runtime-test-${Date.now()}`);
    await store.open();
    try {
      await store.upsertProjection({
        projectionId: "projection-a",
        namespace: "test",
        key: "a",
        ownerType: "global",
        payload: { value: 1 },
        dependencies: [],
        dirty: true,
        computedAt: Date.now(),
        version: "1"
      });
      await store.upsertProjection({
        projectionId: "projection-b",
        namespace: "test",
        key: "b",
        ownerType: "global",
        payload: { value: 2 },
        dependencies: [],
        dirty: false,
        computedAt: Date.now(),
        version: "1"
      });

      const dirty = await store.queryProjections({ dirty: true });
      assert.equal(dirty.length, 1);
      assert.equal(dirty[0]?.projectionId, "projection-a");
    } finally {
      await store.close();
    }
  });
});



function dateKeyFromToday(offsetDays: number): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
