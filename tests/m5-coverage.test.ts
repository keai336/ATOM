import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { ContractRegistry } from "../src/contracts/contract-registry";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { AtomTypeRegistry, ObjectTypeRegistry, frontmatterTags } from "../src/parser/registries";
import { AtomQueryService, linkedAtomsForTargets } from "../src/consumer/query-services";
import { walletRepaymentBills, walletSummaryFromExtensions } from "../src/apps/collections/finance/wallet/domain";
import { applyFilterBar } from "../src/view/filter-bar";
import type { AtomRecord, ObjectRecord, ExtensionRecord } from "../src/types";

describe("M5.1 focused coverage", () => {
  it("parser registries support custom atom and object definitions", async () => {
    const atomRegistry = new AtomTypeRegistry();
    atomRegistry.register({
      type: "habit",
      matches: (text) => /\bHABIT\s*:/i.test(text),
      parseValue: (text) => ({
        score: Number(text.match(/\bHABIT\s*:\s*(\d+)/i)?.[1] ?? 0),
        done: /done/i.test(text)
      })
    });
    const objectRegistry = new ObjectTypeRegistry();
    objectRegistry.register({ objectType: "habitArea", supertags: ["habit-area"], version: "habitArea@1" });

    const parser = new MarkdownParserRuntime({ atomRegistry, objectRegistry });
    const parsed = await parser.parse(snapshotFromMarkdown("Areas/Health.md", `---
tags: [habit-area]
aliases: [Wellness]
---
- Morning routine HABIT:7 done
`));

    assert.equal(parsed.objects[0]?.objectType, "habitArea");
    assert.equal(parsed.objects[0]?.props.objectProtocolVersion, "habitArea@1");
    assert.equal(parsed.atoms[0]?.atomType, "habit");
    assert.deepEqual(parsed.atoms[0]?.value, { score: 7, done: true });
    assert.deepEqual(frontmatterTags({ tags: "#habit-area focus" }), ["habit-area", "focus"]);
  });

  it("contract registry returns warning extensions when a parser throws", () => {
    const atom = fakeAtom({ atomType: "event", rawText: "BROKEN" });
    const registry = new ContractRegistry();
    registry.register({
      namespace: "broken",
      ownerType: "atom",
      version: "broken@1",
      appliesTo: () => true,
      parse: () => {
        throw new Error("bad payload");
      }
    });

    const [extension] = registry.apply([atom], [], { now: 123 });

    assert.equal(extension.namespace, "broken");
    assert.deepEqual(extension.payload, { sourcePath: atom.sourcePath });
    assert.equal(extension.warnings[0]?.code, "contract_error");
    assert.equal(extension.updatedAt, 123);
  });

  it("built-in contracts tolerate empty protocol payloads and malformed numeric config", () => {
    const atom = fakeAtom({ atomType: "bill", value: {}, rawText: "[[Wallet]] empty bill BILL:bad MULTI:not-a-number LIFE:abc SOURCE:notalink" });
    const object = fakeObject({ objectType: "wallet", props: { creditLimit: "not-a-number", repaymentTerms: "x,y,z" } });
    const extensions = createDefaultContractRegistry().apply([atom], [object]);
    const wallet = extensions.find((extension) => extension.namespace === "wallet");
    const walletConfig = extensions.find((extension) => extension.namespace === "walletConfig");

    assert.equal(wallet?.payload.amount, null);
    assert.equal(wallet?.payload.billingDate, null);
    assert.equal(wallet?.payload.walletTarget, "Wallet");
    assert.deepEqual(wallet?.payload.repaymentRecords, []);
    assert.equal(walletConfig?.payload.creditLimit, null);
    assert.equal(walletConfig?.payload.repaymentTerms, null);

    const compatObject = fakeObject({ objectType: "wallet", props: { "账单日": 20, "还款日": 9 } });
    const compatConfig = createDefaultContractRegistry().apply([], [compatObject]).find((extension) => extension.namespace === "walletConfig");
    assert.deepEqual(compatConfig?.payload.repaymentTerms, [15, 20, 9]);
    assert.equal("billingDay" in (compatConfig?.payload ?? {}), false);
    assert.equal("repaymentDay" in (compatConfig?.payload ?? {}), false);
  });

  it("query services handle empty targets, source links, aliases, and missing tags", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const parser = new MarkdownParserRuntime();
    const snapshot = snapshotFromMarkdown("Daily.md", "- [[Project/Alias Target|Alias]] shipped\n  - 1, 0\n- SOURCE:[[Evidence]] ignored\n  - 1, 0\n");
    const parsed = await parser.parse(snapshot);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions: [] });

    assert.deepEqual(await linkedAtomsForTargets(store, []), []);
    assert.deepEqual(await new AtomQueryService(store).byTag("missing"), []);
    assert.equal((await linkedAtomsForTargets(store, ["Project/Alias Target"])).length, 1);
    assert.equal((await linkedAtomsForTargets(store, ["Alias"])).length, 1);
    assert.equal((await linkedAtomsForTargets(store, ["Evidence"])).length, 0);
  });

  it("filter bar search uses precomputed search text without JSON stringifying nested payloads", () => {
    const items = [
      { name: "Wallet Alpha", searchText: "wallet alpha cash", payload: { hidden: "needle" } },
      { name: "Wallet Beta", payload: { hidden: "needle" } }
    ];

    assert.deepEqual(applyFilterBar(items, { search: "cash" }).map((item) => item.name), ["Wallet Alpha"]);
    assert.deepEqual(applyFilterBar(items, { search: "needle" }).map((item) => item.name), []);
  });

  it("parses single-line bill atoms containing amount, date, wallet link and tag directly", async () => {
    const parser = new MarkdownParserRuntime();
    const parsed = await parser.parse(snapshotFromMarkdown("Journal.md", `
- BILL: 2026-05-15 -10 [[样例现金]] #记账
`));

    assert.equal(parsed.atoms.length, 1);
    const atom = parsed.atoms[0];
    assert.equal(atom.atomType, "bill");
    assert.deepEqual(atom.value, { amount: -10, billDate: "2026-05-15" });
  });

  it("walletRepaymentBills generates installment and manual bills using aligned payload properties", () => {
    const extensions = [
      {
        id: "ext:1",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:1",
        payload: {
          amount: -12000,
          installment: "MULTI:12",
          billDate: "2026-06-15",
          walletTarget: "招商信用卡"
        },
        updatedAt: 123
      },
      {
        id: "ext:2",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:2",
        payload: {
          amount: -1000,
          repaymentRecords: ["2026-07-20:500", "2026-08-20:600"],
          walletTarget: "招商信用卡"
        },
        updatedAt: 123
      }
    ] as any[] as ExtensionRecord[];

    const atoms = new Map<string, AtomRecord>([
      ["atom:1", fakeAtom({ atomId: "atom:1", value: { amount: -12000 }, rawText: "#贷款 MULTI:12" })],
      ["atom:2", fakeAtom({ atomId: "atom:2", value: { amount: -1000 }, rawText: "#贷款 2026-07-20@500#2026-08-20@600" })]
    ]);

    const tags = new Map<string, Array<{ tag: string }>>([
      ["atom:1", [{ tag: "贷款" }]],
      ["atom:2", [{ tag: "贷款" }]]
    ]);
    const config = {
      creditLimit: 20000,
      repaymentTerms: [15, 14, 15]
    };

    const bills = walletRepaymentBills(extensions, atoms, tags, config);

    const manualBills = bills.filter((b) => b.type === "manual");
    assert.equal(manualBills.length, 2);
    assert.equal(manualBills[0]?.date, "2026-07-20");
    assert.equal(manualBills[0]?.value, 500);
    assert.equal(manualBills[0]?.atomId, "atom:2");
    assert.equal(manualBills[1]?.date, "2026-08-20");
    assert.equal(manualBills[1]?.value, 600);

    const installmentBills = bills.filter((b) => b.type === "installment");
    assert.equal(installmentBills.length, 12);
    assert.equal(installmentBills[0]?.value, -1000);
    assert.equal(installmentBills[0]?.date, "2026-07-15");
    assert.equal(installmentBills[11]?.date, "2027-06-15");
  });

  it("walletRepaymentBills creates a default repayment plan for plain loan movements", () => {
    const extensions = [
      {
        id: "ext:loan",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:loan",
        payload: {
          amount: -12,
          billDate: "2026-05-23",
          walletTarget: "新钱包 2"
        },
        updatedAt: 123
      }
    ] as any[] as ExtensionRecord[];

    const atoms = new Map<string, AtomRecord>([
      ["atom:loan", fakeAtom({
        atomId: "atom:loan",
        atomType: "bill",
        value: { amount: -12, billDate: "2026-05-23" },
        rawText: "[[新钱包 2]] 测试 #记账 #贷款\n  - -12\n  - BILL:2026-05-23"
      })]
    ]);
    const tags = new Map<string, Array<{ tag: string }>>([
      ["atom:loan", [{ tag: "贷款" }]]
    ]);

    const bills = walletRepaymentBills(extensions, atoms, tags, { repaymentTerms: [15, 14, 15] });
    assert.equal(bills.length, 1);
    assert.equal(bills[0]?.type, "repayment");
    assert.equal(bills[0]?.date, "2026-06-15");
    assert.equal(bills[0]?.value, -12);
    assert.equal(bills[0]?.atomId, "atom:loan");
    assert.equal(bills[0]?.sourcePath, "Daily.md");
    const summary = walletSummaryFromExtensions(extensions, { creditLimit: 1000, repaymentTerms: [15, 14, 15] }, Date.parse("2026-05-23"), bills, atoms, tags);
    assert.equal(summary.currentBalance, -12);
    assert.equal(summary.positiveBalance, 0);
    assert.equal(summary.debt, -12);
    assert.equal(summary.availableCredit, 988);
    assert.equal(summary.futureOutflow, -12);

    const fallbackBills = walletRepaymentBills(extensions, atoms, tags, {});
    assert.equal(fallbackBills[0]?.type, "repayment");
    assert.equal(fallbackBills[0]?.date, "2026-06-15");
  });

  it("walletSummaryFromExtensions keeps ordinary credit spending out of debt", () => {
    const extensions = [
      {
        id: "ext:1",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:1",
        payload: {
          amount: -12.00, // 支出交易 12.00
          walletTarget: "新钱包 2"
        },
        updatedAt: 123
      }
    ] as any[] as ExtensionRecord[];

    const atoms = new Map<string, AtomRecord>([
      ["atom:1", fakeAtom({ atomId: "atom:1", value: { amount: -12.00 } })]
    ]);

    const tags = new Map<string, Array<{ tag: string }>>();

    // 测试场景 A：钱包 config 中指定了 type: "cash"，应当落入现金累加中
    const configCash = {
      type: "cash",
      initialBalance: 100
    };
    const summaryCash = walletSummaryFromExtensions(extensions, configCash, Date.now(), [], atoms, tags);
    // cash = initialBalance(100) + (-12) = 88.00
    assert.equal(summaryCash.currentBalance, 88.00);
    assert.equal(summaryCash.positiveBalance, 88.00);
    assert.equal(summaryCash.debt, 0);

    // 测试场景 B：钱包 config 属性完全缺省任何类型标识，应该鲁棒地默认兜底为 "cash"
    const configDefault = {
      initialBalance: 0
    };
    const summaryDefault = walletSummaryFromExtensions(extensions, configDefault, Date.now(), [], atoms, tags);
    // 默认兜底为 cash: cash = 0 + (-12) = -12.00
    assert.equal(summaryDefault.currentBalance, -12.00);
    assert.equal(summaryDefault.positiveBalance, -12.00);
    assert.equal(summaryDefault.debt, 0);

    const configCredit = { creditLimit: 5000 };
    const summaryCredit = walletSummaryFromExtensions(extensions, configCredit, Date.now(), [], atoms, tags);
    assert.equal(summaryCredit.currentBalance, -12.00);
    assert.equal(summaryCredit.positiveBalance, -12.00);
    assert.equal(summaryCredit.debt, 0);
    assert.equal(summaryCredit.availableCredit, 4988.00);
  });

  it("walletSummaryFromExtensions applies loan, repayment, and installment movements to debt", () => {
    const extensions = [
      {
        id: "ext:loan",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:loan",
        payload: { amount: -1000 },
        updatedAt: 123
      },
      {
        id: "ext:repay",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:repay",
        payload: { amount: 500 },
        updatedAt: 123
      },
      {
        id: "ext:multi",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:multi",
        payload: { amount: -1200, installment: "MULTI:12", billDate: "2026-06-15" },
        updatedAt: 123
      },
      {
        id: "ext:ordinary-multi",
        namespace: "wallet",
        ownerType: "atom" as const,
        ownerId: "atom:ordinary-multi",
        payload: { amount: -300, installment: "MULTI:3", billDate: "2026-06-15" },
        updatedAt: 123
      }
    ] as any[] as ExtensionRecord[];
    const atoms = new Map<string, AtomRecord>([
      ["atom:loan", fakeAtom({ atomId: "atom:loan", atomType: "bill", value: { amount: -1000 }, rawText: "#贷款" })],
      ["atom:repay", fakeAtom({ atomId: "atom:repay", atomType: "bill", value: { amount: 500 }, rawText: "还款 #贷款" })],
      ["atom:multi", fakeAtom({ atomId: "atom:multi", atomType: "bill", value: { amount: -1200 }, rawText: "#贷款 MULTI:12" })],
      ["atom:ordinary-multi", fakeAtom({ atomId: "atom:ordinary-multi", atomType: "bill", value: { amount: -300 }, rawText: "MULTI:3" })]
    ]);
    const tags = new Map<string, Array<{ tag: string }>>([
      ["atom:loan", [{ tag: "贷款" }]],
      ["atom:repay", [{ tag: "贷款" }]],
      ["atom:multi", [{ tag: "贷款" }]]
    ]);

    const summary = walletSummaryFromExtensions(extensions, { creditLimit: 5000 }, Date.now(), [], atoms, tags);
    assert.equal(summary.currentBalance, -2000);
    assert.equal(summary.positiveBalance, -300);
    assert.equal(summary.debt, -1700);
    assert.equal(summary.availableCredit, 3000);

    const bills = walletRepaymentBills(extensions, atoms, tags, { creditLimit: 5000 });
    const installmentBills = bills.filter((bill) => bill.type === "installment");
    assert.equal(installmentBills.length, 12);
    assert.equal(installmentBills[0]?.value, -100);
  });

  it("ObsidianSourceAdapter gracefully returns empty snapshot on missing or unsaved files instead of throwing error", async () => {
    // 模拟一个 findMarkdownFile 永远返回 null 的 source adapter
    const mockApp = {
      vault: {
        getMarkdownFiles: () => [],
        getAbstractFileByPath: () => null
      },
      metadataCache: {
        getFileCache: () => null
      }
    } as any;
    const { ObsidianSourceAdapter } = await import("../src/source/ObsidianSourceAdapter");
    const adapter = new ObsidianSourceAdapter(mockApp);
    const snapshot = await adapter.readFile("01 日记/Untitled.md");

    assert.equal(snapshot.path, "01 日记/Untitled.md");
    assert.equal(snapshot.basename, "Untitled");
    assert.equal(snapshot.content, "");
    assert.deepEqual(snapshot.frontmatter, {});
    assert.deepEqual(snapshot.markdownMetadata?.listItems, []);
    assert.equal(adapter.statFile("01 日记/Untitled.md"), null);
  });
});

function fakeAtom(overrides: Partial<AtomRecord> = {}): AtomRecord {
  return {
    atomId: "atom:test",
    atomType: "event",
    sourcePath: "Daily.md",
    text: "test",
    cleanText: "test",
    displayText: "test",
    displayParts: [{ type: "text", text: "test" }],
    value: {},
    rawText: "test",
    sourceHash: "hash",
    parserVersion: "test",
    ...overrides
  };
}

function fakeObject(overrides: Partial<ObjectRecord> = {}): ObjectRecord {
  return {
    objectId: "object:test",
    objectType: "wallet",
    supertag: "wallet",
    sourcePath: "Wallet.md",
    name: "Wallet",
    aliases: [],
    props: {},
    sourceHash: "hash",
    ...overrides
  };
}
