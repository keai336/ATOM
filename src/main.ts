import { ItemView, MarkdownView, Modal, Notice, Plugin, Setting, WorkspaceLeaf } from "obsidian";
import { loadExternalAppPackages } from "./apps/external-loader";
import {
  defaultAppActionValue,
  isAppActionFieldVisible,
  type AppActionField,
  type AppActionEndpoint,
  type AppActionMode,
  type AppActionTemplate
} from "./apps/app-actions";
import {
  actionMatchesInsertCategory,
  appActionEndpointLabel,
  describeTemplateInsertFlow,
  isDirectCreateAction,
  summarizeAppActionWorkflow
} from "./apps/app-action-workflow";
import { AtomRuntime } from "./core/AtomRuntime";
import { DEFAULT_SETTINGS, LEGACY_EXTERNAL_APP_PACKAGES_PATHS, PLUGIN_DIR_TOKEN } from "./settings/defaults";
import { AtomSettingTab } from "./settings/SettingsTab";
import type { LifeOSSettings } from "./settings/types";
import { MarkdownParserRuntime } from "./parser/markdown-parser";
import { executeQuery } from "./query/query-executor";
import { parseQueryBlock } from "./query/query-parser";
import { renderQueryError, renderQueryResult } from "./query/query-renderer";
import { createScriptContext } from "./script/script-context";
import { ScriptBlockRunner } from "./script/script-runner";
import type { AppPackageTemplateRef } from "./apps/app-registry";
import type { ContractTemplateField } from "./contracts/application-contracts";
import { type LifeOSViewExtension, type LifeOSViewExtensionOptions, parseViewBlock } from "./view/view-registry";
import { createAtomExtensionAPI, type AtomExtensionAPI } from "./api";
import {
  type TemplateInsertMode,
  type TemplateInsertSpec,
  resolvedTemplate,
  currentDateString
} from "./apps/template-constants";
import {
  type IWizardModal,
  renderWizard,
  renderAppModeTabs,
  renderAppActionWizard,
  renderDirectActionFlow,
  renderAppTemplateAdvanced,
  renderUnifiedInsertWizard,
  renderTemplateInfo
} from "./apps/template-wizard-renderer";
import {
  renderTemplateFields,
  renderActionFields
} from "./apps/template-form-fields";
import {
  renderPreviewAndAction,
  renderActionPreviewAndButton,
  updatePreview,
  updateActionPreview
} from "./apps/template-preview";

const DIAGNOSTICS_VIEW_TYPE = "atom-index-diagnostics";
const CONTRACT_EXPLORER_VIEW_TYPE = "atom-contract-explorer";

export default class AtomPlugin extends Plugin {
  settings: LifeOSSettings = DEFAULT_SETTINGS;
  runtime!: AtomRuntime;
  contractExplorerFocusAppId: string | null = null;

  async runSelfHealingMigration(): Promise<void> {
    const oldPath = ".obsidian/plugins/lifeos-indexeddb-runtime";
    const newPath = ".obsidian/plugins/atom";
    const adapter = this.app.vault.adapter;

    if (!(await adapter.exists(oldPath))) return;
    if (!(await adapter.exists(newPath))) {
      await adapter.mkdir(newPath);
    }

    const oldConfigPath = `${oldPath}/data.json`;
    const newConfigPath = `${newPath}/data.json`;
    if (await adapter.exists(oldConfigPath) && !(await adapter.exists(newConfigPath))) {
      await adapter.copy(oldConfigPath, newConfigPath);
      console.log("[atom migration] migrated data.json from the legacy plugin folder.");
    }

    const oldLifeOSPath = `${oldPath}/.lifeos`;
    const newAtomPath = `${newPath}/.atom`;
    if (await adapter.exists(oldLifeOSPath) && !(await adapter.exists(newAtomPath))) {
      await this.migrateDirectory(oldLifeOSPath, newAtomPath);
      console.log("[atom migration] migrated legacy .lifeos snapshots into .atom.");
    }
  }

