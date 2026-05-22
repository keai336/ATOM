import { ItemView, MarkdownView, Modal, Notice, Plugin, Setting, WorkspaceLeaf } from "obsidian";
import { loadExternalAppPackages } from "./apps/external-loader";
import {
  defaultAppActionValue,
  findAppActionTemplate,
  getDefaultAppActionTemplates,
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
  isDirectCreateActionId,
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
    const directCreate = actionId ? isDirectCreateActionId(actionId) : false;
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

interface QuickActionItem {
  id: string;
  type: "app-action" | "custom";
  label: string;
  description: string;
  kindBadge: string;
}

interface QuickActionAppGroup {
  appId: string;
  title: string;
  icon: string;
  items: QuickActionItem[];
}

const CREATE_GROUPS: QuickActionAppGroup[] = [
  {
    appId: "finance",
    title: "💰 账务中心",
    icon: "💰",
    items: [
      {
        id: "wallet.create",
        type: "custom",
        label: "新建钱包",
        kindBadge: "新建页面",
        description: "在库中新建一个钱包配置实体（如信用卡、现金账户），设定初始余额与强还款日约定规则。"
      }
    ]
  },
  {
    appId: "person",
    title: "👤 人物与关系",
    icon: "👤",
    items: [
      {
        id: "person.create",
        type: "custom",
        label: "新建人物",
        kindBadge: "新建页面",
        description: "创建一位人物的配置实体页，设定其生日（支持农历/公历换算）、重要度以及级联活动关系。"
      }
    ]
  },
  {
    appId: "project",
    title: "📦 项目管理",
    icon: "📦",
    items: [
      {
        id: "project.create",
        type: "custom",
        label: "新建项目",
        kindBadge: "新建页面",
        description: "创建一个项目的配置实体页，设定项目状态、宏观目标愿景、项目预算以及跟踪其实时进度。"
      }
    ]
  },
  {
    appId: "contract",
    title: "🧭 契约系统",
    icon: "🧭",
    items: [
      {
        id: "contract-object",
        type: "custom",
        label: "创建契约对象页",
        kindBadge: "新建页面",
        description: "新建一个原子或契约的实体文件页，开始享受级联契约约约定强配置语义约束。"
      }
    ]
  }
];

const INSERT_GROUPS: QuickActionAppGroup[] = [
  {
    appId: "finance",
    title: "💰 账务中心",
    icon: "💰",
    items: [
      {
        id: "wallet.bill",
        type: "app-action",
        label: "记一笔账",
        kindBadge: "插入事实",
        description: "在当前日记或文件的光标位置记录一条原子化的单笔交易事实流（BILL）。"
      },
      {
        id: "living-cost.record",
        type: "app-action",
        label: "记录订阅与生活成本",
        kindBadge: "插入事实",
        description: "插入带有使用周期与天数限制的生活成本订阅账目，免去手写复杂的 LIFE 约束。"
      },
      {
        id: "living-cost.view",
        type: "app-action",
        label: "插入生活成本视图",
        kindBadge: "插入视图",
        description: "在当前文件光标位置插入一个 living-cost 视图代码块，直观展示日常与订阅的收支走势。"
      }
    ]
  },
  {
    appId: "activity",
    title: "📅 日记与活动",
    icon: "📅",
    items: [
      {
        id: "activity.event",
        type: "app-action",
        label: "记录单次事件",
        kindBadge: "插入事实",
        description: "在当前文件插入单次事件的原子数据，支持专注时间以及心情指数的追踪。"
      },
      {
        id: "activity.diary-profile",
        type: "app-action",
        label: "插入日记画像视图",
        kindBadge: "插入视图",
        description: "在当前日记或文章中插入包含任务完成、收支流动与事件统计的动态看板视图。"
      }
    ]
  },
  {
    appId: "contract",
    title: "🧭 契约系统",
    icon: "🧭",
    items: [
      {
        id: "insert-contract-template",
        type: "custom",
        label: "插入契约模板",
        kindBadge: "插入模板",
        description: "在光标处插入原子或契约的底层规范元数据声明与 Markdown 结构占位符。"
      },
      {
        id: "insert-contract-view",
        type: "custom",
        label: "插入共享系统视图",
        kindBadge: "插入视图",
        description: "在光标处插入原子或契约的财务大盘、汇总趋势等共享式系统 atom-view 看板块。"
      }
    ]
  }
];

class TemplateInsertModal extends Modal {
  private selectedAppId = "";
  private selectedContractId = "";
  private selectedTemplateId = "";
  private selectedActionId = "";
  private actionMode: AppActionMode = "simple";
  private params: Record<string, unknown> = {};
  private selectedWizardAppId = "";
  private selectedInsertCategory: "fact" | "view" | "" = "";

  constructor(
    private readonly plugin: AtomPlugin,
    private mode: TemplateInsertMode,
    private target?: "editor" | "new-note" | "clipboard",
    private kind?: "atom" | "object" | "view" | "example" | "migration",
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

  private renderWizard(contentEl: HTMLElement): void {
    contentEl.empty();
    const isCreate = this.target === "new-note";
    const flow = contentEl.createDiv({ cls: "atom-template-insert-flow" });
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
    if (flowPlan.backLabel) {
      const backBtn = titleRow.createEl("button", {
        cls: "atom-quick-action-back-btn atom-template-insert-back-btn",
        text: flowPlan.backLabel,
        attr: { type: "button" }
      });
      backBtn.addEventListener("click", () => {
        if (isCreate) {
          this.selectedContractId = "";
          this.selectedTemplateId = "";
          this.selectedActionId = "";
          this.selectedAppId = "";
          this.selectedInsertCategory = "";
          this.mode = "app";
        } else {
          this.selectedContractId = "";
          this.selectedTemplateId = "";
          this.selectedInsertCategory = "";
          this.selectedActionId = "";
          this.selectedAppId = "";
          this.mode = "app";
        }
        this.params = {};
        this.render();
      });
    }

    if (isCreate) {
      const section = flow.createDiv({ cls: "atom-template-insert-section" });
      section.createDiv({ cls: "atom-template-insert-section-title", text: "选择创建类型" });
      section.createDiv({ cls: "atom-template-insert-section-desc", text: "先选对象类型，再进入参数填写与预览确认。" });
      const grid = section.createDiv({ cls: "atom-quick-action-actions-grid" });

      const createActions = getDefaultAppActionTemplates().filter((action) => action.category === "object" && action.target === "new-note");
      const appIcons: Record<string, string> = {
        wallet: "钱包",
        person: "人物",
        project: "项目",
        task: "任务"
      };

      createActions.forEach((action) => {
        const card = grid.createDiv({ cls: "atom-quick-action-card" });

        const cardHeader = card.createDiv({ cls: "atom-quick-action-card-header" });
        const appLabel = appIcons[action.appId] || action.appId;
        cardHeader.createDiv({ cls: "atom-quick-action-card-title", text: action.label });

        cardHeader.createDiv({
          cls: "atom-quick-action-card-badge is-cyan",
          text: appLabel
        });

        card.createDiv({ cls: "atom-quick-action-card-desc", text: action.description });

        card.addEventListener("click", () => {
          this.mode = "app";
          this.selectedActionId = action.id;
          this.selectedAppId = action.appId;
          this.selectedContractId = "";
          this.selectedTemplateId = "";
          this.selectedInsertCategory = "";
          this.params = {};
          this.render();
        });
      });
    } else {
      const section = flow.createDiv({ cls: "atom-template-insert-section" });
      section.createDiv({ cls: "atom-template-insert-section-title", text: "选择插入类型" });
      section.createDiv({ cls: "atom-template-insert-section-desc", text: "先选事实或视图，再继续选择动作、模板和字段。" });
      const grid = section.createDiv({ cls: "atom-quick-action-actions-grid" });

      const wizardItems = [
        {
          id: "fact",
          label: "原子事实",
          badge: "数据插入",
          badgeColor: "green",
          description: "向库中录入记一笔账、记录订阅或事件等具体契约原子数据，或在当前光标位置插入原子契约元数据定义声明。"
        },
        {
          id: "view",
          label: "共享视图",
          badge: "视图插入",
          badgeColor: "orange",
          description: "在当前日记或文件光标位置插入生活成本分析趋势图、日记画像大盘或财务大盘等动态 atom-view 看板块。"
        }
      ];

      wizardItems.forEach((item) => {
        const card = grid.createDiv({ cls: "atom-quick-action-card" });

        const cardHeader = card.createDiv({ cls: "atom-quick-action-card-header" });
        cardHeader.createDiv({ cls: "atom-quick-action-card-title", text: item.label });

        cardHeader.createDiv({
          cls: `atom-quick-action-card-badge is-${item.badgeColor}`,
          text: item.badge
        });

        card.createDiv({ cls: "atom-quick-action-card-desc", text: item.description });

        card.addEventListener("click", () => {
          this.selectedInsertCategory = item.id as "fact" | "view";
          this.selectedActionId = "";
          this.selectedContractId = "";
          this.selectedTemplateId = "";
          this.params = {};
          this.render();
        });
      });
    }
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    const isCreate = this.target === "new-note";
    const flow = contentEl.createDiv({ cls: "atom-template-insert-flow" });

    if (isCreate && !this.selectedContractId && !(this.mode === "app" && this.selectedActionId)) {
      this.renderWizard(flow);
      return;
    }

    if (!isCreate && !this.selectedInsertCategory) {
      this.renderWizard(flow);
      return;
    }

    if (!isCreate && this.selectedInsertCategory && !this.selectedActionId) {
      if (this.selectedInsertCategory === "fact") {
        this.selectedActionId = "wallet.bill";
        this.mode = "app";
      } else {
        this.selectedActionId = "living-cost.view";
        this.mode = "app";
      }
      this.params = {};
    }

    if (this.mode === "app" && !this.selectedActionId) {
      this.renderWizard(flow);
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

    const directCreateSelected = isCreate && this.selectedActionId && isDirectCreateActionId(this.selectedActionId);
    if (directCreateSelected) {
      const action = findAppActionTemplate(this.selectedActionId);
      if (!action) {
        flow.createDiv({ text: "没有匹配的动作。" });
        return;
      }
      this.selectedAppId = action.appId;
      this.renderAppModeTabs(flow);
      this.renderDirectActionFlow(flow, action);
      return;
    }

    if (!isCreate && this.selectedInsertCategory) {
      this.renderAppModeTabs(flow);
      if (this.actionMode === "simple") {
        this.renderUnifiedInsertWizard(flow);
      } else {
        this.renderAppTemplateAdvanced(flow);
      }
      return;
    }

    if (this.mode === "app") {
      this.renderAppModeTabs(flow);
      if (this.actionMode === "simple") {
        this.renderAppActionWizard(flow);
      } else {
        this.renderAppTemplateAdvanced(flow);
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

    this.renderTemplateInfo(flow, selectedResolvedTemplate, this.actionMode === "developer");
    this.renderTemplateFields(flow, selectedTemplate, selectedResolvedTemplate.id);
    this.renderPreviewAndAction(flow, selectedResolvedTemplate);
  }

  private renderUnifiedInsertWizard(contentEl: HTMLElement): void {
    interface VirtualActionItem {
      id: string;
      label: string;
      description: string;
      isVirtual: boolean;
    }

    const items: VirtualActionItem[] = [];
    const category = this.selectedInsertCategory || "fact";
    for (const action of getDefaultAppActionTemplates().filter((item) => actionMatchesInsertCategory(item, category) && item.target === "editor")) {
      items.push({ id: action.id, label: action.label, description: action.description, isVirtual: false });
    }
    if (this.selectedInsertCategory === "fact") {
      items.push({ id: "insert-contract-template", label: "插入契约模板", description: "在光标处插入原子或契约的底层规范元数据声明与 Markdown 结构占位符。", isVirtual: true });
    } else {
      items.push({ id: "insert-contract-view", label: "插入共享系统视图", description: "在光标处插入原子或契约的财务大盘、汇总趋势等共享式系统 atom-view 看板块。", isVirtual: true });
    }

    if (!this.selectedActionId || !items.some((item) => item.id === this.selectedActionId)) {
      this.selectedActionId = items[0]?.id ?? "";
      this.params = {};
    }
    const selectedItem = items.find((item) => item.id === this.selectedActionId) ?? items[0];
    if (!selectedItem) return;

    const chooser = contentEl.createDiv({ cls: "atom-template-insert-section" });
    chooser.createDiv({ cls: "atom-template-insert-section-title", text: "动作选择" });
    chooser.createDiv({ cls: "atom-template-insert-section-desc", text: "先选插入动作，再继续查看摘要、填写参数和预览。" });
    const grouped = chooser.createDiv({ cls: "atom-action-picker" });
    for (const item of items) {
      const button = grouped.createEl("button", {
        cls: `atom-action-choice${item.id === selectedItem.id ? " is-selected" : ""}`,
        attr: { type: "button", "data-action-id": item.id }
      });
      button.createDiv({ cls: "atom-action-choice-label", text: item.label });
      button.createDiv({ cls: "atom-action-choice-desc", text: item.description });
      button.addEventListener("click", () => {
        this.selectedActionId = item.id;
        this.params = {};
        if (item.id === "insert-contract-template") {
          this.mode = "contract";
          this.kind = "atom";
          this.selectedContractId = "";
          this.selectedTemplateId = "";
        } else if (item.id === "insert-contract-view") {
          this.mode = "contract";
          this.kind = "view";
          this.selectedContractId = "";
          this.selectedTemplateId = "";
        } else {
          this.mode = "app";
        }
        this.render();
      });
    }

    if (selectedItem.isVirtual) {
      const contracts = this.plugin.runtime.applicationContracts.list().filter((contract) =>
        contract.templates.some((template) => this.matchesTemplate(template))
      );
      if (!contracts.length) {
        contentEl.createDiv({ text: "没有匹配的契约模板。" });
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

      const selectorSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      selectorSection.createDiv({ cls: "atom-template-insert-section-title", text: "模板选择" });
      selectorSection.createDiv({ cls: "atom-template-insert-section-desc", text: "先确认所属契约和模板，再继续填写字段与预览。" });

      new Setting(selectorSection)
        .setName("Contract (所属契约)")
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

      new Setting(selectorSection)
        .setName("Template (选择模板/大盘)")
        .addDropdown((dropdown) => {
          for (const template of templates) dropdown.addOption(template.id, `${template.label} (${template.kind})`);
          dropdown.setValue(selectedTemplate.id);
          dropdown.onChange((value) => {
            this.selectedTemplateId = value;
            this.params = {};
            this.render();
          });
        });

      const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "模板摘要" });
      this.renderTemplateInfo(summarySection, selectedResolvedTemplate, this.actionMode === "developer");

      const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
      this.renderTemplateFields(fieldsSection, selectedTemplate, selectedResolvedTemplate.id);

      const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
      this.renderPreviewAndAction(previewSection, selectedResolvedTemplate);
    } else {
      const actions = getDefaultAppActionTemplates().filter((action) => this.matchesAction(action));
      const selectedAction = actions.find((action) => action.id === selectedItem.id);
      if (!selectedAction) return;

      const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "动作摘要" });
      this.renderActionInfo(summarySection, selectedAction);

      const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
      this.renderActionFields(fieldsSection, selectedAction);

      const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
      previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
      this.renderActionPreviewAndButton(previewSection, selectedAction);
    }
  }

  private renderAppModeTabs(contentEl: HTMLElement): void {
    const tabs = contentEl.createDiv({ cls: "atom-action-mode-tabs" });
    for (const mode of ["simple", "advanced", "developer"] as AppActionMode[]) {
      const labels: Record<AppActionMode, string> = {
        simple: "普通",
        advanced: "高级",
        developer: "开发者"
      };
      const button = tabs.createEl("button", {
        cls: `atom-action-mode-tab${this.actionMode === mode ? " is-active" : ""}`,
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
      contentEl.createDiv({ text: "没有匹配的动作。" });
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
    const chooser = contentEl.createDiv({ cls: "atom-template-insert-section" });
    chooser.createDiv({ cls: "atom-template-insert-section-title", text: "动作选择" });
    chooser.createDiv({ cls: "atom-template-insert-section-desc", text: "选择一个动作后，摘要、字段和预览会按顺序展开。" });
    const grouped = chooser.createDiv({ cls: "atom-action-picker" });
    for (const action of actions) {
      const button = grouped.createEl("button", {
        cls: `atom-action-choice${action.id === selectedAction.id ? " is-selected" : ""}`,
        attr: { type: "button", "data-action-id": action.id }
      });
      button.createDiv({ cls: "atom-action-choice-label", text: action.label });
      button.createDiv({ cls: "atom-action-choice-desc", text: action.description });
      button.addEventListener("click", () => {
        this.selectedActionId = action.id;
        this.params = {};
        this.render();
      });
    }
    const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "动作摘要" });
    this.renderActionInfo(summarySection, selectedAction);

    const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
    this.renderActionFields(fieldsSection, selectedAction);

    const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
    this.renderActionPreviewAndButton(previewSection, selectedAction);
  }

  private renderDirectActionFlow(contentEl: HTMLElement, action: AppActionTemplate): void {
    const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "动作摘要" });
    this.renderActionInfo(summarySection, action);

    const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
    this.renderActionFields(fieldsSection, action);

    const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
    this.renderActionPreviewAndButton(previewSection, action);
  }

  private renderAppTemplateAdvanced(contentEl: HTMLElement): void {
    const availableTemplates = this.plugin.runtime.appPackages.templates().filter((template) => this.matchesTemplate(template));
    if (!availableTemplates.length) {
      contentEl.createDiv({ text: "没有匹配的应用模板。" });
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
    const selectorSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    selectorSection.createDiv({ cls: "atom-template-insert-section-title", text: "应用模板选择" });
    selectorSection.createDiv({ cls: "atom-template-insert-section-desc", text: "开发者模式下可直接切换应用和模板，再逐步填写参数。" });
    this.renderAppSelectors(selectorSection, appIds, appTemplates, selectedTemplate);

    const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "模板摘要" });
    this.renderTemplateInfo(summarySection, selectedTemplate, this.actionMode === "developer");

    const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
    this.renderTemplateFields(fieldsSection, selectedTemplate, selectedTemplate.id);

    const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
    this.renderPreviewAndAction(previewSection, selectedTemplate);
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
    const summary = summarizeAppActionWorkflow(action, this.actionMode === "developer");
    const info = contentEl.createDiv({ cls: "atom-template-insert-info atom-action-info" });
    info.createDiv({ cls: "atom-template-insert-title", text: action.label });
    const meta = info.createDiv({ cls: "atom-action-execution-summary" });
    this.renderActionSummaryItem(meta, "动作类型", summary.categoryLabel);
    this.renderActionSummaryItem(meta, "写入位置", summary.targetLabel);
    this.renderActionSummaryItem(meta, "模板来源", summary.templateLabel);
    info.createDiv({ cls: "atom-template-insert-description", text: action.description });
    this.renderActionEndpointInfo(info, "输入", action.inputs, this.actionMode === "developer");
    this.renderActionEndpointInfo(info, "输出", action.outputs, this.actionMode === "developer");
    if (action.impactPath?.length) {
      const path = info.createDiv({ cls: "atom-action-impact-path" });
      path.createDiv({ cls: "atom-action-impact-title", text: "影响路径" });
      for (const item of action.impactPath) path.createDiv({ cls: "atom-action-impact-step", text: item });
    }
  }

  private renderActionSummaryItem(container: HTMLElement, label: string, value: string): void {
    const item = container.createDiv({ cls: "atom-action-summary-item" });
    item.createDiv({ cls: "atom-action-summary-label", text: label });
    item.createDiv({ cls: "atom-action-summary-value", text: value });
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
        else this.updateActionPreview(action);
      });
    });
  }

  private renderActionPreviewAndButton(contentEl: HTMLElement, action: AppActionTemplate): void {
    const details = contentEl.createEl("details", { cls: "atom-preview-source-details atom-action-preview-details" });
    details.setAttribute("open", "true");
    details.createEl("summary", { text: "预览将写入的 Markdown" });
    const preview = details.createEl("pre", { cls: "atom-contract-template-preview" });
    preview.setAttribute("data-action-preview", action.id);
    this.updateActionPreview(action);
    new Setting(contentEl)
      .addButton((button) => button
        .setButtonText(action.target === "new-note" ? "创建页面" : "插入到当前光标")
        .setCta()
        .onClick(async () => {
          await this.plugin.insertRenderedAppAction(action.id, this.params);
          this.close();
        }));
  }

  private renderActionEndpointInfo(container: HTMLElement, title: string, endpoints?: AppActionEndpoint[], includeDeveloperMeta = false): void {
    if (!endpoints?.length) return;
    const section = container.createDiv({ cls: "atom-action-endpoint-section" });
    section.createDiv({ cls: "atom-action-endpoint-title", text: title });
    const list = section.createDiv({ cls: "atom-action-endpoint-list" });
    for (const endpoint of endpoints) {
      list.createDiv({
        cls: `atom-action-endpoint-item kind-${endpoint.kind}`,
        text: appActionEndpointLabel(endpoint, includeDeveloperMeta)
      });
    }
  }

  private updateActionPreview(action: AppActionTemplate): void {
    const preview = this.contentEl.querySelector(`[data-action-preview='${action.id}']`);
    if (!preview) return;
    try {
      const today = currentDateString();
      preview.textContent = action.render(this.params, {
        currentDate: today,
        currentPath: this.plugin.app.workspace.getActiveFile()?.path
      });
    } catch (error) {
      preview.textContent = error instanceof Error ? error.message : String(error);
    }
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
    const info = contentEl.createDiv({ cls: "atom-template-insert-info" });
    info.createDiv({ cls: "atom-template-insert-title", text: template.label });
    const publicMeta = [template.appTitle].filter(Boolean);
    if (publicMeta.length) {
      info.createDiv({ cls: "atom-template-insert-meta", text: publicMeta.join(" · ") });
    }
    if (showDeveloperMeta) {
      const details = info.createEl("details", { cls: "atom-template-insert-developer" });
      details.createEl("summary", { text: "开发者信息" });
      const metaBits = [template.contractLabel, template.kind, template.id].filter(Boolean);
      if (metaBits.length) {
        details.createDiv({ cls: "atom-template-insert-meta", text: metaBits.join(" · ") });
      }
    }
    info.createDiv({ cls: "atom-template-insert-description", text: template.description });
  }

  private renderPreviewAndAction(contentEl: HTMLElement, template: TemplateInsertSpec): void {
    const cardContainer = contentEl.createDiv({ cls: "atom-card-simulator-container" });
    const card = cardContainer.createDiv({ cls: "atom-card-simulator" });
    
    // 渐变底色根据 template.id 哈希出不同的渐变色！
    const colors = getGradientForTemplate(template.id);
    card.style.background = `linear-gradient(135deg, ${colors.from}, ${colors.to})`;
    
    const cardHeader = card.createDiv({ cls: "atom-card-simulator-header" });
    cardHeader.createDiv({ cls: "atom-card-simulator-brand", text: "atom capability" });
    cardHeader.createDiv({ cls: "atom-card-simulator-type", text: template.kind.toUpperCase() });
    
    card.createDiv({ cls: "atom-card-simulator-title", text: template.label });
    
    // 根据 params 渲染动态卡面指标
    card.createDiv({ cls: "atom-card-simulator-body" });
    
    const details = contentEl.createEl("details", { cls: "atom-preview-source-details" });
    details.createEl("summary", { text: "查看原始 Markdown" });
    const preview = details.createEl("pre", { cls: "atom-contract-template-preview atom-contract-template-preview" });
    preview.setAttribute("data-preview", "1");
    
    void this.updatePreview(template.id);

    new Setting(contentEl)
      .addButton((button) => button
        .setButtonText(template.target === "new-note" || this.target === "new-note" ? "创建页面" : "插入到当前光标")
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
      const markdown = await this.plugin.runtime.applicationContracts.renderTemplate(templateId, this.params, {
        currentPath: this.plugin.app.workspace.getActiveFile()?.path
      });
      preview.textContent = markdown;
      
      const cardBody = this.contentEl.querySelector(".atom-card-simulator-body");
      if (cardBody) {
        cardBody.empty();
        
        const fields = Object.entries(this.params);
        if (fields.length > 0) {
          const statsGrid = cardBody.createDiv({ cls: "atom-card-simulator-stats" });
          for (const [k, v] of fields) {
            if (k === "preset" || k === "target" || !v) continue;
            const stat = statsGrid.createDiv({ cls: "atom-card-simulator-stat" });
            stat.createDiv({ cls: "atom-card-simulator-stat-label", text: translateFieldKey(k) });
            stat.createDiv({ cls: "atom-card-simulator-stat-value", text: String(v) });
          }
        } else {
          cardBody.createDiv({ cls: "atom-card-simulator-fallback", text: "无参数配置" });
        }
      }
    } catch (error) {
      preview.textContent = error instanceof Error ? error.message : String(error);
    }
  }
}

function getGradientForTemplate(id: string): { from: string; to: string } {
  if (id.includes("wallet")) return { from: "hsl(215, 60%, 48%)", to: "hsl(260, 65%, 45%)" }; // 极客深蓝
  if (id.includes("living") || id.includes("finance")) return { from: "hsl(140, 55%, 38%)", to: "hsl(170, 60%, 35%)" }; // 祖母绿
  if (id.includes("diary") || id.includes("person")) return { from: "hsl(340, 65%, 48%)", to: "hsl(15, 75%, 50%)" }; // 火珊瑚渐变
  return { from: "hsl(280, 50%, 45%)", to: "hsl(320, 55%, 45%)" }; // 经典洋红
}

function translateFieldKey(key: string): string {
  const dict: Record<string, string> = {
    initialBalance: "初始余额",
    name: "卡片名称",
    owner: "持有人",
    days: "持续天数",
    limit: "额度上限",
    tag: "归属标签",
    category: "交易类别",
    description: "描述信息",
    currency: "货币类型",
    expectedCost: "预期开销",
    target: "目标路径"
  };
  return dict[key] ?? key;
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
