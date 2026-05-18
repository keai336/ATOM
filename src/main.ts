import { ItemView, MarkdownView, Modal, Notice, Plugin, Setting, WorkspaceLeaf } from "obsidian";
import { loadExternalAppPackages } from "./apps/external-loader";
import {
  defaultAppActionValue,
  findAppActionTemplate,
  getDefaultAppActionTemplates,
  isAppActionFieldVisible,
  type AppActionField,
  type AppActionMode,
  type AppActionTemplate
} from "./apps/app-actions";
import { LifeOSRuntime } from "./core/LifeOSRuntime";
import { DEFAULT_SETTINGS, LEGACY_EXTERNAL_APP_PACKAGES_PATH, PLUGIN_DIR_TOKEN } from "./settings/defaults";
import { LifeOSSettingTab } from "./settings/SettingsTab";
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
import { createLifeOSExtensionAPI, type LifeOSExtensionAPI } from "./api";

const DIAGNOSTICS_VIEW_TYPE = "lifeos-index-diagnostics";
const CONTRACT_EXPLORER_VIEW_TYPE = "lifeos-contract-explorer";

export default class LifeOSPlugin extends Plugin {
  settings: LifeOSSettings = DEFAULT_SETTINGS;
  runtime!: LifeOSRuntime;
  contractExplorerFocusAppId: string | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new LifeOSSettingTab(this.app, this));
    this.runtime = new LifeOSRuntime(this.app, this.settings);
    await this.loadExternalAppPackages();
    this.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, this));
    this.registerView(CONTRACT_EXPLORER_VIEW_TYPE, (leaf) => new ContractExplorerView(leaf, this));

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
      id: "lifeos-open-contract-explorer",
      name: "LifeOS: open contract explorer",
      callback: () => this.openContractExplorer()
    });
    this.addCommand({
      id: "lifeos-reload-app-packages",
      name: "LifeOS: reload external app packages",
      callback: async () => {
        await this.loadExternalAppPackages();
        new Notice("LifeOS external app packages reloaded");
      }
    });
    this.addCommand({
      id: "lifeos-insert-contract-template",
      name: "LifeOS: insert contract template",
      checkCallback: (checking) => this.insertContractTemplate(checking)
    });
    this.addCommand({
      id: "lifeos-insert-app-template",
      name: "LifeOS: insert app action",
      checkCallback: (checking) => this.insertAppTemplate(checking)
    });
    this.addCommand({
      id: "lifeos-insert-contract-view",
      name: "LifeOS: insert contract view",
      checkCallback: (checking) => this.insertContractView(checking)
    });
    this.addCommand({
      id: "lifeos-create-contract-object-note",
      name: "LifeOS: create contract object note",
      callback: () => this.createContractObjectNote()
    });
    this.addCommand({
      id: "lifeos-export-diagnostics",
      name: "LifeOS: export diagnostics",
      callback: () => this.exportDiagnostics()
    });
    this.addCommand({
      id: "lifeos-export-index-snapshot-manifest",
      name: "LifeOS: export index snapshot manifest",
      callback: async () => {
        if (!this.runtime.status().started) await this.runtime.start();
        const ok = await this.runtime.exportIndexSnapshotManifest("manual-command");
        new Notice(ok ? "LifeOS index snapshot manifest exported" : "LifeOS index snapshot manifest unavailable");
      }
    });

    this.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
      if (!this.runtime.status().started) await this.runtime.start();
      el.addClass("lifeos-view");
      const block = parseViewBlock(source);
      await this.runtime.views.render(block.name, el, {
        app: this.app,
        consumers: this.runtime.consumers,
        refreshCurrentFile: () => this.runtime.ensureFresh("view")
      }, block.params);
    });

    this.registerMarkdownCodeBlockProcessor("lifeos-query", async (source, el) => {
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
      console.warn("LifeOS external app package warning", warning);
    }
    for (const manifest of result.loaded) {
      this.runtime.appPackages.registerPackage(manifest);
    }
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
    new TemplateInsertModal(this, "app", undefined, undefined, actionId, appId).open();
  }

  async insertRenderedAppAction(actionId: string, values: Record<string, unknown>): Promise<void> {
    const action = findAppActionTemplate(actionId);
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
      new Notice(`LifeOS action created: ${path}`);
      return;
    }
    if (target === "clipboard") {
      await navigator.clipboard?.writeText(markdown);
      new Notice("LifeOS action copied");
      return;
    }
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) throw new Error("An active Markdown editor is required.");
    view.editor.replaceSelection(markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    new Notice(`Inserted LifeOS action: ${action.label}`);
  }

  async insertRenderedContractTemplate(templateId: string, params: Record<string, unknown>, targetOverride?: "editor" | "new-note" | "clipboard"): Promise<void> {
    const found = this.runtime.applicationContracts.findTemplate(templateId);
    if (!found) throw new Error(`Unknown template ${templateId}`);
    const target = targetOverride ?? found.template.target;
    const currentPath = this.app.workspace.getActiveFile()?.path;
    const markdown = await this.runtime.applicationContracts.renderTemplate(templateId, params, { currentPath });
    if (target === "new-note") {
      const requestedName = String(params.name ?? found.template.label ?? "LifeOS contract note").trim() || "LifeOS contract note";
      const path = await this.nextAvailablePath(`${requestedName}.md`);
      await this.app.vault.create(path, markdown);
      await this.app.workspace.openLinkText(path, path, false);
      new Notice(`LifeOS contract note created: ${path}`);
      return;
    }
    if (target === "clipboard") {
      await navigator.clipboard?.writeText(markdown);
      new Notice("LifeOS contract template copied");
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
    const path = `lifeos-diagnostics-${stamp}.json`;
    await this.app.vault.adapter.write(path, JSON.stringify(report, null, 2));
    new Notice(`LifeOS diagnostics exported: ${path}`);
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
  if (!trimmed || trimmed === LEGACY_EXTERNAL_APP_PACKAGES_PATH) return DEFAULT_SETTINGS.externalAppPackagesPath;
  return trimmed;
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
    if (!this.plugin.runtime.status().started) await this.plugin.runtime.start();
    await this.plugin.runtime.views.render("diagnostics", this.contentEl, {
      app: this.plugin.app,
      consumers: this.plugin.runtime.consumers,
      refreshCurrentFile: () => this.plugin.runtime.ensureFresh("diagnostics")
    });
  }
}

