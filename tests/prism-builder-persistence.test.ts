import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderDeleteUserPreset,
  prismBuilderMarkdownFromParams,
  prismBuilderPrependUserPreset,
  prismBuilderReplaceUserPreset,
  prismBuilderUpdatedUserPreset,
  prismBuilderUserPresetFromParams
} from "../src/plugin/prism-builder-persistence";
import { PRISM_PRESET_SCHEMA_V1, USER_PRISM_PRESET_SCHEMA_V1, type PrismPresetV1, type UserPrismPresetV1 } from "../src/prism/prism-presets";
import { parsePrismParams } from "../src/prism/prism-serializer";

describe("Prism builder persistence helpers", () => {
  it("serializes builder params to the same Prism block used by insert and edit", () => {
    const markdown = prismBuilderMarkdownFromParams({
      schema: "prism@1",
      source: "atoms",
      atomType: "bill",
      groupBy: "tag",
      measure: "sum",
      valueField: "amount",
      visual: "rank",
      title: "支出排行"
    });

    assert.match(markdown, /```atom-view/);
    assert.match(markdown, /type: prism/);
    assert.match(markdown, /atomType: bill/);
    assert.match(markdown, /valueField: amount/);
    assert.match(markdown, /title: 支出排行/);
  });

  it("creates and prepends user presets from params without losing origin metadata", () => {
    const preset = prismBuilderUserPresetFromParams({
      label: "支出观察",
      params: { schema: "prism@1", source: "atoms", groupBy: "tag", measure: "count", visual: "rank", title: "支出观察" },
      now: 12345,
      activeAppPresetId: "finance.expense",
      activeAppPresetAppId: "finance",
      fromViewBlock: true
    });
    const existing = userPreset("user.old", "旧预设", 1);

    assert.equal(preset.id, "user.支出观察.9ix");
    assert.deepEqual(preset.origin, { kind: "app-preset", presetId: "finance.expense", appId: "finance" });
    assert.equal(preset.createdAt, 12345);
    assert.equal(preset.updatedAt, 12345);
    assert.equal(preset.spec.visual.title, "支出观察");
    assert.deepEqual(prismBuilderPrependUserPreset([existing], preset).map((item) => item.id), [preset.id, existing.id]);
  });

  it("updates and replaces user presets immutably while preserving order", () => {
    const first = userPreset("user.first", "第一", 1);
    const target = userPreset("user.target", "目标", 2);
    const updated = prismBuilderUpdatedUserPreset(target, {
      schema: "prism@1",
      source: "atoms",
      groupBy: "day",
      measure: "count",
      visual: "heatmap",
      title: "更新后"
    }, 99);
    const replaced = prismBuilderReplaceUserPreset([first, target], updated);

    assert.notEqual(updated, target);
    assert.equal(updated.id, target.id);
    assert.equal(updated.createdAt, target.createdAt);
    assert.equal(updated.updatedAt, 99);
    assert.equal(updated.spec.visual.title, "更新后");
    assert.deepEqual(replaced.map((item) => item.id), ["user.first", "user.target"]);
    assert.equal(replaced[1], updated);
    assert.equal(replaced[0], first);
  });

  it("deletes active user preset state and restores the app preset source label", () => {
    const active = userPreset("user.target", "目标", 2);
    const appPreset: PrismPresetV1 = {
      schema: PRISM_PRESET_SCHEMA_V1,
      id: "finance.expense",
      appId: "finance",
      label: "支出排行",
      description: "Expense ranking",
      spec: parsePrismParams({ schema: "prism@1", source: "atoms", groupBy: "tag", measure: "count", visual: "rank" })
    };

    const result = prismBuilderDeleteUserPreset([
      userPreset("user.first", "第一", 1),
      active
    ], active.id, appPreset);

    assert.deepEqual(result.userPrismPresets.map((item) => item.id), ["user.first"]);
    assert.equal(result.activeUserPresetId, "");
    assert.equal(result.sourceLabel, "应用预设：支出排行");
    assert.equal(result.dirty, true);
  });
});

function userPreset(id: string, label: string, timestamp: number): UserPrismPresetV1 {
  return {
    schema: USER_PRISM_PRESET_SCHEMA_V1,
    id,
    label,
    origin: { kind: "blank" },
    spec: parsePrismParams({ schema: "prism@1", source: "atoms", groupBy: "tag", measure: "count", visual: "rank", title: label }),
    createdAt: timestamp,
    updatedAt: timestamp
  };
}
