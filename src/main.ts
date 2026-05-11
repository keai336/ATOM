import { ItemView, MarkdownView, Notice, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { LifeOSConsumers } from "./consumer/consumers";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION, contractFingerprint } from "./constants";
import { diagnosticsSnapshot } from "./diagnostics";
import { createDefaultProjectionRegistry } from "./projection/builtin-projections";
import { ProjectionEngine } from "./projection/projection-engine";
import { DEFAULT_SETTINGS, LifeOSSettingTab, type LifeOSSettings } from "./settings";
import { SourceIndexer } from "./index/source-indexer";
import { createIndexStore } from "./index/store-factory";
import type { IndexStore } from "./index/index-store";
import { parseViewBlock, ViewRegistry } from "./view/view-registry";
import { registerDefaultViews } from "./view/views";

const DIAGNOSTICS_VIEW_TYPE = "lifeos-index-diagnostics";

export default class LifeOSPlugin extends Plugin {
  settings: LifeOSSettings = DEFAULT_SETTINGS;
  store!: IndexStore;
  storeBackend: "indexeddb" | "memory" = "memory";
  indexer!: SourceIndexer;
  projectionEngine!: ProjectionEngine;
  consumers!: LifeOSConsumers;
  views = new ViewRegistry();

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new LifeOSSettingTab(this.app, this));
    this.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, this));
    this.addCommand({
      id: "lifeos-rebuild-index",
      name: "LifeOS: rebuild index",
      callback: async () => {
        await this.indexer.fullRebuild();
        await this.projectionEngine.rebuildAll();
        new Notice("LifeOS index rebuilt");
      }
    });
    this.addCommand({
      id: "lifeos-clear-index",
      name: "LifeOS: clear index",
      callback: async () => {
        await this.store.reset();
        new Notice("LifeOS index cleared");
      }
    });
    this.addCommand({
      id: "lifeos-reindex-current-file",
      name: "LifeOS: reindex current file",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file) return false;
        if (!checking) this.indexer.enqueueFile(file, 0);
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
    this.addCommand({
      id: "lifeos-insert-view-block",
      name: "LifeOS: insert view block",
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view) return false;
        if (!checking) {
          const editor = view.editor;
          editor.replaceSelection("```lifeos-view\ndiagnostics\n```\n");
        }
        return true;
      }
    });

    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      const block = parseViewBlock(source);
      await this.views.render(block.name, el, { app: this.app, consumers: this.consumers }, block.params);
    });

    this.registerEvent(this.app.vault.on("create", (file) => {
      if (file instanceof TFile && file.extension === "md" && this.settings.enableBackgroundIndex && this.indexer) this.indexer.enqueueFile(file);
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof TFile && file.extension === "md" && this.settings.enableBackgroundIndex && this.indexer) this.indexer.enqueueFile(file);
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (file instanceof TFile && file.extension === "md" && this.indexer) void this.indexer.deleteFile(file.path);
    }));
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      if (oldPath.endsWith(".md") && this.indexer) void this.indexer.deleteFile(oldPath);
      if (file instanceof TFile && file.extension === "md" && this.settings.enableBackgroundIndex && this.indexer) this.indexer.enqueueFile(file);
    }));

    this.app.workspace.onLayoutReady(() => {
      void this.initializeRuntime();
    });
  }

  async onunload(): Promise<void> {
    await this.store?.close();
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async runtimeDiagnostics() {
    const queue = this.indexer.queueState();
    return diagnosticsSnapshot(this.store, {
      queuePending: queue.pending,
      queueCompleted: queue.completed,
      lastIndexDuration: queue.lastIndexDuration,
      errors: queue.errors,
      warnings: queue.warnings
    });
  }

  private async initializeRuntime(): Promise<void> {
    const created = await createIndexStore(this.vaultIndexId());
    this.store = created.store;
    this.storeBackend = created.backend;
    await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.store.setMeta("parserVersion", PARSER_VERSION);
    await this.store.setMeta("contractFingerprint", contractFingerprint());
    this.consumers = new LifeOSConsumers(this.store);
    this.projectionEngine = new ProjectionEngine(this.store, createDefaultProjectionRegistry());
    this.indexer = new SourceIndexer({
      vault: this.app.vault,
      metadataCache: this.app.metadataCache,
      store: this.store,
      batchSize: this.settings.maxIndexBatchSize,
      getDiagnosticsBase: asyncBase(this)
    });
    registerDefaultViews(this.views, () => this.runtimeDiagnostics());
    if (this.settings.enableBackgroundIndex) {
      await this.indexer.scanVault();
      await this.projectionEngine.rebuildAll();
    }
  }

  private vaultIndexId(): string {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
  }

  private async openDiagnostics(): Promise<void> {
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: DIAGNOSTICS_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  private async exportDiagnostics(): Promise<void> {
    const snapshot = await this.runtimeDiagnostics();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify(snapshot, null, 2));
    new Notice(`LifeOS diagnostics exported: ${path}`);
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
    await this.plugin.views.render("diagnostics", this.containerEl.children[1] as HTMLElement, {
      app: this.plugin.app,
      consumers: this.plugin.consumers
    });
  }
}

function asyncBase(plugin: LifeOSPlugin) {
  return () => ({
    schemaVersion: INDEX_SCHEMA_VERSION,
    parserVersion: PARSER_VERSION,
    contractFingerprint: contractFingerprint(),
    sourceFiles: 0,
    atoms: 0,
    objects: 0,
    extensions: 0,
    projections: 0,
    dirtyProjections: 0
  });
}