class ContractExplorerView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private readonly plugin: LifeOSPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return CONTRACT_EXPLORER_VIEW_TYPE;
  }

  getDisplayText(): string {
    return "LifeOS Contract Explorer";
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

type TemplateInsertMode = "contract" | "app";

interface TemplateInsertSpec {
  id: string;
  label: string;
  description: string;
  kind: string;
  target: "editor" | "new-note" | "clipboard";
  fields?: ContractTemplateField[];
  preview?: string;
  appTitle?: string;
  contractLabel?: string;
}

class TemplateInsertModal extends Modal {
  private selectedAppId = "";
  private selectedContractId = "";
  private selectedTemplateId = "";
  private selectedActionId = "";
  private actionMode: AppActionMode = "simple";
  private params: Record<string, unknown> = {};

  constructor(
    private readonly plugin: LifeOSPlugin,
    private readonly mode: TemplateInsertMode,
    private readonly target?: "editor" | "new-note" | "clipboard",
    private readonly kind?: "atom" | "object" | "view" | "example" | "migration",
    initialActionId?: string,
    initialAppId?: string
  ) {
    super(plugin.app);
    this.selectedActionId = initialActionId ?? "";
    this.selectedAppId = initialAppId ?? "";
  }

  onOpen(): void {
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: this.mode === "app" ? "插入 LifeOS 动作" : "Insert contract template" });
    if (this.mode === "app") {
      this.renderAppModeTabs(contentEl);
      if (this.actionMode === "simple") {
        this.renderAppActionWizard(contentEl);
      } else {
        this.renderAppTemplateAdvanced(contentEl);
      }
      return;
    }

    const contracts = this.plugin.runtime.applicationContracts.list().filter((contract) =>
      contract.templates.some((template) => this.matchesTemplate(template))
    );
    if (!contracts.length) {
      contentEl.createDiv({ text: "No matching contract templates." });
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

    new Setting(contentEl)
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

    new Setting(contentEl)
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

    this.renderTemplateInfo(contentEl, selectedResolvedTemplate);
    this.renderTemplateFields(contentEl, selectedTemplate, selectedResolvedTemplate.id);
    this.renderPreviewAndAction(contentEl, selectedResolvedTemplate);
  }

  private renderAppModeTabs(contentEl: HTMLElement): void {
    const tabs = contentEl.createDiv({ cls: "lifeos-action-mode-tabs" });
    for (const mode of ["simple", "advanced", "developer"] as AppActionMode[]) {
      const labels: Record<AppActionMode, string> = {
        simple: "普通",
        advanced: "高级",
        developer: "开发者"
      };
      const button = tabs.createEl("button", {
        cls: `lifeos-action-mode-tab${this.actionMode === mode ? " is-active" : ""}`,
        text: labels[mode],
        attr: { type: "button", "data-action-mode": mode }
      });
      button.addEventListener("click", () => {
        this.actionMode = mode;
        this.params = {};
        this.render();
      });
    }
  }

  private renderAppActionWizard(contentEl: HTMLElement): void {
    const actions = getDefaultAppActionTemplates().filter((action) => this.matchesAction(action));
    if (!actions.length) {
      contentEl.createDiv({ text: "No matching app actions." });
      return;
    }
    const categoryOrder = ["object", "record", "view", "developer"];
    actions.sort((left, right) => categoryOrder.indexOf(left.category) - categoryOrder.indexOf(right.category) || left.label.localeCompare(right.label, "zh-CN"));
    if (!this.selectedActionId || !actions.some((action) => action.id === this.selectedActionId)) {
      const preferred = this.selectedAppId ? actions.find((action) => action.appId === this.selectedAppId) : undefined;
      this.selectedActionId = preferred?.id ?? actions[0].id;
      this.params = {};
    }
    const selectedAction = actions.find((action) => action.id === this.selectedActionId) ?? actions[0];
    if (!selectedAction) return;
    const grouped = contentEl.createDiv({ cls: "lifeos-action-picker" });
    for (const action of actions) {
      const button = grouped.createEl("button", {
        cls: `lifeos-action-choice${action.id === selectedAction.id ? " is-selected" : ""}`,
        attr: { type: "button", "data-action-id": action.id }
      });
      button.createDiv({ cls: "lifeos-action-choice-label", text: action.label });
      button.createDiv({ cls: "lifeos-action-choice-desc", text: action.description });
      button.addEventListener("click", () => {
        this.selectedActionId = action.id;
        this.params = {};
        this.render();
      });
    }
    this.renderActionInfo(contentEl, selectedAction);
    this.renderActionFields(contentEl, selectedAction);
    this.renderActionButton(contentEl, selectedAction);
  }

  private renderAppTemplateAdvanced(contentEl: HTMLElement): void {
    const availableTemplates = this.plugin.runtime.appPackages.templates().filter((template) => this.matchesTemplate(template));
    if (!availableTemplates.length) {
      contentEl.createDiv({ text: "No matching app templates." });
      return;
    }
    const appIds = [...new Set(availableTemplates.map((template) => template.appId))];
    if (!this.selectedAppId || !appIds.includes(this.selectedAppId)) {
      this.selectedAppId = appIds[0] ?? "";
    }
    const appTemplates = availableTemplates.filter((template) => template.appId === this.selectedAppId);
    if (!this.selectedTemplateId || !appTemplates.some((template) => template.id === this.selectedTemplateId)) {
      this.selectedTemplateId = appTemplates[0]?.id ?? "";
      this.params = {};
    }
    const selectedTemplate = appTemplates.find((template) => template.id === this.selectedTemplateId) ?? appTemplates[0];
    if (!selectedTemplate) return;
    this.renderAppSelectors(contentEl, appIds, appTemplates, selectedTemplate);
    this.renderTemplateInfo(contentEl, selectedTemplate, this.actionMode === "developer");
    this.renderTemplateFields(contentEl, selectedTemplate, selectedTemplate.id);
    this.renderPreviewAndAction(contentEl, selectedTemplate);
  }

  private renderAppSelectors(contentEl: HTMLElement, appIds: string[], appTemplates: AppPackageTemplateRef[], selectedTemplate: AppPackageTemplateRef): void {
    new Setting(contentEl)
      .setName("App")
      .addDropdown((dropdown) => {
        for (const appId of appIds) {
          const app = this.plugin.runtime.appPackages.get(appId);
          dropdown.addOption(appId, app?.title ?? appId);
        }
        dropdown.setValue(this.selectedAppId);
        dropdown.onChange((value) => {
          this.selectedAppId = value;
          this.selectedTemplateId = "";
          this.params = {};
          this.render();
        });
      });

    new Setting(contentEl)
      .setName("Template")
      .addDropdown((dropdown) => {
        for (const template of appTemplates) dropdown.addOption(template.id, `${template.label} (${template.kind})`);
        dropdown.setValue(selectedTemplate.id);
        dropdown.onChange((value) => {
          this.selectedTemplateId = value;
          this.params = {};
          this.render();
        });
      });
  }

  private renderActionInfo(contentEl: HTMLElement, action: AppActionTemplate): void {
    const info = contentEl.createDiv({ cls: "lifeos-template-insert-info lifeos-action-info" });
    info.createDiv({ cls: "lifeos-template-insert-title", text: action.label });
    info.createDiv({ cls: "lifeos-template-insert-description", text: action.description });
  }

  private renderActionFields(contentEl: HTMLElement, action: AppActionTemplate): void {
    const currentDate = currentDateString();
    for (const field of action.fields) {
      if (this.params[field.key] === undefined) this.params[field.key] = defaultAppActionValue(field, currentDate);
    }
    if (this.params.preset === "yearly" && (this.params.days === "" || this.params.days === 30)) this.params.days = 365;
    if (this.params.preset === "monthly" && (this.params.days === "" || this.params.days === 365)) this.params.days = 30;
    for (const field of action.fields) {
      if (!isAppActionFieldVisible(field, this.params)) continue;
      this.renderActionField(contentEl, action, field);
    }
  }

  private renderActionField(contentEl: HTMLElement, action: AppActionTemplate, field: AppActionField): void {
    const current = this.params[field.key] ?? "";
    const setting = new Setting(contentEl).setName(field.label).setDesc(field.help ?? "");
    if (field.type === "select" && (field.options?.length ?? 0) > 0) {
      setting.addDropdown((dropdown) => {
        for (const option of field.options ?? []) dropdown.addOption(option.value, option.label);
        dropdown.setValue(String(current ?? field.options?.[0]?.value ?? ""));
        dropdown.onChange((value) => {
          this.params[field.key] = value;
          this.render();
        });
      });
      return;
    }
    if (field.type === "checkbox") {
      setting.addToggle((toggle) => {
        toggle.setValue(Boolean(current));
        toggle.onChange((value) => {
          this.params[field.key] = value;
          this.render();
        });
      });
      return;
    }
    setting.addText((text) => {
      text.setValue(String(current ?? ""));
      text.inputEl.type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
      text.onChange((value) => {
        this.params[field.key] = field.type === "number" ? Number(value) : value;
        if (action.fields.some((item) => item.visibleWhen?.[field.key] !== undefined)) this.render();
      });
    });
  }

  private renderActionButton(contentEl: HTMLElement, action: AppActionTemplate): void {
    new Setting(contentEl)
      .addButton((button) => button
        .setButtonText(action.target === "new-note" ? "创建" : "插入")
        .setCta()
        .onClick(async () => {
          await this.plugin.insertRenderedAppAction(action.id, this.params);
          this.close();
        }));
  }

  private renderTemplateFields(contentEl: HTMLElement, template: TemplateInsertSpec, templateId: string): void {
    for (const field of template.fields ?? []) {
      const current = this.params[field.name] ?? defaultModalFieldValue(field.default);
      this.params[field.name] = current;
      const setting = new Setting(contentEl).setName(field.label).setDesc(field.description ?? "");
      if (field.type === "select" && (field.options?.length ?? 0) > 0) {
        setting.addDropdown((dropdown) => {
          for (const option of field.options ?? []) dropdown.addOption(option, option);
          const initial = String(current ?? field.default ?? field.options?.[0] ?? "");
          dropdown.setValue(initial);
          this.params[field.name] = initial;
          dropdown.onChange((value) => {
            this.params[field.name] = value;
            this.updatePreview(templateId);
          });
        });
        continue;
      }
      if (field.type === "boolean") {
        setting.addToggle((toggle) => {
          const initial = Boolean(current);
          toggle.setValue(initial);
          this.params[field.name] = initial;
          toggle.onChange((value) => {
            this.params[field.name] = value;
            this.updatePreview(templateId);
          });
        });
        continue;
      }
      setting.addText((text) => {
        text.setValue(String(current ?? ""));
        text.inputEl.type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
        text.onChange((value) => {
          this.params[field.name] = field.type === "number" ? Number(value) : value;
          this.updatePreview(templateId);
        });
      });
    }
  }

  private renderTemplateInfo(contentEl: HTMLElement, template: TemplateInsertSpec, showDeveloperMeta = true): void {
    const info = contentEl.createDiv({ cls: "lifeos-template-insert-info" });
    info.createDiv({ cls: "lifeos-template-insert-title", text: template.label });
    const metaBits = showDeveloperMeta ? [template.appTitle, template.contractLabel, template.kind, template.id].filter(Boolean) : [template.appTitle].filter(Boolean);
    if (metaBits.length) {
      info.createDiv({ cls: "lifeos-template-insert-meta", text: metaBits.join(" · ") });
    }
    info.createDiv({ cls: "lifeos-template-insert-description", text: template.description });
  }

  private renderPreviewAndAction(contentEl: HTMLElement, template: TemplateInsertSpec): void {
    const preview = contentEl.createEl("pre", { cls: "lifeos-contract-template-preview" });
    preview.setAttribute("data-preview", "1");
    void this.updatePreview(template.id);

    new Setting(contentEl)
      .addButton((button) => button
        .setButtonText(template.target === "new-note" || this.target === "new-note" ? "Create" : "Insert")
        .setCta()
        .onClick(async () => {
          await this.plugin.insertRenderedContractTemplate(template.id, this.params, this.target);
          this.close();
        }));
  }

  private matchesTemplate(template: { kind: string; target: string }): boolean {
    if (this.kind && template.kind !== this.kind) return false;
    if (this.target === "new-note") return template.target === "new-note";
    if (this.target === "editor") return template.target === "editor";
    if (this.target === "clipboard") return template.target === "clipboard";
    return true;
  }

  private matchesAction(action: AppActionTemplate): boolean {
    if (this.kind === "object" && action.category !== "object") return false;
    if (this.kind === "view" && action.category !== "view") return false;
    if (this.kind === "atom" && action.category !== "record") return false;
    if (this.target && action.target !== this.target) return false;
    return true;
  }

  private async updatePreview(templateId: string): Promise<void> {
    const preview = this.contentEl.querySelector("[data-preview='1']");
    if (!preview) return;
    try {
      preview.textContent = await this.plugin.runtime.applicationContracts.renderTemplate(templateId, this.params, {
        currentPath: this.plugin.app.workspace.getActiveFile()?.path
      });
    } catch (error) {
      preview.textContent = error instanceof Error ? error.message : String(error);
    }
  }
}

function resolvedTemplate(contractId: string, template: { id: string; label: string; description: string; kind: string; target: "editor" | "new-note" | "clipboard"; fields?: ContractTemplateField[]; preview?: string }): TemplateInsertSpec {
  return {
    ...template,
    id: `${contractId}:${template.id}`,
    kind: template.kind
  };
}

function defaultModalFieldValue(value: unknown): unknown {
  if (value === "{{today}}") {
    return currentDateString();
  }
  return value ?? "";
}

function currentDateString(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
