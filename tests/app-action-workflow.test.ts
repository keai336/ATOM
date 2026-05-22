import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findAppActionTemplate } from "../src/apps/app-actions";
import {
  actionMatchesInsertCategory,
  appActionEndpointLabel,
  summarizeAppActionWorkflow
} from "../src/apps/app-action-workflow";

describe("app action workflow helpers", () => {
  it("summarizes action category, target, template, and endpoints for UI surfaces", () => {
    const action = findAppActionTemplate("wallet.bill");
    assert.ok(action);

    const summary = summarizeAppActionWorkflow(action);

    assert.equal(summary.categoryLabel, "写入事实");
    assert.equal(summary.targetLabel, "当前光标");
    assert.equal(summary.templateLabel, "wallet:wallet.bill.minimal");
    assert.ok(summary.inputLabels.includes("账单原子"));
    assert.ok(summary.outputLabels.includes("钱包汇总"));
  });

  it("can include ids for developer-facing endpoint labels", () => {
    const action = findAppActionTemplate("living-cost.view");
    assert.ok(action?.outputs?.[0]);

    assert.equal(appActionEndpointLabel(action.outputs[0], true), "生活成本视图模板 (template:living-cost:living-cost.view)");
  });

  it("maps insert wizard buckets to action categories", () => {
    const record = findAppActionTemplate("living-cost.record");
    const view = findAppActionTemplate("living-cost.view");
    assert.ok(record);
    assert.ok(view);

    assert.equal(actionMatchesInsertCategory(record, "fact"), true);
    assert.equal(actionMatchesInsertCategory(record, "view"), false);
    assert.equal(actionMatchesInsertCategory(view, "view"), true);
  });
});
