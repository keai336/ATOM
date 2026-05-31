import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { App } from "obsidian";
import { FinanceConsumer } from "../src/consumer/finance-consumer";
import {
  financeBusinessPathMatches,
  registerFinanceAnalysisView
} from "../src/apps/collections/finance/finance/views/finance-analysis";
import { registerWalletCollectionView } from "../src/apps/collections/finance/wallet/views/wallet-collection";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { ViewRegistry } from "../src/view/view-registry";
import { FakeElement } from "./test-utils";

describe("finance app view UI", () => {
  it("renders wallet collection prediction as cash-flow forecast with daily spend defaulted to 20", async () => {
    const registry = new ViewRegistry();
    registerWalletCollectionView(registry);
    const container = new FakeElement();

    await registry.render("wallet-collection", container as never, {
      app: fakeApp(),
      consumers: {
        wallet: {
          collection: async () => ({
            kind: "wallet.collection",
            generatedAt: Date.now(),
            source: "query",
            items: [],
            metrics: { totalBalance: 1000, availableCredit: 1200, futureInflow: 0, futureOutflow: 0 },
            futureBills: []
          })
        }
      }
    } as never);

    assert.match(container.textContent, /现金流预测/);
    assert.match(container.textContent, /日消费 ¥20\.00/);
  });

  it("splits finance top transactions into expense and income columns", async () => {
    const registry = new ViewRegistry();
    registerFinanceAnalysisView(registry);
    const container = new FakeElement();

    await registry.render("finance-analysis", container as never, financeContext(financeRows()), {
      tab: "transactions",
      startDate: "2026-05-01",
      endDate: "2026-05-31"
    });

    assert.match(container.textContent, /支出 Top 10/);
    assert.match(container.textContent, /收入 Top 10/);
    assert.match(container.textContent, /全部交易/);
    assert.match(container.textContent, /支出项目 12/);
    assert.match(container.textContent, /收入项目 1/);
  });

  it("renders finance category drilldown and rank through bounded progressive core lists", async () => {
    const registry = new ViewRegistry();
    registerFinanceAnalysisView(registry);
    const container = new FakeElement();

    await registry.render("finance-analysis", container as never, financeContext(financeRows()), {
      tab: "category",
      startDate: "2026-05-01",
      endDate: "2026-05-31"
    });

    assert.match(container.textContent, /支出分类/);
    assert.match(container.textContent, /收入分类/);
    assert.match(container.textContent, /下钻明细/);
    assert.match(container.textContent, /支出分类排行/);
    assert.match(container.textContent, /收入分类排行/);
    assert.match(container.textContent, /支出分类排行 10 \/ 12/);
    assert.ok(container.findByClass("atom-uicore-bounded-list"));
  });

  it("renders finance previous-period comparison as a dedicated responsive page", async () => {
    const registry = new ViewRegistry();
    registerFinanceAnalysisView(registry);
    const container = new FakeElement();

    await registry.render("finance-analysis", container as never, financeContext(financeRows()), {
      tab: "compare",
      startDate: "2026-05-01",
      endDate: "2026-05-31"
    });

    assert.match(container.textContent, /同期对比/);
    assert.match(container.textContent, /本期支出/);
    assert.match(container.textContent, /支出 · 分类1/);
    assert.match(container.textContent, /本期 ¥/);
    assert.match(container.textContent, /上期 ¥/);
    assert.match(container.textContent, /差额/);
    assert.ok(container.findByClass("atom-finance-compare-row"));
    assert.ok(container.findByClass("atom-uicore-bounded-list"));
  });

  it("keeps uncategorized finance drilldown rows visible after selecting the uncategorized segment", () => {
    assert.equal(financeBusinessPathMatches(["记账"], ["未分类"]), true);
    assert.equal(financeBusinessPathMatches(["记账", "零食"], ["零食", "未分类"]), true);
    assert.equal(financeBusinessPathMatches(["记账", "零食"], ["未分类"]), false);
  });

  it("does not group finance accounts by ordinary note links that precede the real wallet", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const parser = new MarkdownParserRuntime();
    const contracts = createDefaultContractRegistry();
    const wallet = snapshotFromMarkdown("03 钱包/中国银行.md", `---
tags: [钱包]
---
`);
    const bill = snapshotFromMarkdown("01 日记/2026-05-19.md", `- [[02 笔记/记一次抽奖-5226]] [[03 钱包/中国银行|中国银行]] 中奖提现 #记账
  - 4200
  - BILL:2026-05-19
`);

    for (const snapshot of [wallet, bill]) {
      const parsed = await parser.parse(snapshot);
      const extensions = contracts.apply(parsed.atoms, parsed.objects);
      await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    }

    const analysis = await new FinanceConsumer(store).analysisWindow({
      startDate: "2026-05-01",
      endDate: "2026-05-31"
    });
    const accountRows = analysis.account.items as Array<Record<string, unknown>>;

    assert.equal(accountRows.length, 1);
    assert.equal(accountRows[0]?.method, "中国银行");
    assert.equal(accountRows[0]?.walletPath, "03 钱包/中国银行.md");
    assert.equal(accountRows.some((row) => String(row.method).includes("记一次抽奖")), false);
  });
});

