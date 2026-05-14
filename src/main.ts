import { ItemView, MarkdownView, Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { LifeOSRuntime } from "./core/LifeOSRuntime";
import { DEFAULT_SETTINGS } from "./settings/defaults";
import { LifeOSSettingTab } from "./settings/SettingsTab";
import type { LifeOSSettings } from "./settings/types";
import { MarkdownParserRuntime } from "./parser/markdown-parser";
import { executeQuery } from "./query/query-executor";
import { parseQueryBlock } from "./query/query-parser";
import { renderQueryError, renderQueryResult } from "./query/query-renderer";
import { createScriptContext } from "./script/script-context";
import { ScriptBlockRunner } from "./script/script-runner";
import { type LifeOSViewExtension, type LifeOSViewExtensionOptions, parseViewBlock } from "./view/view-registry";
import { createLifeOSExtensionAPI, type LifeOSExtensionAPI } from "./api";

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
        if (!this.runtime.status().started) await this.runtime.start();
        await this.runtime.rebuildAll();
        new Notice("LifeOS index rebuilt");
      }
    });
    this.addCommand({
      id: "lifeos-clear-index",
      name: "LifeOS: clear index",
      callback: async () => {
        if (!this.runtime.status().started) await this.runtime.start();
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
    for (const viewType of ["wallet-collection", "person-compass", "project-compass", "task-compass", "wallet-profile", "person-profile", "project-profile", "task-profile", "object-profile", "living-cost", "finance-analysis", "diary-profile", "event-stream", "calendar-heatmap", "emotion-chart"]) {
      this.addCommand({
        id: `lifeos-insert-${viewType}`,
        name: `LifeOS: insert ${viewType} view`,
        checkCallback: (checking) => this.insertViewBlock(checking, viewType)
      });
    }

    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      el.addClass("lifeos-view");
      const block = parseViewBlock(source);
      await this.runtime.views.render(block.name, el, { app: this.app, consumers: this.runtime.consumers }, block.params);
    });

    this.registerMarkdownCodeBlockProcessor("lifeos-query", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      try {
        const spec = parseQueryBlock(source);
        const result = await executeQuery(this.runtime.store, spec);
        renderQueryResult(el, result, { app: this.app, display: spec.display });
      } catch (error) {
        renderQueryError(el, error);
      }
    });

    this.registerMarkdownCodeBlockProcessor("lifeos-script", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      const context = createScriptContext({
        app: this.app,
        store: this.runtime.store,
        consumers: this.runtime.consumers,
        container: el
      });
      await new ScriptBlockRunner().execute(source, context);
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
    this.settings = normalizeSettings(loaded);
    if (!this.settings.vaultIndexId) {
      this.settings.vaultIndexId = this.makeVaultIndexId();
      await this.saveSettings();
    } else if (JSON.stringify(loaded) !== JSON.stringify(this.settings)) {
      await this.saveSettings();
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  registerLifeOSView(name: string, renderer: LifeOSViewExtension, options?: LifeOSViewExtensionOptions): () => void {
    return this.runtime.registerViewExtension(name, renderer, options);
  }

  getAPI(): LifeOSExtensionAPI {
    return createLifeOSExtensionAPI(this.runtime);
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
    const [sourceFiles, objects, atoms, extensions, projections] = await Promise.all([
      this.runtime.store.listSourceFiles(),
      this.runtime.store.queryObjects({}),
      this.runtime.store.queryAtoms({}),
      this.runtime.store.queryExtensions({}),
      this.runtime.store.queryProjections({})
    ]);
    const details = {
      sourceFiles: sourceFiles.map((file) => ({
        path: file.path,
        status: file.status,
        mtime: file.mtime,
        size: file.size,
        contentHash: file.contentHash,
        parserVersion: file.parserVersion,
        schemaVersion: file.schemaVersion
      })),
      objects: objects.map((object) => ({
        type: object.objectType,
        supertag: object.supertag,
        name: object.name,
        sourcePath: object.sourcePath
      })),
      atoms: atoms.map((atom) => ({
        type: atom.atomType,
        sourcePath: atom.sourcePath,
        line: atom.line,
        text: atom.text,
        value: atom.value
      })),
      extensions: extensions.map((extension) => ({
        namespace: extension.namespace,
        ownerType: extension.ownerType,
        ownerId: extension.ownerId,
        version: extension.version,
        payload: extension.payload
      })),
      projections: projections.map((projection) => ({
        namespace: projection.namespace,
        key: projection.key,
        ownerId: projection.ownerId,
        dirty: projection.dirty,
        payload: projection.payload
      }))
    };
    const samplePaths = [
      "01 日记/2026-05-11 插件验收样例.md",
      "02 事件/年度会员.md",
      "03 人物/钱包/样例信用卡.md",
      "03 人物/人/小明.md",
      "04 项目/验收项目.md"
    ];
    const parser = new MarkdownParserRuntime();
    const samples = [];
    for (const samplePath of samplePaths) {
      try {
        const sample = await this.runtime.source.readFile(samplePath);
        const parsed = await parser.parse(sample);
        samples.push({
          path: sample.path,
          basename: sample.basename,
          stat: sample.stat,
          frontmatter: sample.frontmatter,
          contentStart: sample.content.slice(0, 500),
          parsedCounts: {
            objects: parsed.objects.length,
            atoms: parsed.atoms.length,
            links: parsed.links.length,
            tags: parsed.tags.length
          },
          parsedObjects: parsed.objects.map((object) => ({
            type: object.objectType,
            supertag: object.supertag,
            name: object.name
          })),
          parsedAtoms: parsed.atoms.map((atom) => ({
            type: atom.atomType,
            line: atom.line,
            text: atom.text,
            value: atom.value
          }))
        });
      } catch (error) {
        samples.push({
          path: samplePath,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify({ ...snapshot, details, samples }, null, 2));
    new Notice(`LifeOS diagnostics exported: ${path}`);
  }

  private makeVaultIndexId(): string {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
  }
}

function normalizeSettings(loaded: Partial<LifeOSSettings> | null | undefined): LifeOSSettings {
  return {
    maxIndexBatchSize: Math.max(1, Number(loaded?.maxIndexBatchSize) || DEFAULT_SETTINGS.maxIndexBatchSize),
    enableBackgroundIndex: typeof loaded?.enableBackgroundIndex === "boolean" ? loaded.enableBackgroundIndex : DEFAULT_SETTINGS.enableBackgroundIndex,
    debugMode: typeof loaded?.debugMode === "boolean" ? loaded.debugMode : DEFAULT_SETTINGS.debugMode,
    vaultIndexId: typeof loaded?.vaultIndexId === "string" ? loaded.vaultIndexId : DEFAULT_SETTINGS.vaultIndexId
  };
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
