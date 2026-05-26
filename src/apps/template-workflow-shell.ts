import type { TemplateInsertFlowPlan, TemplateInsertFlowSection } from "./app-action-workflow";

export type TemplateWorkflowPane = "selection" | "work";

export interface TemplateWorkflowShellSpec {
  plan: TemplateInsertFlowPlan;
  subtitle?: string;
  pane: TemplateWorkflowPane;
  hasWork: boolean;
  backLabel?: string;
  onBack?: () => void;
  onPaneChange?: (pane: TemplateWorkflowPane) => void;
}

export interface TemplateWorkflowShellHosts {
  root: HTMLElement;
  toolbar: HTMLElement;
  selection: HTMLElement;
  work: HTMLElement;
}

export function renderTemplateWorkflowShell(
  contentEl: HTMLElement,
  spec: TemplateWorkflowShellSpec
): TemplateWorkflowShellHosts {
  const stateClass = spec.hasWork ? `has-work is-${spec.pane}` : "is-entry is-selection";
  const root = contentEl.createDiv({
    cls: `atom-template-insert-flow atom-workflow-shell ${stateClass}`
  });
  const header = root.createDiv({ cls: "atom-template-insert-header" });
  const titleRow = header.createDiv({ cls: "atom-template-insert-title-row" });
  titleRow.createEl("h2", { text: spec.plan.title });
  if (spec.backLabel && spec.onBack) {
    const back = titleRow.createEl("button", {
      cls: "atom-quick-action-back-btn atom-template-insert-back-btn",
      text: spec.backLabel,
      attr: { type: "button" }
    });
    back.addEventListener("click", spec.onBack);
  }
  if (spec.subtitle) {
    titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: spec.subtitle });
  }

  const stepbar = header.createDiv({ cls: "atom-workflow-stepbar" });
  for (const section of spec.plan.sections) {
    const current = isCurrentStep(section, spec);
    stepbar.createDiv({
      cls: `atom-workflow-step${current ? " is-current" : ""}`,
      text: section.label,
      attr: { "data-workflow-step": section.id }
    });
  }

  if (spec.hasWork && spec.onPaneChange) {
    const tabs = root.createDiv({
      cls: "atom-workflow-mobile-tabs",
      attr: { "aria-label": "工作区切换" }
    });
    renderPaneButton(tabs, "selection", "选择", spec);
    renderPaneButton(tabs, "work", "配置与预览", spec);
  }

  const toolbar = root.createDiv({ cls: "atom-workflow-shell-toolbar" });
  const body = root.createDiv({ cls: "atom-workflow-shell-body" });
  const selection = body.createDiv({ cls: "atom-workflow-shell-selection" });
  const work = body.createDiv({ cls: "atom-workflow-shell-work" });
  return { root, toolbar, selection, work };
}

export function renderTemplateWorkflowSection(
  contentEl: HTMLElement,
  id: TemplateInsertFlowSection["id"],
  title: string,
  description?: string,
  extraClass = ""
): HTMLElement {
  const suffix = extraClass ? ` ${extraClass}` : "";
  const section = contentEl.createDiv({
    cls: `atom-template-insert-section${suffix}`,
    attr: { "data-workflow-section": id }
  });
  section.createDiv({ cls: "atom-template-insert-section-title", text: title });
  if (description) {
    section.createDiv({ cls: "atom-template-insert-section-desc", text: description });
  }
  return section;
}

function renderPaneButton(
  tabs: HTMLElement,
  pane: TemplateWorkflowPane,
  label: string,
  spec: TemplateWorkflowShellSpec
): void {
  const button = tabs.createEl("button", {
    cls: `atom-workflow-pane-button${spec.pane === pane ? " is-active" : ""}`,
    text: label,
    attr: { type: "button", "data-workflow-pane": pane }
  });
  button.addEventListener("click", () => spec.onPaneChange?.(pane));
}

function isCurrentStep(section: TemplateInsertFlowSection, spec: TemplateWorkflowShellSpec): boolean {
  if (!spec.hasWork || spec.pane === "selection") return section.id === "selection";
  return section.id !== "selection";
}
