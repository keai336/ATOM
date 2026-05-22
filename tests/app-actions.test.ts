import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findAppActionTemplate, getDefaultAppActionTemplates } from "../src/apps/app-actions";

describe("app action templates", () => {
  it("registers grouped user-facing actions for create, record, and view workflows", () => {
    const actions = getDefaultAppActionTemplates();
    const ids = actions.map((action) => action.id);
    for (const id of [
      "wallet.create",
      "wallet.bill",
      "living-cost.record",
      "activity.event",
      "person.create",
      "project.create",
      "task.create",
      "living-cost.view",
      "wallet.view",
      "finance.view",
      "activity.diary-profile",
      "activity.event-stream",
      "activity.calendar-heatmap",
      "activity.emotion-chart",
      "person.profile",
      "person.collection",
      "project.profile",
      "project.collection",
      "task.profile",
      "task.collection"
    ]) {
      assert.ok(ids.includes(id), `${id} should be registered`);
    }
    assert.ok(actions.every((action) => action.mode === "simple"));
    assert.ok(actions.every((action) => action.appId && action.category && action.target && action.label && action.description));
    assert.ok(actions.every((action) => action.inputs?.length && action.outputs?.length), "every action should expose structured inputs and outputs");
    assert.ok(actions.some((action) => action.impactPath?.length));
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

  it("renders object creation actions for person, project, and task", () => {
    const person = findAppActionTemplate("person.create");
    const project = findAppActionTemplate("project.create");
    const task = findAppActionTemplate("task.create");
    assert.ok(person);
    assert.ok(project);
    assert.ok(task);

    assert.match(person.render({ name: "小明", birthday: "2026-05-18", relation: "朋友" }, { currentDate: "2026-05-18" }), /tags: \[人物\]/);
    assert.match(project.render({ name: "M13", status: "active", budget: 1000, progress: 20 }, { currentDate: "2026-05-18" }), /tags: \[项目\]/);
    assert.match(task.render({ name: "整理图谱", status: "active" }, { currentDate: "2026-05-18" }), /tags: \[任务\]/);
  });

  it("renders common view insertion actions", () => {
    assert.equal(findAppActionTemplate("wallet.view")?.render({}, { currentDate: "2026-05-18" }), "```atom-view\ntype: wallet-collection\n```\n");
    assert.equal(findAppActionTemplate("finance.view")?.render({}, { currentDate: "2026-05-18" }), "```atom-view\ntype: finance-analysis\n```\n");
    assert.match(findAppActionTemplate("activity.calendar-heatmap")?.render({ kind: "全部", measure: "count", tags: "工作" }, { currentDate: "2026-05-18" }) ?? "", /type: calendar-heatmap/);
    assert.match(findAppActionTemplate("activity.emotion-chart")?.render({ days: 14 }, { currentDate: "2026-05-18" }) ?? "", /days: 14/);
  });

  it("exposes structured action metadata for graphs and templates", () => {
    const wallet = findAppActionTemplate("wallet.bill");
    const livingCost = findAppActionTemplate("living-cost.record");
    const finance = findAppActionTemplate("finance.view");
    assert.ok(wallet?.inputs?.some((endpoint) => endpoint.kind === "atom" && endpoint.id === "bill"));
    assert.ok(wallet?.outputs?.some((endpoint) => endpoint.kind === "view" && endpoint.id === "wallet.collection"));
    assert.ok(livingCost?.inputs?.some((endpoint) => endpoint.kind === "object" && endpoint.id === "wallet"));
    assert.ok(livingCost?.outputs?.some((endpoint) => endpoint.kind === "resource" && endpoint.id === "livingCostSummary"));
    assert.ok(finance?.inputs?.some((endpoint) => endpoint.kind === "resource" && endpoint.id === "financeDailySummary"));
    assert.ok(finance?.outputs?.some((endpoint) => endpoint.kind === "view" && endpoint.id === "finance.analysis"));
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
