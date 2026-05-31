import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { UserPrismPresetV1 } from "../src/prism/prism-presets";
import type { PrismBuilderCommitTarget, PrismBuilderHostAdapter } from "../src/plugin/prism-builder-host-adapter";
import {
  runPrismBuilderCommitWorkflow,
  runPrismBuilderDeleteUserPresetWorkflow,
  runPrismBuilderSaveAsUserPresetWorkflow,
  runPrismBuilderUpdateOrSaveUserPresetWorkflow,
  type PrismBuilderHostWorkflowState,
  type PrismBuilderUserPresetWorkflowInput
} from "../src/plugin/prism-builder-host-workflow";
import { prismBuilderUserPresetFromParams } from "../src/plugin/prism-builder-persistence";

describe("Prism Builder host workflow", () => {
  it("updates an active user preset before saving settings and rerendering", async () => {
    const preset = userPreset("Existing", 100);
    const harness = createHarness({ userPrismPresets: [preset], activeUserPresetId: preset.id });

    await runPrismBuilderUpdateOrSaveUserPresetWorkflow(harness.input);

    assert.equal(harness.userPrismPresets()[0]?.updatedAt, 200);
    assert.deepEqual(harness.events, [
      `set:${preset.id}`,
      "save",
      `state:${preset.id}:我的预设：Existing:false`,
      "notice:已更新 Prism 预设：Existing",
      "rerender"
    ]);
  });

  it("falls back to save-as, preserves origin metadata, and honors prompt abort", async () => {
    const harness = createHarness({
      promptValue: " Wallet view ",
      activeAppPresetId: "wallet.summary",
      activeAppPreset: { appId: "finance.wallet", label: "钱包概览" },
      fromViewBlock: true
    });

    await runPrismBuilderUpdateOrSaveUserPresetWorkflow(harness.input);

    const preset = harness.userPrismPresets()[0];
    assert.equal(preset?.label, "Wallet view");
    assert.deepEqual(preset?.origin, { kind: "app-preset", presetId: "wallet.summary", appId: "finance.wallet" });
    assert.deepEqual(harness.events, [
      "prompt:保存为我的 Prism 预设:Builder title",
      `set:${preset?.id}`,
      "save",
      `state:${preset?.id}:我的预设：Wallet view:false`,
      "notice:已保存 Prism 预设：Wallet view",
      "rerender"
    ]);

    const aborted = createHarness({ promptValue: "  " });
    await runPrismBuilderSaveAsUserPresetWorkflow(aborted.input);
    assert.deepEqual(aborted.events, ["prompt:保存为我的 Prism 预设:Builder title"]);
  });

  it("keeps view-block origin when save-as has no app preset", async () => {
    const harness = createHarness({ promptValue: "Current view", fromViewBlock: true });

    await runPrismBuilderSaveAsUserPresetWorkflow(harness.input);

    assert.deepEqual(harness.userPrismPresets()[0]?.origin, { kind: "view-block" });
  });

  it("keeps delete confirmation, settings save, fallback state, and rerender ordered", async () => {
    const preset = userPreset("Existing", 100);
    const harness = createHarness({
      userPrismPresets: [preset],
      activeUserPresetId: preset.id,
      activeAppPresetId: "wallet.summary",
      activeAppPreset: { appId: "finance.wallet", label: "钱包概览" }
    });

    await runPrismBuilderDeleteUserPresetWorkflow(harness.input);

    assert.deepEqual(harness.userPrismPresets(), []);
    assert.deepEqual(harness.events, [
      "confirm:删除 Prism 预设「Existing」？",
      "set:",
      "save",
      "state::应用预设：钱包概览:true",
      "notice:已删除 Prism 预设：Existing",
      "rerender"
    ]);

    const cancelled = createHarness({
      userPrismPresets: [preset],
      activeUserPresetId: preset.id,
      confirmValue: false
    });
    await runPrismBuilderDeleteUserPresetWorkflow(cancelled.input);
    assert.deepEqual(cancelled.events, ["confirm:删除 Prism 预设「Existing」？"]);
  });

  it("commits Markdown before success Notice and close while keeping errors visible", async () => {
    const harness = createHarness({ commitTarget: "existing-block" });

    await runPrismBuilderCommitWorkflow({
      host: harness.input.host,
      params: harness.input.params,
      close: () => harness.events.push("close")
    });

    assert.match(harness.events[0] ?? "", /^commit:```atom-view/m);
    assert.deepEqual(harness.events.slice(1), ["notice:已更新棱镜视图", "close"]);

    const failed = createHarness({ commitError: new Error("commit failed") });
    await runPrismBuilderCommitWorkflow({
      host: failed.input.host,
      params: failed.input.params,
      close: () => failed.events.push("close")
    });
    assert.equal(failed.events.at(-1), "notice:commit failed");
    assert.ok(!failed.events.includes("close"));
  });

  it("keeps Modal as the binding owner while the workflow owns host sequencing", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const workflow = readFileSync("src/plugin/prism-builder-host-workflow.ts", "utf8");

    assert.match(modal, /runPrismBuilderUpdateOrSaveUserPresetWorkflow\(this\.userPresetWorkflowInput\(\)\)/);
    assert.match(modal, /runPrismBuilderSaveAsUserPresetWorkflow\(this\.userPresetWorkflowInput\(\)\)/);
    assert.match(modal, /runPrismBuilderDeleteUserPresetWorkflow\(this\.userPresetWorkflowInput\(\)\)/);
    assert.match(modal, /runPrismBuilderCommitWorkflow/);
    assert.match(modal, /setUserPrismPresets: \(userPrismPresets\) =>/);
    assert.match(modal, /rerender: \(\) => this\.renderPreservingScroll\(\)/);

    assert.match(workflow, /await input\.host\.saveSettings\(\)/);
    assert.match(workflow, /input\.host\.notice/);
    assert.match(workflow, /await input\.host\.commitMarkdown\(markdown\)/);
    assert.doesNotMatch(modal, /prismBuilderReplaceUserPreset|prismBuilderPrependUserPreset|prismBuilderDeleteUserPreset|prismBuilderMarkdownFromParams/);
  });
});

function createHarness(options: {
  userPrismPresets?: UserPrismPresetV1[];
  activeUserPresetId?: string;
  activeAppPresetId?: string;
  activeAppPreset?: { appId: string; label: string };
  fromViewBlock?: boolean;
  promptValue?: string | null;
  confirmValue?: boolean;
  commitTarget?: PrismBuilderCommitTarget;
  commitError?: Error;
} = {}): {
  input: PrismBuilderUserPresetWorkflowInput;
  events: string[];
  userPrismPresets(): UserPrismPresetV1[];
  state(): PrismBuilderHostWorkflowState | undefined;
} {
  const events: string[] = [];
  let presets = options.userPrismPresets ?? [];
  let state: PrismBuilderHostWorkflowState | undefined;
  const host: PrismBuilderHostAdapter = {
    notice(message) {
      events.push(`notice:${message}`);
    },
    prompt(message, defaultValue) {
      events.push(`prompt:${message}:${defaultValue}`);
      return options.promptValue ?? null;
    },
    confirm(message) {
      events.push(`confirm:${message}`);
      return options.confirmValue ?? true;
    },
    async saveSettings() {
      events.push("save");
    },
    async commitMarkdown(markdown) {
      events.push(`commit:${markdown}`);
      if (options.commitError) throw options.commitError;
      return options.commitTarget ?? "active-editor";
    }
  };
  return {
    events,
    input: {
      host,
      params: params(),
      sourceLabel: "应用预设：Builder title",
      activeAppPresetId: options.activeAppPresetId ?? "",
      activeUserPresetId: options.activeUserPresetId ?? "",
      userPrismPresets: presets,
      activeAppPreset: options.activeAppPreset,
      fromViewBlock: options.fromViewBlock ?? false,
      setUserPrismPresets(userPrismPresets) {
        presets = userPrismPresets;
        events.push(`set:${userPrismPresets.map((preset) => preset.id).join(",")}`);
      },
      applyState(next) {
        state = next;
        events.push(`state:${next.activeUserPresetId}:${next.sourceLabel}:${next.dirty}`);
      },
      rerender() {
        events.push("rerender");
      },
      now: () => 200
    },
    userPrismPresets: () => presets,
    state: () => state
  };
}

function userPreset(label: string, now: number): UserPrismPresetV1 {
  return prismBuilderUserPresetFromParams({ label, params: params(), now });
}

function params(): Record<string, string> {
  return {
    schema: "prism@1",
    source: "atoms",
    groupBy: "tag",
    measure: "count",
    visual: "rank",
    title: "Builder title"
  };
}
