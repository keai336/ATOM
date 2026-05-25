import { MarkdownView, Notice } from "obsidian";
import type AtomPlugin from "../main";
import { PrismBuilderModal } from "./prism-builder-modal";
import { TemplateInsertModal } from "./template-insert-modal";

export function registerPluginCommands(plugin: AtomPlugin): void {
  plugin.addCommand({
    id: "atom-create-page",
    name: "atom: create page (创建页面)",
    callback: () => new TemplateInsertModal(plugin, "app", "new-note", "object").open()
  });
  plugin.addCommand({
    id: "atom-insert-content",
    name: "atom: insert content (插入内容/脚本)",
    checkCallback: (checking) => {
      const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view) return false;
      if (!checking) new TemplateInsertModal(plugin, "app", "editor").open();
      return true;
    }
  });
  plugin.addCommand({
    id: "atom-insert-prism-view",
    name: "atom: insert prism view (插入棱镜视图)",
    checkCallback: (checking) => {
      const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view) return false;
      if (!checking) new PrismBuilderModal(plugin).open();
      return true;
    }
  });
  plugin.addCommand({
    id: "atom-open-contract-explorer",
    name: "atom: open app map (打开控制中心与应用能力地图)",
    callback: () => plugin.openContractExplorer()
  });
  plugin.addCommand({
    id: "atom-open-diagnostics",
    name: "atom: open diagnostics (打开运行时诊断)",
    callback: () => plugin.openDiagnostics()
  });
  plugin.addCommand({
    id: "atom-rebuild-index",
    name: "atom: rebuild index (重建全局索引)",
    callback: async () => {
      if (!plugin.runtime.status().started) await plugin.runtime.start();
      await plugin.runtime.rebuildAll();
      new Notice("atom index rebuilt");
    }
  });
  plugin.addCommand({
    id: "atom-system-maintenance",
    name: "atom: system maintenance (系统维护)",
    callback: async () => {
      if (!plugin.runtime.status().started) await plugin.runtime.start();
      await plugin.runtime.clearIndex();
      await plugin.runtime.exportIndexSnapshotManifest("manual-command");
      new Notice("atom system maintenance completed");
    }
  });
}
