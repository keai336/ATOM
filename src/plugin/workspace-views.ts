import { ItemView, WorkspaceLeaf } from "obsidian";
import type AtomPlugin from "../main";

export const DIAGNOSTICS_VIEW_TYPE = "atom-index-diagnostics";
export const CONTRACT_EXPLORER_VIEW_TYPE = "atom-contract-explorer";

export function registerWorkspaceViews(plugin: AtomPlugin): void {
  plugin.registerView(DIAGNOSTICS_VIEW_TYPE, (leaf) => new DiagnosticsView(leaf, plugin));
  plugin.registerView(CONTRACT_EXPLORER_VIEW_TYPE, (leaf) => new ContractExplorerView(leaf, plugin));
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
      store: this.plugin.runtime.store,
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
      store: this.plugin.runtime.store,
      focusAppId: this.plugin.contractExplorerFocusAppId ?? undefined,
      refreshCurrentFile: () => this.plugin.runtime.ensureFresh("contract-explorer")
    });
  }
}
