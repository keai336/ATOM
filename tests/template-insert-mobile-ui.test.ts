import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("template insert mobile UI", () => {
  const styles = readFileSync("styles.css", "utf8");
  const modalSource = readFileSync("src/plugin/template-insert-modal.ts", "utf8");
  const shellSource = readFileSync("src/apps/template-workflow-shell.ts", "utf8");

  it("scopes responsive modal styles to the template insert modal", () => {
    assert.match(modalSource, /modalEl\.addClass\("atom-template-insert-modal"\)/);
    assert.match(modalSource, /contentEl\.addClass\("atom-template-insert-modal-content"\)/);
    assert.match(styles, /\.atom-template-insert-modal-content/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-template-insert-modal-content/);
  });

  it("forces mobile action choices and endpoint chips to wrap in one column", () => {
    assert.match(styles, /\.atom-action-choice[\s\S]*white-space: normal/);
    assert.match(styles, /\.atom-quick-action-card-title[\s\S]*overflow-wrap: anywhere/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-action-endpoint-list[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
  });

  it("keeps mobile form controls and previews inside the viewport", () => {
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.setting-item[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(styles, /\.atom-template-insert-modal-content \.atom-contract-template-preview[\s\S]*overflow-wrap: anywhere/);
  });

  it("switches between bounded selection and work panes on mobile", () => {
    assert.match(shellSource, /atom-workflow-mobile-tabs/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-workflow-mobile-tabs[\s\S]*display: flex/);
    assert.match(styles, /\.atom-workflow-shell-selection,[\s\S]*\.atom-workflow-shell-work[\s\S]*overflow-y: auto/);
    assert.match(styles, /@media \(max-width: 640px\)[\s\S]*\.atom-workflow-shell\.has-work\.is-work \.atom-workflow-shell-selection/);
  });
});
