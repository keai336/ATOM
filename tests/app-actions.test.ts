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
    assert.equal(markdown, "- [[支付宝0991]] Gemini ultra 月订阅 #订阅 #贷款 #生活成本\n  - -139\n  - BILL:2026-05-18; LIFE:30@14");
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

  it("renders event insertion with single or combined focus and mood values", () => {
    const action = findAppActionTemplate("activity.event");
    assert.ok(action);

    // 1. 同时有专注时间和心情
    const both = action.render({
      date: "2026-05-18",
      description: "完成测试",
      related: "项目A",
      tags: "日常",
      focusMinutes: 30,
      mood: 5
    }, { currentDate: "2026-05-18" });
    assert.equal(both, "- 2026-05-18 完成测试 [[项目A]] #日常\n  - 30, 5");

    // 2. 只有专注时间
    const onlyFocus = action.render({
      date: "2026-05-18",
      description: "完成测试",
      related: "",
      tags: "",
      focusMinutes: 45,
      mood: 0
    }, { currentDate: "2026-05-18" });
    assert.equal(onlyFocus, "- 2026-05-18 完成测试\n  - 45");

    // 3. 只有心情（使用 0 进行对齐补位）
    const onlyMood = action.render({
      date: "2026-05-18",
      description: "完成测试",
      related: "",
      tags: "",
      focusMinutes: 0,
      mood: 4
    }, { currentDate: "2026-05-18" });
    assert.equal(onlyMood, "- 2026-05-18 完成测试\n  - 0, 4");
  });
});
