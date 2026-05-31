import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Prism Builder host effect boundary", () => {
  const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
  const adapter = readFileSync("src/plugin/prism-builder-host-adapter.ts", "utf8");
  const workflow = readFileSync("src/plugin/prism-builder-host-workflow.ts", "utf8");
  const doc = readFileSync("docs/prism-builder-host-adapter-boundary.md", "utf8");

  const updatePreset = sectionBetween(workflow, "export async function runPrismBuilderUpdateOrSaveUserPresetWorkflow", "export async function runPrismBuilderSaveAsUserPresetWorkflow");
  const saveAsPreset = sectionBetween(workflow, "export async function runPrismBuilderSaveAsUserPresetWorkflow", "export async function runPrismBuilderDeleteUserPresetWorkflow");
  const deletePreset = sectionBetween(workflow, "export async function runPrismBuilderDeleteUserPresetWorkflow", "export async function runPrismBuilderCommitWorkflow");
  const commit = sectionBetween(workflow, "export async function runPrismBuilderCommitWorkflow", "\n}");
  const commitMarkdown = sectionBetween(adapter, "    async commitMarkdown(markdown)", "\n    }\n  };");

  it("keeps the future host adapter boundary documented before extraction", () => {
    for (const token of [
      "PrismBuilderHostAdapter",
      "M25.33",
      "M25.43",
      "prism-builder-host-workflow.ts",
      "Notice",
      "prompt",
      "confirm",
      "saveSettings",
      "Active editor insert",
      "Existing block replace",
      "plugin UI source only"
    ]) {
      assert.match(doc, new RegExp(escapeRegExp(token)));
    }
  });

  it("keeps user preset update effects ordered around settings save and Notice", () => {
    assert.match(updatePreset, /prismBuilderUpdatedUserPreset\(preset, input\.params, \(input\.now \?\? Date\.now\)\(\)\)/);
    assert.match(updatePreset, /input\.setUserPrismPresets\(prismBuilderReplaceUserPreset/);
    assert.match(updatePreset, /await input\.host\.saveSettings\(\)/);
    assert.match(updatePreset, /sourceLabel: prismBuilderSourceLabelForUserPreset\(updated\)/);
    assert.match(updatePreset, /dirty: false/);
    assert.match(updatePreset, /input\.host\.notice\(`已更新 Prism 预设：\$\{updated\.label\}`\)/);
    assert.match(updatePreset, /input\.rerender\(\)/);
    assert.match(updatePreset, /catch \(error\)[\s\S]*input\.host\.notice\(error instanceof Error \? error\.message : String\(error\)\)/);
  });

  it("keeps save-as prompt, origin metadata, settings save, and success Notice together", () => {
    assert.match(saveAsPreset, /const title = prismBuilderUserPresetDefaultTitle\(input\.params, input\.sourceLabel\)/);
    assert.match(saveAsPreset, /const label = input\.host\.prompt\("保存为我的 Prism 预设", title\)\?\.trim\(\)/);
    assert.match(saveAsPreset, /if \(!label\) return/);
    assert.match(saveAsPreset, /fromViewBlock: input\.fromViewBlock/);
    assert.match(saveAsPreset, /input\.setUserPrismPresets\(prismBuilderPrependUserPreset/);
    assert.match(saveAsPreset, /await input\.host\.saveSettings\(\)/);
    assert.match(saveAsPreset, /activeUserPresetId: preset\.id/);
    assert.match(saveAsPreset, /input\.host\.notice\(`已保存 Prism 预设：\$\{preset\.label\}`\)/);
    assert.match(saveAsPreset, /input\.rerender\(\)/);
  });

  it("keeps delete confirmation, preset fallback state, settings save, and Notice together", () => {
    assert.match(deletePreset, /if \(!input\.host\.confirm\(`删除 Prism 预设「\$\{preset\.label\}」？`\)\) return/);
    assert.match(deletePreset, /const next = prismBuilderDeleteUserPreset/);
    assert.match(deletePreset, /input\.setUserPrismPresets\(next\.userPrismPresets\)/);
    assert.match(deletePreset, /await input\.host\.saveSettings\(\)/);
    assert.match(deletePreset, /activeUserPresetId: next\.activeUserPresetId/);
    assert.match(deletePreset, /sourceLabel: next\.sourceLabel/);
    assert.match(deletePreset, /dirty: next\.dirty/);
    assert.match(deletePreset, /input\.host\.notice\(`已删除 Prism 预设：\$\{preset\.label\}`\)/);
    assert.match(deletePreset, /input\.rerender\(\)/);
  });

  it("keeps existing block replace and active editor insert as the commit boundary", () => {
    assert.match(commit, /const markdown = prismBuilderMarkdownFromParams\(input\.params\)/);
    assert.match(commit, /const target = await input\.host\.commitMarkdown\(markdown\)/);
    assert.match(commit, /input\.host\.notice\(target === "existing-block" \? "已更新棱镜视图" : "已插入棱镜视图"\)/);
    assert.match(commit, /input\.close\(\)/);
    assert.match(commit, /catch \(error\)[\s\S]*input\.host\.notice\(error instanceof Error \? error\.message : String\(error\)\)/);
  });

  it("keeps the Obsidian/browser effects inside the host adapter", () => {
    assert.match(adapter, /import \{ MarkdownView, Notice \} from "obsidian"/);
    assert.match(adapter, /new Notice\(message\)/);
    assert.match(adapter, /return window\.prompt\(message, defaultValue\)/);
    assert.match(adapter, /return window\.confirm\(message\)/);
    assert.match(adapter, /return plugin\.saveSettings\(\)/);
    assert.match(commitMarkdown, /if \(commitBlock\) \{[\s\S]*await commitBlock\(markdown\)/);
    assert.match(commitMarkdown, /return "existing-block"/);
    assert.match(commitMarkdown, /const view = plugin\.app\.workspace\.getActiveViewOfType\(MarkdownView\)/);
    assert.match(commitMarkdown, /if \(!view\) throw new Error\("需要打开可编辑的 Markdown 文件。"\)/);
    assert.match(commitMarkdown, /view\.editor\.replaceSelection\(markdown\)/);
    assert.match(commitMarkdown, /return "active-editor"/);
    assert.doesNotMatch(modal, /new Notice|window\.prompt|window\.confirm|getActiveViewOfType\(MarkdownView\)|replaceSelection\(markdown\)/);
    assert.doesNotMatch(modal, /this\.host\.(?:notice|prompt|confirm|saveSettings|commitMarkdown)/);
  });
});

function sectionBetween(source: string, startToken: string, endToken: string): string {
  const start = source.indexOf(startToken);
  assert.notEqual(start, -1, `missing start token: ${startToken}`);
  const end = source.indexOf(endToken, start + startToken.length);
  assert.notEqual(end, -1, `missing end token: ${endToken}`);
  return source.slice(start, end);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
