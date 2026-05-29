import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PRISM_PRESET_SCHEMA_V1, USER_PRISM_PRESET_SCHEMA_V1, type PrismPresetV1, type UserPrismPresetV1 } from "../src/prism/prism-presets";
import { parsePrismParams } from "../src/prism/prism-serializer";
import {
  createInitialPrismBuilderState,
  createUserPrismPreset,
  PRISM_BUILDER_DEFAULT_PARAMS,
  prismBuilderSourceLabelAfterUserPresetDelete,
  prismBuilderStateFromAppPreset,
  prismBuilderStateFromUserPreset,
  prismBuilderUserPresetDefaultTitle
} from "../src/plugin/prism-builder-state";

describe("Prism builder state helpers", () => {
  it("creates blank and current-view initial states without sharing mutable defaults", () => {
    const blank = createInitialPrismBuilderState();
    assert.deepEqual(blank, {
      params: PRISM_BUILDER_DEFAULT_PARAMS,
      activeAppPresetId: "",
      activeUserPresetId: "",
      sourceLabel: "空白配置",
      dirty: false
    });

    blank.params.title = "changed";
    assert.equal(PRISM_BUILDER_DEFAULT_PARAMS.title, "标签分布");

    const currentView = createInitialPrismBuilderState({ title: "当前视图", visual: "list" });
    assert.equal(currentView.params.schema, "prism@1");
    assert.equal(currentView.params.source, "atoms");
    assert.equal(currentView.params.title, "当前视图");
    assert.equal(currentView.params.visual, "list");
    assert.equal(currentView.sourceLabel, "当前视图");
  });

  it("loads app and user presets into dirty=false builder state", () => {
    const appPreset: PrismPresetV1 = {
      schema: PRISM_PRESET_SCHEMA_V1,
      id: "finance.expense",
      appId: "finance",
      label: "支出排行",
      description: "Expense ranking",
      spec: parsePrismParams({ schema: "prism@1", source: "atoms", groupBy: "link", measure: "sum", valueField: "value.amount", visual: "rank", title: "支出排行" })
    };
    const appState = prismBuilderStateFromAppPreset(appPreset);
    assert.equal(appState.activeAppPresetId, "finance.expense");
    assert.equal(appState.activeUserPresetId, "");
    assert.equal(appState.sourceLabel, "应用预设：支出排行");
    assert.equal(appState.dirty, false);
    assert.equal(appState.params.scope, "all");
    assert.equal(appState.params.title, "支出排行");

    const userPreset: UserPrismPresetV1 = {
      schema: USER_PRISM_PRESET_SCHEMA_V1,
      id: "user.expense",
      label: "我的支出排行",
      origin: { kind: "app-preset", presetId: "finance.expense", appId: "finance" },
      spec: appPreset.spec,
      createdAt: 1,
      updatedAt: 2
    };
    const userState = prismBuilderStateFromUserPreset(userPreset);
    assert.equal(userState.activeAppPresetId, "finance.expense");
    assert.equal(userState.activeUserPresetId, "user.expense");
    assert.equal(userState.sourceLabel, "我的预设：我的支出排行");
    assert.equal(userState.dirty, false);
  });

  it("centralizes user preset creation, titles, and delete fallback labels", () => {
    const spec = parsePrismParams({ schema: "prism@1", source: "atoms", groupBy: "tag", measure: "count", visual: "rank", title: "标签分布" });
    const appPreset = createUserPrismPreset({
      label: "账单 明细",
      spec,
      now: 12345,
      activeAppPresetId: "finance.bill",
      activeAppPresetAppId: "finance"
    });
    assert.equal(appPreset.id, "user.账单-明细.9ix");
    assert.deepEqual(appPreset.origin, { kind: "app-preset", presetId: "finance.bill", appId: "finance" });
    assert.equal(appPreset.createdAt, 12345);
    assert.equal(appPreset.updatedAt, 12345);

    const fromView = createUserPrismPreset({ label: "View", spec, now: 10, fromViewBlock: true });
    assert.deepEqual(fromView.origin, { kind: "view-block" });
    const fromBlank = createUserPrismPreset({ label: "Blank", spec, now: 10 });
    assert.deepEqual(fromBlank.origin, { kind: "blank" });

    assert.equal(prismBuilderUserPresetDefaultTitle({ title: "自定义标题" }, "应用预设：旧标题"), "自定义标题");
    assert.equal(prismBuilderUserPresetDefaultTitle({}, "我的预设：旧标题"), "旧标题");
    assert.equal(prismBuilderSourceLabelAfterUserPresetDelete({ label: "支出排行" }), "应用预设：支出排行");
    assert.equal(prismBuilderSourceLabelAfterUserPresetDelete(), "空白配置");
  });
});
