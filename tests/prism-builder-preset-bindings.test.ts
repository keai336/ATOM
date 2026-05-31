import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { PRISM_PRESET_SCHEMA_V1, USER_PRISM_PRESET_SCHEMA_V1, type PrismPresetV1, type UserPrismPresetV1 } from "../src/prism/prism-presets";
import { parsePrismParams } from "../src/prism/prism-serializer";
import {
  createPrismBuilderPresetBindings,
  type PrismBuilderPresetBindingState
} from "../src/plugin/prism-builder-preset-bindings";
import type { PrismBuilderStateFields } from "../src/plugin/prism-builder-state";

describe("Prism Builder preset bindings", () => {
  it("builds app and user select options with the existing labels and order", () => {
    const harness = createHarness();

    assert.deepEqual(harness.bindings.appOptions, [
      ["", "不使用应用预设"],
      ["finance.expense", "支出排行 · 财务"]
    ]);
    assert.deepEqual(harness.bindings.userOptions, [
      ["", "不使用我的预设"],
      ["user.expense", "我的支出排行"]
    ]);
  });

  it("loads app presets through state apply and normalization before optional rerender", () => {
    const rerendered = createHarness();
    rerendered.bindings.selectAppPreset("finance.expense");
    assert.deepEqual(rerendered.events, [
      "apply:finance.expense::应用预设：支出排行:false",
      "normalize",
      "rerender"
    ]);

    const initial = createHarness();
    initial.bindings.selectAppPreset("finance.expense", false);
    assert.deepEqual(initial.events, [
      "apply:finance.expense::应用预设：支出排行:false",
      "normalize"
    ]);
  });

  it("clears app preset binding while preserving an active user preset label", () => {
    const harness = createHarness({
      state: {
        activeAppPresetId: "finance.expense",
        activeUserPresetId: "user.expense",
        sourceLabel: "我的预设：我的支出排行",
        dirty: false
      }
    });

    harness.bindings.selectAppPreset("");

    assert.deepEqual(harness.events, [
      "binding::user.expense:我的预设：我的支出排行:true",
      "rerender"
    ]);
  });

  it("loads and clears user presets with app source-label fallback", () => {
    const loaded = createHarness();
    loaded.bindings.selectUserPreset("user.expense");
    assert.deepEqual(loaded.events, [
      "apply:finance.expense:user.expense:我的预设：我的支出排行:false",
      "normalize",
      "rerender"
    ]);

    const cleared = createHarness({
      state: {
        activeAppPresetId: "finance.expense",
        activeUserPresetId: "user.expense",
        sourceLabel: "我的预设：我的支出排行",
        dirty: false
      }
    });
    cleared.bindings.selectUserPreset("");
    assert.deepEqual(cleared.events, [
      "binding:finance.expense::应用预设：支出排行:true",
      "rerender"
    ]);
  });

  it("falls back to blank source labels and ignores missing preset ids", () => {
    const clearedApp = createHarness();
    clearedApp.bindings.selectAppPreset("");
    assert.deepEqual(clearedApp.events, ["binding:::空白配置:true", "rerender"]);

    const clearedUser = createHarness();
    clearedUser.bindings.selectUserPreset("");
    assert.deepEqual(clearedUser.events, ["binding:::空白配置:true", "rerender"]);

    const missing = createHarness();
    missing.bindings.selectAppPreset("missing");
    missing.bindings.selectUserPreset("missing");
    assert.deepEqual(missing.events, []);
  });

  it("keeps runtime registry, normalization, and rerender bindings in Modal", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const bindings = readFileSync("src/plugin/prism-builder-preset-bindings.ts", "utf8");

    assert.match(modal, /createPrismBuilderPresetBindings/);
    assert.match(modal, /appPresets: this\.plugin\.runtime\.appPackages\.presets\(\)/);
    assert.match(modal, /userPresets: this\.userPresets\(\)/);
    assert.match(modal, /findAppPreset: \(id\) => this\.plugin\.runtime\.appPackages\.findPreset\(id\)/);
    assert.match(modal, /normalize: \(\) => this\.normalize\(\)/);
    assert.match(modal, /rerender: \(\) => this\.renderPreservingScroll\(\)/);
    assert.doesNotMatch(modal, /private loadAppPreset|private loadUserPreset|private appPresetSourceLabel/);
    assert.match(bindings, /prismBuilderStateFromAppPreset/);
    assert.match(bindings, /prismBuilderStateFromUserPreset/);
    assert.match(bindings, /prismBuilderSourceLabelForAppPreset/);
  });
});

function createHarness(options: {
  state?: PrismBuilderPresetBindingState;
} = {}): {
  bindings: ReturnType<typeof createPrismBuilderPresetBindings>;
  events: string[];
} {
  const events: string[] = [];
  const app = appPreset();
  const user = userPreset(app);
  return {
    events,
    bindings: createPrismBuilderPresetBindings({
      state: options.state ?? {
        activeAppPresetId: "",
        activeUserPresetId: "",
        sourceLabel: "空白配置",
        dirty: false
      },
      appPresets: [app],
      userPresets: [user],
      appLabel: () => "财务",
      findAppPreset: (id) => id === app.id ? app : null,
      applyState: (state) => events.push(`apply:${stateSummary(state)}`),
      applyBindingState: (state) => events.push(`binding:${bindingStateSummary(state)}`),
      normalize: () => events.push("normalize"),
      rerender: () => events.push("rerender")
    })
  };
}

function appPreset(): PrismPresetV1 {
  return {
    schema: PRISM_PRESET_SCHEMA_V1,
    id: "finance.expense",
    appId: "finance",
    label: "支出排行",
    description: "Expense ranking",
    spec: parsePrismParams({
      schema: "prism@1",
      source: "atoms",
      groupBy: "link",
      measure: "sum",
      valueField: "value.amount",
      visual: "rank",
      title: "支出排行"
    })
  };
}

function userPreset(app: PrismPresetV1): UserPrismPresetV1 {
  return {
    schema: USER_PRISM_PRESET_SCHEMA_V1,
    id: "user.expense",
    label: "我的支出排行",
    origin: { kind: "app-preset", presetId: app.id, appId: app.appId },
    spec: app.spec,
    createdAt: 1,
    updatedAt: 2
  };
}

function stateSummary(state: PrismBuilderStateFields): string {
  return `${state.activeAppPresetId}:${state.activeUserPresetId}:${state.sourceLabel}:${state.dirty}`;
}

function bindingStateSummary(state: PrismBuilderPresetBindingState): string {
  return `${state.activeAppPresetId}:${state.activeUserPresetId}:${state.sourceLabel}:${state.dirty}`;
}
