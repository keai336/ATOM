import { ItemView, MarkdownView, Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { LifeOSRuntime } from "./core/LifeOSRuntime";
import { DEFAULT_SETTINGS } from "./settings/defaults";
import { LifeOSSettingTab } from "./settings/SettingsTab";
import type { LifeOSSettings } from "./settings/types";
import { parseViewBlock } from "./view/view-registry";

const DIAGNOSTICS_VIEW_TYPE = "lifeos-index-diagnostics";

export default class LifeOSPlugin extends Plugin {
  settings: LifeOSSettings = DEFAULT_SETTINGS;
  runtime!: LifeOSRuntime;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new LifeOSSettingTab(this.app, this));
    this.runtime = new LifeOSRuntime(this.app, this.settings);
    this.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, this));

    this.addCommand({
      id: "lifeos-rebuild-index",
      name: "LifeOS: rebuild index",
      callback: async () => {
        await this.runtime.rebuildAll();
        new Notice("LifeOS index rebuilt");
      }
    });
    this.addCommand({
      id: "lifeos-clear-index",
      name: "LifeOS: clear index",
      callback: async () => {
        await this.runtime.clearIndex();
        new Notice("LifeOS index cleared");
      }
    });
    this.addCommand({
      id: "lifeos-reindex-current-file",
      name: "LifeOS: reindex current file",
      checkCallback: (checking) => {
        if (!this.app.workspace.getActiveFile()) return false;
        if (!checking) void this.runtime.reindexCurrentFile();
        return true;
      }
    });
    this.addCommand({
      id: "lifeos-open-diagnostics",
      name: "LifeOS: open diagnostics",
      callback: () => this.openDiagnostics()
    });
    this.addCommand({
      id: "lifeos-export-diagnostics",
      name: "LifeOS: export diagnostics",
      callback: () => this.exportDiagnostics()
    });
    for (const viewType of ["wallet-collection", "person-compass", "project-compass", "task-compass", "wallet-profile", "person-profile", "project-profile", "living-cost", "finance-analysis"]) {
      this.addCommand({
        id: `lifeos-insert-${viewType}`,
        name: `LifeOS: insert ${viewType} view`,
        checkCallback: (checking) => this.insertViewBlock(checking, viewType)
      });
    }

    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      const block = parseViewBlock(source);
      await this.runtime.views.render(block.name, el, { app: this.app, consumers: this.runtime.consumers }, block.params);
    });

    this.app.workspace.onLayoutReady(() => {
      void this.runtime.start();
    });
  }

  async onunload(): Promise<void> {
    await this.runtime?.stop();
  }

  async loadSettings(): Promise<void> {
    const loaded = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    if (!this.settings.vaultIndexId) {
      this.settings.vaultIndexId = this.makeVaultIndexId();
      await this.saveSettings();
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private insertViewBlock(checking: boolean, viewType: string): boolean {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return false;
    if (!checking) view.editor.replaceSelection(`\`\`\`lifeos-view\ntype: ${viewType}\n\`\`\`\n`);
    return true;
  }

  private async openDiagnostics(): Promise<void> {
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: DIAGNOSTICS_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  private async exportDiagnostics(): Promise<void> {
    const snapshot = await this.runtime.diagnostics();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify(snapshot, null, 2));
    new Notice(`LifeOS diagnostics exported: ${path}`);
  }

  private makeVaultIndexId(): string {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
  }
}

class DiagnosticsView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private readonly plugin: LifeOSPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return DIAGNOSTICS_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "LifeOS diagnostics";
  }

  async onOpen(): Promise<void> {
    await this.plugin.runtime.views.render("diagnostics", this.containerEl.children[1] as HTMLElement, {
      app: this.plugin.app,
      consumers: this.plugin.runtime.consumers
    });
  }
}