function financeContext(currentRows: Array<Record<string, unknown>>) {
  return {
    app: fakeApp(),
    consumers: {
      finance: {
        analysisWindow: async (range: { startDate?: string; endDate?: string }) => {
          const rows = range.startDate === "2026-05-01" ? currentRows : previousFinanceRows();
          return financeAnalysis(rows);
        }
      }
    }
  } as never;
}

function financeAnalysis(rows: Array<Record<string, unknown>>) {
  return {
    overview: {
      kind: "finance.overview.window",
      generatedAt: Date.now(),
      source: "query",
      items: [],
      metrics: {
        income: rows.filter((row) => Number(row.amount) > 0).reduce((sum, row) => sum + Number(row.amount), 0),
        expense: rows.filter((row) => Number(row.amount) < 0).reduce((sum, row) => sum + Number(row.amount), 0),
        net: rows.reduce((sum, row) => sum + Number(row.amount), 0),
        count: rows.length
      }
    },
    daily: { kind: "financeDailySummary.window", generatedAt: Date.now(), source: "query", items: [] },
    category: { kind: "financeCategorySummary.window", generatedAt: Date.now(), source: "query", items: categorySummary(rows) },
    account: { kind: "financeAccountSummary.window", generatedAt: Date.now(), source: "query", items: [] },
    trend: { kind: "financeTrend.window", generatedAt: Date.now(), source: "query", items: [] },
    transactions: { kind: "financeTransactions.window", generatedAt: Date.now(), source: "query", items: rows, metrics: { count: rows.length } }
  };
}

function categorySummary(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const byCategory = new Map<string, number>();
  for (const row of rows) {
    const category = String(row.category ?? "未分类");
    byCategory.set(category, (byCategory.get(category) ?? 0) + Number(row.amount ?? 0));
  }
  return [...byCategory.entries()].map(([category, amount]) => ({ category, amount }));
}

function financeRows(): Array<Record<string, unknown>> {
  const expenses = Array.from({ length: 12 }, (_, index) => ({
    amount: -(index + 1) * 10,
    day: "2026-05-15",
    category: `分类${index + 1}`,
    method: "现金",
    sourcePath: `01 日记/支出${index + 1}.md`,
    line: index + 1,
    tags: [`分类${index + 1}`],
    displayText: `支出项目 ${index + 1}`,
    cleanText: `支出项目 ${index + 1}`,
    occurredAt: Date.parse("2026-05-15")
  }));
  const income = [
    { amount: 1000, day: "2026-05-20", category: "工资", method: "银行卡", sourcePath: "01 日记/收入1.md", line: 1, tags: ["工资"], displayText: "收入项目 1", cleanText: "收入项目 1", occurredAt: Date.parse("2026-05-20") },
    { amount: 200, day: "2026-05-22", category: "奖金", method: "银行卡", sourcePath: "01 日记/收入2.md", line: 2, tags: ["奖金"], displayText: "收入项目 2", cleanText: "收入项目 2", occurredAt: Date.parse("2026-05-22") }
  ];
  return [...expenses, ...income];
}

function previousFinanceRows(): Array<Record<string, unknown>> {
  return [
    { amount: -80, day: "2026-04-15", category: "分类1", method: "现金", sourcePath: "01 日记/上期支出.md", line: 1, tags: ["分类1"], displayText: "上期支出", cleanText: "上期支出", occurredAt: Date.parse("2026-04-15") },
    { amount: 900, day: "2026-04-20", category: "工资", method: "银行卡", sourcePath: "01 日记/上期收入.md", line: 1, tags: ["工资"], displayText: "上期收入", cleanText: "上期收入", occurredAt: Date.parse("2026-04-20") }
  ];
}

function fakeApp(): App {
  return {
    workspace: {
      openLinkText: async () => undefined
    }
  } as unknown as App;
}
