import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultContractRegistry } from "../src/contracts/builtin-contracts";
import { LifeOSConsumers } from "../src/consumer/consumers";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";

describe("consumer profile debug trace", () => {
  it("explains direct object links for project and wallet profile datasets", async () => {
    const { billAtomId, store } = await indexWalletProjectFixture();
    const consumers = new LifeOSConsumers(store);

    const projectProfile = await consumers.project.profile({ name: "华鼎装饰" });
    const projectTrace = projectProfile.debugTrace;
    assert.ok(projectTrace);
    assert.equal(projectTrace.kind, "project.profile.debugTrace");
    assert.equal(projectTrace.object?.objectType, "project");
    assert.equal(projectTrace.object?.name, "华鼎装饰");
    assert.ok(projectTrace.steps.some((step) => step.stage === "link-scope" && step.count === 1 && /object:1/.test(step.detail ?? "")));
    assert.ok(projectTrace.steps.some((step) => step.stage === "protocol" && /wallet/.test(step.detail ?? "") && /source/.test(step.detail ?? "")));
    assert.ok(projectTrace.records.some((record) => record.atomId === billAtomId && record.reasons.some((reason) => reason.stage === "link-scope" && /object:华鼎装饰/.test(reason.detail ?? ""))));
    assert.ok(projectTrace.records.some((record) => record.atomId === billAtomId && record.reasons.some((reason) => reason.stage === "protocol" && /#记账 -> wallet\/#记账/.test(reason.detail ?? "") && /SOURCE=\[\[票据\]\] -> source\/SOURCE/.test(reason.detail ?? ""))));

    const walletProfile = await consumers.wallet.profile({ name: "中国银行" });
    const walletTrace = walletProfile.debugTrace;
    assert.ok(walletTrace);
    assert.equal(walletTrace.kind, "wallet.profile.debugTrace");
    assert.equal(walletTrace.object?.objectType, "wallet");
    assert.equal(walletTrace.object?.name, "中国银行");
    assert.ok(walletTrace.steps.some((step) => step.stage === "link-scope" && step.count === 1 && /wallet:1/.test(step.detail ?? "")));
    assert.ok(walletTrace.steps.some((step) => step.stage === "protocol" && /wallet/.test(step.detail ?? "") && /source/.test(step.detail ?? "")));
    assert.ok(walletTrace.records.some((record) => record.atomId === billAtomId && record.reasons.some((reason) => reason.stage === "link-scope" && /wallet:中国银行/.test(reason.detail ?? ""))));
    assert.ok(walletTrace.records.some((record) => record.atomId === billAtomId && record.reasons.some((reason) => reason.stage === "protocol" && /BILL=2026-05-20 -> wallet\/BILL/.test(reason.detail ?? ""))));
  });
});

async function indexWalletProjectFixture(): Promise<{ billAtomId: string; store: MemoryIndexStore }> {
  const store = new MemoryIndexStore();
  await store.open();
  const parser = new MarkdownParserRuntime();
  const snapshots = [
    snapshotFromMarkdown("03 钱包/中国银行.md", `---
tags: [钱包]
---

# 中国银行
`),
    snapshotFromMarkdown("04 项目/华鼎装饰.md", `---
tags: [项目]
---

# 华鼎装饰
`),
    snapshotFromMarkdown("01 日记/2026-05-20 华鼎支出.md", `- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修 BILL:2026-05-20 SOURCE:[[票据]]
  - -500
`)
  ];
  let billAtomId = "";
  for (const snapshot of snapshots) {
    const parsed = await parser.parse(snapshot);
    const extensions = createDefaultContractRegistry().apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
    const bill = parsed.atoms.find((atom) => atom.atomType === "bill");
    if (bill) billAtomId = bill.atomId;
  }
  assert.ok(billAtomId);
  return { billAtomId, store };
}
