import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeTemplateInsertFlow, isDirectCreateActionId } from "../src/apps/app-action-workflow";

describe("template insert flow", () => {
  it("describes the default app insertion path as a single-column sequence", () => {
    const plan = describeTemplateInsertFlow({
      isCreate: false,
      mode: "app",
      actionMode: "simple",
      selectedActionId: "wallet.bill",
      selectedInsertCategory: ""
    });

    assert.equal(plan.title, "配置快捷指令");
    assert.equal(plan.backLabel, "返回");
    assert.equal(plan.showDeveloperMeta, false);
    assert.deepEqual(plan.sections.map((section) => section.id), ["selection", "summary", "fields", "preview", "cta"]);
  });

  it("keeps developer metadata behind the advanced flow only", () => {
    const plan = describeTemplateInsertFlow({
      isCreate: true,
      mode: "app",
      actionMode: "developer",
      selectedActionId: "wallet.create",
      selectedInsertCategory: ""
    });

    assert.equal(plan.title, "配置创建快捷指令");
    assert.equal(plan.backLabel, "返回选择");
    assert.equal(plan.showDeveloperMeta, true);
    assert.deepEqual(plan.sections.map((section) => section.label), ["选择与切换", "快捷指令摘要", "参数填写", "预览确认", "执行"]);
  });

  it("labels contract insert flows by category", () => {
    const plan = describeTemplateInsertFlow({
      isCreate: false,
      mode: "contract",
      actionMode: "simple",
      selectedActionId: "",
      selectedInsertCategory: "view"
    });

    assert.equal(plan.title, "配置共享视图快捷指令");
    assert.equal(plan.backLabel, "返回向导");
    assert.equal(plan.showDeveloperMeta, false);
  });

  it("recognizes direct create actions as the explicit create route", () => {
    for (const id of ["wallet.create", "person.create", "project.create", "task.create"]) {
      assert.equal(isDirectCreateActionId(id), true, `${id} should be treated as a direct create action`);
    }
    for (const id of ["wallet.bill", "living-cost.view", "activity.event"]) {
      assert.equal(isDirectCreateActionId(id), false, `${id} should not be treated as a direct create action`);
    }
  });
});
