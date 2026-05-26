import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("template workflow shell", () => {
  const shell = readFileSync("src/apps/template-workflow-shell.ts", "utf8");
  const modal = readFileSync("src/plugin/template-insert-modal.ts", "utf8");
  const renderer = readFileSync("src/apps/template-wizard-renderer.ts", "utf8");
  const fields = readFileSync("src/apps/template-form-fields.ts", "utf8");
  const preview = readFileSync("src/apps/template-preview.ts", "utf8");
  const styles = readFileSync("styles.css", "utf8");

  it("owns header state, step progress, and pane hosts in one renderer", () => {
    assert.match(shell, /atom-workflow-stepbar/);
    assert.match(shell, /atom-workflow-mobile-tabs/);
    assert.match(shell, /atom-workflow-shell-selection/);
    assert.match(shell, /atom-workflow-shell-work/);
    assert.match(shell, /renderPaneButton\(tabs, "work", "配置与预览"/);
  });

  it("routes modal and wizard content through shared hosts without nested flows", () => {
    assert.match(modal, /public workflowPane: TemplateWorkflowPane/);
    assert.match(modal, /renderTemplateWorkflowShell\(contentEl/);
    assert.doesNotMatch(modal, /const flow = contentEl\.createDiv/);
    assert.match(renderer, /renderTemplateWorkflowShell\(contentEl/);
    assert.match(renderer, /renderTemplateWorkflowSection\(\s*shell\.selection/);
    assert.match(renderer, /renderTemplateWorkflowSection\(shell\.work/);
  });

  it("keeps pane scrolling and execution controls bounded", () => {
    assert.match(styles, /\.atom-workflow-shell-body[\s\S]*grid-template-columns: minmax\(260px, 340px\) minmax\(0, 1fr\)/);
    assert.match(styles, /\.atom-workflow-shell-selection,[\s\S]*overflow-y: auto/);
    assert.match(styles, /\.atom-workflow-shell-cta[\s\S]*position: sticky/);
    assert.match(preview, /settingEl\.addClass\("atom-workflow-shell-cta"\)/);
  });

  it("preserves workflow pane scroll across structural rerenders", () => {
    assert.match(modal, /public renderPreservingScroll\(\): void/);
    assert.ok(modal.includes('querySelector<HTMLElement>(".atom-workflow-shell-selection")?.scrollTop'));
    assert.ok(modal.includes('querySelector<HTMLElement>(".atom-workflow-shell-work")?.scrollTop'));
    assert.match(modal, /if \(selection\) selection\.scrollTop = scroll\.selectionTop/);
    assert.match(modal, /if \(work\) work\.scrollTop = scroll\.workTop/);
    assert.doesNotMatch(renderer, /modal\.render\(\)/);
    assert.doesNotMatch(fields, /modal\.render\(\)/);
  });
});
