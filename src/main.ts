import { MarkdownView, Notice, Plugin } from "obsidian";
import { isDirectCreateAction } from "./apps/app-action-workflow";
import { currentDateString } from "./apps/template-constants";
import { createAtomExtensionAPI, type AtomExtensionAPI } from "./api";
import { AtomRuntime } from "./core/AtomRuntime";
import { registerCodeBlockProcessors } from "./plugin/code-block-processors";
import { registerPluginCommands } from "./plugin/commands";
import { loadConfiguredExternalAppPackages } from "./plugin/external-app-packages";
import { runSelfHealingMigration } from "./plugin/migration";
import { makeVaultIndexId, normalizeSettings } from "./plugin/settings-state";
import { TemplateInsertModal } from "./plugin/template-insert-modal";
import {
  CONTRACT_EXPLORER_VIEW_TYPE,
  DIAGNOSTICS_VIEW_TYPE,
  registerWorkspaceViews
} from "./plugin/workspace-views";
import { DEFAULT_SETTINGS } from "./settings/defaults";
import { AtomSettingTab } from "./settings/SettingsTab";
import type { LifeOSSettings } from "./settings/types";
import { type LifeOSViewExtension, type LifeOSViewExtensionOptions } from "./view/view-registry";

export default class AtomPlugin extends Plugin {
  settings: LifeOSSettings = DEFAULT_SETTINGS;
  runtime!: AtomRuntime;
  contractExplorerFocusAppId: string | null = null;

  async onload(): Promise<void> {
    await runSelfHealingMigration(this.app.vault.adapter);
    await this.loadSettings();
    this.addSettingTab(new AtomSettingTab(this.app, this));
    this.runtime = new AtomRuntime(this.app, this.settings);
    await this.loadExternalAppPackages();
    registerWorkspaceViews(this);
    registerPluginCommands(this);
    registerCodeBlockProcessors(this);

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
      this.settings.vaultIndexId = makeVaultIndexId(this.app.vault.getName());
      await this.saveSettings();
    } else if (JSON.stringify(loaded) !== JSON.stringify(this.settings)) {
      await this.saveSettings();
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  async loadExternalAppPackages(): Promise<void> {
    await loadConfiguredExternalAppPackages(this);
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

  async insertRenderedContractTemplate(
    templateId: string,
    params: Record<string, unknown>,
    targetOverride?: "editor" | "new-note" | "clipboard"
  ): Promise<void> {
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
}