  private async migrateDirectory(src: string, dest: string): Promise<void> {
    const adapter = this.app.vault.adapter;
    if (!(await adapter.exists(dest))) {
      await adapter.mkdir(dest);
    }
    const list = await adapter.list(src);
    for (const file of list.files) {
      const relativePath = file.substring(src.length + 1);
      const destFilePath = `${dest}/${relativePath}`;
      const parentDir = destFilePath.substring(0, destFilePath.lastIndexOf("/"));
      if (!(await adapter.exists(parentDir))) {
        await adapter.mkdir(parentDir);
      }
      await adapter.copy(file, destFilePath);
    }
    for (const dir of list.folders) {
      const relativePath = dir.substring(src.length + 1);
      await this.migrateDirectory(dir, `${dest}/${relativePath}`);
    }
  }

  async onload(): Promise<void> {
    await this.runSelfHealingMigration();
    await this.loadSettings();
    this.addSettingTab(new AtomSettingTab(this.app, this));
    this.runtime = new AtomRuntime(this.app, this.settings);
    await this.loadExternalAppPackages();
    this.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, this));
    this.registerView(CONTRACT_EXPLORER_VIEW_TYPE, (leaf) => new ContractExplorerView(leaf, this));

    this.addCommand({
      id: "atom-create-page",
      name: "atom: create page (创建页面)",
      callback: () => new TemplateInsertModal(this, "app", "new-note", "object").open()
    });
    this.addCommand({
      id: "atom-insert-content",
      name: "atom: insert content (插入内容/脚本)",
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view) return false;
        if (!checking) new TemplateInsertModal(this, "app", "editor").open();
        return true;
      }
    });
    this.addCommand({
      id: "atom-open-contract-explorer",
      name: "atom: open app map (打开控制中心与应用能力地图)",
      callback: () => this.openContractExplorer()
    });
    this.addCommand({
      id: "atom-open-diagnostics",
      name: "atom: open diagnostics (打开运行时诊断)",
      callback: () => this.openDiagnostics()
    });
    this.addCommand({
      id: "atom-rebuild-index",
      name: "atom: rebuild index (重建全局索引)",
      callback: async () => {
        if (!this.runtime.status().started) await this.runtime.start();
        await this.runtime.rebuildAll();
        new Notice("atom index rebuilt");
      }
    });
    this.addCommand({
      id: "atom-system-maintenance",
      name: "atom: system maintenance (系统维护)",
      callback: async () => {
        if (!this.runtime.status().started) await this.runtime.start();
        await this.runtime.clearIndex();
        await this.runtime.exportIndexSnapshotManifest("manual-command");
        new Notice("atom system maintenance completed");
      }
    });

    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      el.addClass("lifeos-view");
      el.addClass("atom-view");
      const block = parseViewBlock(source);
      await this.runtime.views.render(block.name, el, {
        app: this.app,
        consumers: this.runtime.consumers,
        refreshCurrentFile: () => this.runtime.ensureFresh("view")
      }, block.params);
    });
    this.registerMarkdownCodeBlockProcessor("atom-view", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      el.addClass("atom-view");
      const block = parseViewBlock(source);
      await this.runtime.views.render(block.name, el, {
        app: this.app,
        consumers: this.runtime.consumers,
        refreshCurrentFile: () => this.runtime.ensureFresh("view")
      }, block.params);
    });

    this.registerMarkdownCodeBlockProcessor("atom-query", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      await this.runtime.ensureFresh("query");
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
      await this.runtime.ensureFresh("script");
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

  async loadExternalAppPackages(): Promise<void> {
    if (!this.settings.enableExternalAppPackages) return;
    const result = await loadExternalAppPackages(this.app.vault.adapter, this.resolvePluginAssetPath(this.settings.externalAppPackagesPath));
    for (const warning of result.warnings) {
      console.warn("atom external app package warning", warning);
    }
    for (const manifest of result.loaded) {
      this.runtime.appPackages.registerPackage(manifest);
    }
  }

  registerAtomView(name: string, renderer: LifeOSViewExtension, options?: LifeOSViewExtensionOptions): () => void {
    return this.runtime.registerViewExtension(name, renderer, options);
  }

  registerLifeOSView(name: string, renderer: LifeOSViewExtension, options?: LifeOSViewExtensionOptions): () => void {
    return this.registerAtomView(name, renderer, options);
  }

  getAPI(): AtomExtensionAPI {
    return createAtomExtensionAPI(this.runtime);
  }

  private insertViewBlock(checking: boolean, viewType: string): boolean {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return false;
    if (!checking) view.editor.replaceSelection(`\`\`\`atom-view\ntype: ${viewType}\n\`\`\`\n`);
    return true;
  }

  private insertContractTemplate(checking: boolean): boolean {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return false;
    if (!checking) new TemplateInsertModal(this, "contract").open();
    return true;
  }

  private insertAppTemplate(checking: boolean): boolean {
    if (!checking) new TemplateInsertModal(this, "app").open();
    return true;
  }

  private insertContractView(checking: boolean): boolean {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return false;
    if (!checking) new TemplateInsertModal(this, "contract", "editor", "view").open();
    return true;
  }

  private createContractObjectNote(): void {
    new TemplateInsertModal(this, "contract", "new-note", "object").open();
  }

  async openDiagnostics(): Promise<void> {
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: DIAGNOSTICS_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  async openContractExplorer(focusAppId?: string): Promise<void> {
    this.contractExplorerFocusAppId = focusAppId?.trim() || null;
    const leaf = this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type: CONTRACT_EXPLORER_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  openAppActionTemplate(actionId?: string, appId?: string): void {
    const directCreate = actionId ? isDirectCreateAction(this.runtime.appPackages.findAction(actionId)) : false;
    new TemplateInsertModal(
      this,
      "app",
      directCreate ? "new-note" : undefined,
      directCreate ? "object" : undefined,
      actionId,
      appId
    ).open();
  }

  async insertRenderedAppAction(actionId: string, values: Record<string, unknown>): Promise<void> {
    const action = this.runtime.appPackages.findAction(actionId);
    if (!action) throw new Error(`Unknown app action ${actionId}`);
    const currentPath = this.app.workspace.getActiveFile()?.path;
    const currentDate = currentDateString();
    const markdown = action.render(values, { currentPath, currentDate });
    const target = action.target ?? "editor";
    if (target === "new-note") {
      const requestedName = String(values.name ?? action.label).trim() || action.label;
      const path = await this.nextAvailablePath(`${requestedName}.md`);
      await this.app.vault.create(path, markdown);
      await this.app.workspace.openLinkText(path, path, false);
      new Notice(`atom action created: ${path}`);
      return;
    }
    if (target === "clipboard") {
      await navigator.clipboard?.writeText(markdown);
      new Notice("atom action copied");
      return;
    }
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) throw new Error("An active Markdown editor is required.");
    view.editor.replaceSelection(markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    new Notice(`Inserted atom action: ${action.label}`);
  }

  async insertRenderedContractTemplate(templateId: string, params: Record<string, unknown>, targetOverride?: "editor" | "new-note" | "clipboard"): Promise<void> {
    const found = this.runtime.applicationContracts.findTemplate(templateId);
    if (!found) throw new Error(`Unknown template ${templateId}`);
    const target = targetOverride ?? found.template.target;
    const currentPath = this.app.workspace.getActiveFile()?.path;
    const markdown = await this.runtime.applicationContracts.renderTemplate(templateId, params, { currentPath });
    if (target === "new-note") {
      const requestedName = String(params.name ?? found.template.label ?? "atom contract note").trim() || "atom contract note";
      const path = await this.nextAvailablePath(`${requestedName}.md`);
      await this.app.vault.create(path, markdown);
      await this.app.workspace.openLinkText(path, path, false);
      new Notice(`atom contract note created: ${path}`);
      return;
    }
    if (target === "clipboard") {
      await navigator.clipboard?.writeText(markdown);
      new Notice("atom contract template copied");
      return;
    }
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) throw new Error("An active Markdown editor is required.");
    view.editor.replaceSelection(markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    new Notice(`Inserted ${found.contract.label}: ${found.template.label}`);
  }

  private async nextAvailablePath(fileName: string): Promise<string> {
    const base = fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/\.md$/i, "");
    let path = `${base}.md`;
    let counter = 2;
    while (this.app.vault.getAbstractFileByPath(path)) {
      path = `${base} ${counter}.md`;
      counter += 1;
    }
    return path;
  }

  private async exportDiagnostics(): Promise<void> {
    const report = await this.buildDiagnosticsReport();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const path = `atom-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify(report, null, 2));
    new Notice(`atom diagnostics exported: ${path}`);
  }

  private async buildDiagnosticsReport(): Promise<Record<string, unknown>> {
    const startedAt = Date.now();
    const report: Record<string, unknown> = {
      generatedAt: startedAt,
      runtime: this.runtime.debugSnapshot(160),
      steps: [] as Array<Record<string, unknown>>
    };
    const steps = report.steps as Array<Record<string, unknown>>;
    await runStep("runtime.start", () => this.runtime.start());
    report.runtimeAfterStart = this.runtime.debugSnapshot(160);
    const run = async <T>(name: string, loader: () => Promise<T>): Promise<T | null> => {
      const stepStartedAt = performance.now();
      try {
        const value = await loader();
        steps.push({ name, ok: true, durationMs: Math.round((performance.now() - stepStartedAt) * 100) / 100 });
        return value;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        steps.push({ name, ok: false, error: message, durationMs: Math.round((performance.now() - stepStartedAt) * 100) / 100 });
        this.runtime.recordExternalError("diagnostics", name, error);
        return null;
      }
    };

    async function runStep(name: string, loader: () => Promise<void>): Promise<void> {
      const stepStartedAt = performance.now();
      try {
        await loader();
        steps.push({ name, ok: true, durationMs: Math.round((performance.now() - stepStartedAt) * 100) / 100 });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        steps.push({ name, ok: false, error: message, durationMs: Math.round((performance.now() - stepStartedAt) * 100) / 100 });
      }
    }

    const snapshot = await run("runtime.diagnostics", () => this.runtime.diagnostics());
    if (snapshot) report.snapshot = snapshot;
    const indexSnapshot = await run("indexSnapshot.diagnostics", () => this.runtime.indexSnapshotDiagnostics());
    if (indexSnapshot) report.indexSnapshot = indexSnapshot;

    const sourceFiles = await run("store.listSourceFiles", () => this.runtime.store.listSourceFiles()) ?? [];
    const objects = await run("store.queryObjects", () => this.runtime.store.queryObjects({})) ?? [];
    const atoms = await run("store.queryAtoms", () => this.runtime.store.queryAtoms({})) ?? [];
    const extensions = await run("store.queryExtensions", () => this.runtime.store.queryExtensions({})) ?? [];
    const projections = await run("store.queryProjections", () => this.runtime.store.queryProjections({})) ?? [];
    report.details = {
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
    const samples: Array<Record<string, unknown>> = [];
    for (const samplePath of samplePaths) {
      const sample = await run(`sample.read:${samplePath}`, () => this.runtime.source.readFile(samplePath));
      if (!sample) {
        samples.push({ path: samplePath, error: "read failed" });
        continue;
      }
      const parsed = await run(`sample.parse:${samplePath}`, () => parser.parse(sample));
      if (!parsed) {
        samples.push({ path: samplePath, error: "parse failed" });
        continue;
      }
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
    }
    report.samples = samples;
    report.elapsedMs = Date.now() - startedAt;
    return report;
  }

  private makeVaultIndexId(): string {
    return btoa(unescape(encodeURIComponent(this.app.vault.getName()))).replace(/[^A-Za-z0-9_-]/g, "");
  }

  private pluginRootPath(): string {
    return String(this.manifest.dir ?? `.obsidian/plugins/${this.manifest.id}`).replace(/\\/g, "/").replace(/\/+$/g, "");
  }

  private resolvePluginAssetPath(path: string): string {
    return path.replace(PLUGIN_DIR_TOKEN, this.pluginRootPath()).replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
  }
}

function normalizeSettings(loaded: Partial<LifeOSSettings> | null | undefined): LifeOSSettings {
  return {
    maxIndexBatchSize: Math.max(1, Number(loaded?.maxIndexBatchSize) || DEFAULT_SETTINGS.maxIndexBatchSize),
    enableBackgroundIndex: typeof loaded?.enableBackgroundIndex === "boolean" ? loaded.enableBackgroundIndex : DEFAULT_SETTINGS.enableBackgroundIndex,
    debugMode: typeof loaded?.debugMode === "boolean" ? loaded.debugMode : DEFAULT_SETTINGS.debugMode,
    vaultIndexId: typeof loaded?.vaultIndexId === "string" ? loaded.vaultIndexId : DEFAULT_SETTINGS.vaultIndexId,
    enableExternalAppPackages: typeof loaded?.enableExternalAppPackages === "boolean" ? loaded.enableExternalAppPackages : DEFAULT_SETTINGS.enableExternalAppPackages,
    externalAppPackagesPath: normalizeExternalAppPackagesPath(loaded?.externalAppPackagesPath)
  };
}

function normalizeExternalAppPackagesPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_SETTINGS.externalAppPackagesPath;
  const trimmed = value.trim();
  if (!trimmed || (LEGACY_EXTERNAL_APP_PACKAGES_PATHS as readonly string[]).includes(trimmed)) return DEFAULT_SETTINGS.externalAppPackagesPath;
  return trimmed;
}

class DiagnosticsView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private readonly plugin: AtomPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return DIAGNOSTICS_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "atom diagnostics";
  }

  async onOpen(): Promise<void> {
    if (!this.plugin.runtime.status().started) await this.plugin.runtime.start();
    await this.plugin.runtime.views.render("diagnostics", this.contentEl, {
      app: this.plugin.app,
      consumers: this.plugin.runtime.consumers,
      refreshCurrentFile: () => this.plugin.runtime.ensureFresh("diagnostics")
    });
  }
}

class ContractExplorerView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private readonly plugin: AtomPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return CONTRACT_EXPLORER_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "atom app map";
  }

  async onOpen(): Promise<void> {
    if (!this.plugin.runtime.status().started) await this.plugin.runtime.start();
    await this.plugin.runtime.views.render("contract-explorer", this.contentEl, {
      app: this.plugin.app,
      consumers: this.plugin.runtime.consumers,
      focusAppId: this.plugin.contractExplorerFocusAppId ?? undefined,
      refreshCurrentFile: () => this.plugin.runtime.ensureFresh("contract-explorer")
    });
  }
}

export class TemplateInsertModal extends Modal implements IWizardModal {
  public selectedAppId = "";
  public selectedContractId = "";
  public selectedTemplateId = "";
  public selectedActionId = "";
  public actionMode: AppActionMode = "simple";
  public params: Record<string, unknown> = {};
  public selectedWizardAppId = "";
  public selectedInsertCategory: "fact" | "view" | "" = "";

  constructor(
    public readonly plugin: AtomPlugin,
    public mode: TemplateInsertMode,
    public target?: "editor" | "new-note" | "clipboard",
    public kind?: "atom" | "object" | "view" | "example" | "migration",
    initialActionId?: string,
    initialAppId?: string
  ) {
    super(plugin.app);
    this.selectedActionId = initialActionId ?? "";
    this.selectedAppId = initialAppId ?? "";
    if (initialAppId) {
      this.selectedWizardAppId = initialAppId;
      this.selectedContractId = initialAppId;
    }
    if (initialActionId) {
      this.selectedInsertCategory = (initialActionId.includes("view") || initialActionId.includes("profile")) ? "view" : "fact";
    }
  }

  onOpen(): void {
    this.render();
  }

  public matchesTemplate(template: { kind: string; target: string }): boolean {
    if (this.kind && template.kind !== this.kind) return false;
    if (this.target === "new-note") return template.target === "new-note";
    if (this.target === "editor") return template.target === "editor";
    if (this.target === "clipboard") return template.target === "clipboard";
    return true;
  }

  public matchesAction(action: AppActionTemplate): boolean {
    if (this.kind === "object" && action.category !== "object") return false;
    if (this.kind === "view" && action.category !== "view") return false;
    if (this.kind === "atom" && action.category !== "record") return false;
    if (this.target && action.target !== this.target) return false;
    return true;
  }

  async updatePreview(templateId: string): Promise<void> {
    await updatePreview(this, templateId);
  }

  updateActionPreview(action: AppActionTemplate): void {
    updateActionPreview(this, action);
  }

  public render(): void {
    const { contentEl } = this;
    contentEl.empty();

    const isCreate = this.target === "new-note";
    const flow = contentEl.createDiv({ cls: "atom-template-insert-flow" });

    if (isCreate && !this.selectedContractId && !(this.mode === "app" && this.selectedActionId)) {
      renderWizard(this, flow);
      return;
    }

    if (!isCreate && !this.selectedInsertCategory) {
      renderWizard(this, flow);
      return;
    }

    if (!isCreate && this.selectedInsertCategory && !this.selectedActionId) {
      const insertCategory = this.selectedInsertCategory;
      const defaultAction = this.plugin.runtime.appPackages.actions()
        .find((action) => actionMatchesInsertCategory(action, insertCategory) && action.target === "editor");
      this.selectedActionId = defaultAction?.id ?? "";
      this.mode = "app";
      this.params = {};
    }

    if (this.mode === "app" && !this.selectedActionId) {
      renderWizard(this, flow);
      return;
    }

    const flowPlan = describeTemplateInsertFlow({
      isCreate,
      mode: this.mode,
      actionMode: this.actionMode,
      selectedActionId: this.selectedActionId,
      selectedInsertCategory: this.selectedInsertCategory
    });
    const header = flow.createDiv({ cls: "atom-template-insert-header" });
    const titleRow = header.createDiv({ cls: "atom-template-insert-title-row" });
    titleRow.createEl("h2", { text: flowPlan.title });

    if (isCreate && this.selectedContractId) {
      const backBtn = titleRow.createEl("button", {
        cls: "atom-quick-action-back-btn atom-template-insert-back-btn",
        text: "返回选择",
        attr: { type: "button" }
      });
      backBtn.addEventListener("click", () => {
        this.selectedContractId = "";
        this.selectedTemplateId = "";
        this.selectedInsertCategory = "";
        this.params = {};
        this.render();
      });
      const contract = this.plugin.runtime.applicationContracts.list().find(c => c.id === this.selectedContractId);
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: contract ? `配置与创建：${contract.label}` : "配置与创建" });
    } else if (isCreate && this.mode === "app" && this.selectedActionId) {
      const backBtn = titleRow.createEl("button", {
        cls: "atom-quick-action-back-btn atom-template-insert-back-btn",
        text: "返回选择",
        attr: { type: "button" }
      });
      backBtn.addEventListener("click", () => {
        this.selectedActionId = "";
        this.selectedAppId = "";
        this.selectedContractId = "";
        this.selectedTemplateId = "";
        this.selectedInsertCategory = "";
        this.params = {};
        this.render();
      });
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: "配置与创建" });
    } else if (!isCreate && this.selectedInsertCategory) {
      const backBtn = titleRow.createEl("button", {
        cls: "atom-quick-action-back-btn atom-template-insert-back-btn",
        text: "返回向导",
        attr: { type: "button" }
      });
      backBtn.addEventListener("click", () => {
        this.selectedInsertCategory = "";
        this.selectedActionId = "";
        this.selectedAppId = "";
        this.mode = "app";
        this.params = {};
        this.render();
      });
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: this.selectedInsertCategory === "fact" ? "配置与插入原子事实" : "配置与插入共享视图" });
    } else if (this.mode === "app" && this.selectedActionId) {
      const backBtn = titleRow.createEl("button", {
        cls: "atom-quick-action-back-btn atom-template-insert-back-btn",
        text: "返回",
        attr: { type: "button" }
      });
      backBtn.addEventListener("click", () => {
        this.selectedActionId = "";
        this.selectedContractId = "";
        this.selectedTemplateId = "";
        this.selectedInsertCategory = "";
        this.render();
      });
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: isCreate ? "配置与创建" : "配置与插入" });
    }

    const selectedRegistryAction = this.selectedActionId ? this.plugin.runtime.appPackages.findAction(this.selectedActionId) : null;
    const directCreateSelected = isCreate && isDirectCreateAction(selectedRegistryAction);
    if (directCreateSelected) {
      const action = selectedRegistryAction;
      if (!action) {
        flow.createDiv({ text: "没有匹配的动作。" });
        return;
      }
      this.selectedAppId = action.appId;
      renderAppModeTabs(this, flow);
      renderDirectActionFlow(this, flow, action);
      return;
    }

    if (!isCreate && this.selectedInsertCategory) {
      renderAppModeTabs(this, flow);
      if (this.actionMode === "simple") {
        renderUnifiedInsertWizard(this, flow);
      } else {
        renderAppTemplateAdvanced(this, flow);
      }
      return;
    }

    if (this.mode === "app") {
      renderAppModeTabs(this, flow);
      if (this.actionMode === "simple") {
        renderAppActionWizard(this, flow);
      } else {
        renderAppTemplateAdvanced(this, flow);
      }
      return;
    }

    const contracts = this.plugin.runtime.applicationContracts.list().filter((contract) =>
      contract.templates.some((template) => this.matchesTemplate(template))
    );
    if (!contracts.length) {
      flow.createDiv({ text: "没有匹配的契约模板。" });
      return;
    }
    if (!this.selectedContractId || !contracts.some((contract) => contract.id === this.selectedContractId)) {
      this.selectedContractId = contracts[0].id;
    }
    const selectedContract = contracts.find((contract) => contract.id === this.selectedContractId) ?? contracts[0];
    const templates = selectedContract.templates.filter((template) => this.matchesTemplate(template));
    if (!this.selectedTemplateId || !templates.some((template) => template.id === this.selectedTemplateId)) {
      this.selectedTemplateId = templates[0]?.id ?? "";
      this.params = {};
    }
    const selectedTemplate = templates.find((template) => template.id === this.selectedTemplateId) ?? templates[0];
    if (!selectedTemplate) return;
    const selectedResolvedTemplate = resolvedTemplate(selectedContract.id, selectedTemplate);
    selectedResolvedTemplate.contractLabel = selectedContract.label;

    if (!isCreate) {
      new Setting(flow)
        .setName("Contract")
        .addDropdown((dropdown) => {
          for (const contract of contracts) dropdown.addOption(contract.id, contract.label);
          dropdown.setValue(selectedContract.id);
          dropdown.onChange((value) => {
            this.selectedContractId = value;
            this.selectedTemplateId = "";
            this.params = {};
            this.render();
          });
        });

      new Setting(flow)
        .setName("Template")
        .addDropdown((dropdown) => {
          for (const template of templates) dropdown.addOption(template.id, `${template.label} (${template.kind})`);
          dropdown.setValue(selectedTemplate.id);
          dropdown.onChange((value) => {
            this.selectedTemplateId = value;
            this.params = {};
            this.render();
          });
        });
    }

    renderTemplateInfo(this, flow, selectedResolvedTemplate, this.actionMode === "developer");
    renderTemplateFields(this, flow, selectedTemplate, selectedResolvedTemplate.id);
    renderPreviewAndAction(this, flow, selectedResolvedTemplate);
  }
}
