import type { PrismBuilderPane } from "./prism-builder-pane-scroll-state";

export interface PrismBuilderPaneShellSpec {
  title: string;
  sourceLabel: string;
  dirty: boolean;
  pane: PrismBuilderPane;
  onPaneChange(pane: PrismBuilderPane): void;
  renderSemanticSummary(container: HTMLElement): void;
  renderConfig(container: HTMLElement): void;
}

export interface PrismBuilderPaneShellHosts {
  facetsHost: HTMLElement;
  previewMetaHost: HTMLElement;
  previewHost: HTMLElement;
  sourceHost: HTMLElement;
}

export function renderPrismBuilderPaneShell(
  contentEl: HTMLElement,
  spec: PrismBuilderPaneShellSpec
): PrismBuilderPaneShellHosts {
  const header = contentEl.createDiv({ cls: "atom-prism-builder-header" });
  header.createEl("h2", { text: spec.title });
  const status = header.createDiv({ cls: "atom-prism-builder-schema" });
  status.createEl("span", { text: "prism@1" });
  status.createEl("span", { text: ` · ${spec.sourceLabel}${spec.dirty ? "（已修改）" : ""}` });

  const mobileTabs = contentEl.createDiv({ cls: "atom-prism-builder-mobile-tabs" });
  renderPaneButton(mobileTabs, "config", "配置", spec);
  renderPaneButton(mobileTabs, "preview", "预览", spec);
  spec.renderSemanticSummary(contentEl);

  const layout = contentEl.createDiv({ cls: `atom-prism-builder-layout is-${spec.pane}` });
  const config = layout.createDiv({ cls: "atom-prism-builder-config" });
  const preview = layout.createDiv({ cls: "atom-prism-builder-preview" });

  spec.renderConfig(config);
  const facetsHost = config.createDiv({ cls: "atom-prism-builder-facet-options" });

  preview.createDiv({ cls: "atom-prism-builder-section-title", text: "结果预览" });
  const previewMetaHost = preview.createDiv({ cls: "atom-prism-builder-preview-meta" });
  const previewHost = preview.createDiv({ cls: "atom-prism-builder-result" });
  const details = preview.createEl("details", { cls: "atom-prism-builder-source" });
  details.createEl("summary", { text: "Markdown" });
  const sourceHost = details.createEl("pre");

  return {
    facetsHost,
    previewMetaHost,
    previewHost,
    sourceHost
  };
}

function renderPaneButton(
  container: HTMLElement,
  pane: PrismBuilderPane,
  label: string,
  spec: PrismBuilderPaneShellSpec
): void {
  const button = container.createEl("button", {
    cls: `atom-prism-builder-pane-button${spec.pane === pane ? " is-active" : ""}`,
    text: label,
    attr: { type: "button" }
  });
  button.addEventListener("click", () => spec.onPaneChange(pane));
}
