import type { PrismPresetV1, UserPrismPresetV1 } from "../prism/prism-presets";
import type { PrismBuilderHostAdapter } from "./prism-builder-host-adapter";
import {
  prismBuilderDeleteUserPreset,
  prismBuilderMarkdownFromParams,
  prismBuilderPrependUserPreset,
  prismBuilderReplaceUserPreset,
  prismBuilderUpdatedUserPreset,
  prismBuilderUserPresetFromParams
} from "./prism-builder-persistence";
import {
  prismBuilderSourceLabelForUserPreset,
  prismBuilderUserPresetDefaultTitle
} from "./prism-builder-state";

export interface PrismBuilderHostWorkflowState {
  activeUserPresetId: string;
  sourceLabel: string;
  dirty: boolean;
}

export interface PrismBuilderUserPresetWorkflowInput {
  host: PrismBuilderHostAdapter;
  params: Record<string, string>;
  sourceLabel: string;
  activeAppPresetId: string;
  activeUserPresetId: string;
  userPrismPresets: UserPrismPresetV1[];
  activeAppPreset?: Pick<PrismPresetV1, "appId" | "label"> | null;
  fromViewBlock: boolean;
  setUserPrismPresets(userPrismPresets: UserPrismPresetV1[]): void;
  applyState(state: PrismBuilderHostWorkflowState): void;
  rerender(): void;
  now?: () => number;
}

export interface PrismBuilderCommitWorkflowInput {
  host: PrismBuilderHostAdapter;
  params: Record<string, string>;
  close(): void;
}

export async function runPrismBuilderUpdateOrSaveUserPresetWorkflow(
  input: PrismBuilderUserPresetWorkflowInput
): Promise<void> {
  const preset = input.userPrismPresets.find((item) => item.id === input.activeUserPresetId);
  if (!preset) {
    await runPrismBuilderSaveAsUserPresetWorkflow(input);
    return;
  }
  try {
    const updated = prismBuilderUpdatedUserPreset(preset, input.params, (input.now ?? Date.now)());
    input.setUserPrismPresets(prismBuilderReplaceUserPreset(input.userPrismPresets, updated));
    await input.host.saveSettings();
    input.applyState({
      activeUserPresetId: updated.id,
      sourceLabel: prismBuilderSourceLabelForUserPreset(updated),
      dirty: false
    });
    input.host.notice(`已更新 Prism 预设：${updated.label}`);
    input.rerender();
  } catch (error) {
    input.host.notice(error instanceof Error ? error.message : String(error));
  }
}

export async function runPrismBuilderSaveAsUserPresetWorkflow(
  input: PrismBuilderUserPresetWorkflowInput
): Promise<void> {
  try {
    const title = prismBuilderUserPresetDefaultTitle(input.params, input.sourceLabel);
    const label = input.host.prompt("保存为我的 Prism 预设", title)?.trim();
    if (!label) return;
    const preset = prismBuilderUserPresetFromParams({
      label,
      params: input.params,
      now: (input.now ?? Date.now)(),
      activeAppPresetId: input.activeAppPresetId,
      activeAppPresetAppId: input.activeAppPreset?.appId,
      fromViewBlock: input.fromViewBlock
    });
    input.setUserPrismPresets(prismBuilderPrependUserPreset(input.userPrismPresets, preset));
    await input.host.saveSettings();
    input.applyState({
      activeUserPresetId: preset.id,
      sourceLabel: prismBuilderSourceLabelForUserPreset(preset),
      dirty: false
    });
    input.host.notice(`已保存 Prism 预设：${preset.label}`);
    input.rerender();
  } catch (error) {
    input.host.notice(error instanceof Error ? error.message : String(error));
  }
}

export async function runPrismBuilderDeleteUserPresetWorkflow(
  input: PrismBuilderUserPresetWorkflowInput
): Promise<void> {
  const preset = input.userPrismPresets.find((item) => item.id === input.activeUserPresetId);
  if (!preset) return;
  if (!input.host.confirm(`删除 Prism 预设「${preset.label}」？`)) return;
  const next = prismBuilderDeleteUserPreset(
    input.userPrismPresets,
    preset.id,
    input.activeAppPreset
  );
  input.setUserPrismPresets(next.userPrismPresets);
  await input.host.saveSettings();
  input.applyState({
    activeUserPresetId: next.activeUserPresetId,
    sourceLabel: next.sourceLabel,
    dirty: next.dirty
  });
  input.host.notice(`已删除 Prism 预设：${preset.label}`);
  input.rerender();
}

export async function runPrismBuilderCommitWorkflow(
  input: PrismBuilderCommitWorkflowInput
): Promise<void> {
  try {
    const markdown = prismBuilderMarkdownFromParams(input.params);
    const target = await input.host.commitMarkdown(markdown);
    input.host.notice(target === "existing-block" ? "已更新棱镜视图" : "已插入棱镜视图");
    input.close();
  } catch (error) {
    input.host.notice(error instanceof Error ? error.message : String(error));
  }
}
