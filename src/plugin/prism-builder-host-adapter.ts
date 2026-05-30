import { MarkdownView, Notice } from "obsidian";

import type AtomPlugin from "../main";

export type PrismBuilderBlockCommit = (markdown: string) => Promise<void> | void;

export type PrismBuilderCommitTarget = "existing-block" | "active-editor";

export interface PrismBuilderHostAdapter {
  notice(message: string): void;
  prompt(message: string, defaultValue: string): string | null;
  confirm(message: string): boolean;
  saveSettings(): Promise<void>;
  commitMarkdown(markdown: string): Promise<PrismBuilderCommitTarget>;
}

export function createPrismBuilderHostAdapter(
  plugin: AtomPlugin,
  commitBlock?: PrismBuilderBlockCommit
): PrismBuilderHostAdapter {
  return {
    notice(message) {
      new Notice(message);
    },
    prompt(message, defaultValue) {
      return window.prompt(message, defaultValue);
    },
    confirm(message) {
      return window.confirm(message);
    },
    saveSettings() {
      return plugin.saveSettings();
    },
    async commitMarkdown(markdown) {
      if (commitBlock) {
        await commitBlock(markdown);
        return "existing-block";
      }
      const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view) throw new Error("需要打开可编辑的 Markdown 文件。");
      view.editor.replaceSelection(markdown);
      return "active-editor";
    }
  };
}
