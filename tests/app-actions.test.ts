import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findAppActionTemplate, getDefaultAppActionTemplates } from "../src/apps/app-actions";

describe("app action templates", () => {
  it("registers the first six user-facing actions", () => {
    const actions = getDefaultAppActionTemplates();
    assert.deepEqual(actions.map((action) => action.id), [
      "wallet.create",
      "wallet.bill",
      "living-cost.record",
      "activity.event",
      "living-cost.view",
      "activity.diary-profile"
    ]);
    assert.ok(actions.every((action) => action.mode === "simple"));
  });

  it("renders living-cost LIFE retirement syntax without requiring raw protocol input", () => {
    const action = findAppActionTemplate("living-cost.record");
    assert.ok(action);
    const markdown = action.render({
      preset: "retired",
      date: "2026-05-18",
      description: "Gemini ultra 月订阅",
      amount: -139,
      wallet: "支付宝0991",
      days: 30,
      actualDays: 14,
      tags: "订阅,贷款"
    }, { currentDate: "2026-05-18" });
    assert.equal(markdown, "BILL: 2026-05-18 -139 [[支付宝0991]] Gemini ultra 月订阅 LIFE:30@14 #订阅 #贷款 #生活成本");
  });

  it("renders wallet creation with recognized frontmatter and optional profile view", () => {
    const action = findAppActionTemplate("wallet.create");
    assert.ok(action);
    const markdown = action.render({
      name: "支付宝0991",
      walletType: "credit",
      initialBalance: 1000,
      creditLimit: 12000,
      billingDay: 14,
      repaymentDay: 15,
      includeProfile: true
    }, { currentDate: "2026-05-18" });
    assert.match(markdown, /tags: \[钱包\]/);
    assert.match(markdown, /type: credit/);
    assert.match(markdown, /信用: 12000/);
    assert.match(markdown, /还款日: \[15, 14, 15\]/);
    assert.match(markdown, /初始余额: 1000/);
    assert.match(markdown, /type: wallet-profile/);
  });
});
