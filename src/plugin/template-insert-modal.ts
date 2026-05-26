import { Modal, Setting } from "obsidian";
import {
  type AppActionMode,
  type AppActionTemplate
} from "../apps/app-actions";
import {
  describeTemplateInsertFlow
} from "../apps/app-action-workflow";
import { appRecipes, findAppRecipe } from "../apps/app-recipes";
import {
  type TemplateInsertMode,
  resolvedTemplate
} from "../apps/template-constants";
import {
  type IWizardModal,
  renderWizard,
  renderAppModeTabs,
  renderAppActionWizard,
  renderDirectActionFlow,
  renderAppTemplateAdvanced,
  renderUnifiedInsertWizard,
  renderTemplateInfo
} from "../apps/template-wizard-renderer";
import { renderTemplateFields } from "../apps/template-form-fields";
import {
  renderPreviewAndAction,
  updatePreview,
  updateActionPreview
} from "../apps/template-preview";
import {
  type TemplateWorkflowPane,
  renderTemplateWorkflowSection,
  renderTemplateWorkflowShell
} from "../apps/template-workflow-shell";
import type AtomPlugin from "../main";
import { PrismBuilderModal } from "./prism-builder-modal";

interface TemplateWorkflowScrollState {
  contentTop: number;
  selectionTop: number;
  workTop: number;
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
  public workflowPane: TemplateWorkflowPane = "selection";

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
    this.workflowPane = initialActionId ? "work" : "selection";
    if (initialAppId) {
      this.selectedWizardAppId = initialAppId;
      this.selectedContractId = initialAppId;
    }
    if (initialActionId) {
      this.selectedInsertCategory = (initialActionId.includes("view") || initialActionId.includes("profile")) ? "view" : "fact";
    }
  }

  onOpen(): void {
    this.modalEl.addClass("atom-template-insert-modal");
    this.contentEl.addClass("atom-template-insert-modal-content");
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

  public openPrismBuilder(presetId?: string): void {
    this.close();
    new PrismBuilderModal(this.plugin, {}, undefined, presetId).open();
  }

  public render(): void {
    const { contentEl } = this;
    contentEl.empty();

    const isCreate = this.target === "new-note";

    if (isCreate && !this.selectedContractId && !(this.mode === "app" && this.selectedActionId)) {
      renderWizard(this, contentEl);
      return;
    }

    if (!isCreate && !this.selectedInsertCategory) {
      renderWizard(this, contentEl);
      return;
    }

    if (!isCreate && this.selectedInsertCategory && !this.selectedActionId) {
      if (this.selectedInsertCategory === "view") {
        this.selectedActionId = "insert-prism-view";
      } else {
        const defaultRecipe = appRecipes(this.plugin.runtime.appPackages.actions(), {
          kind: this.selectedInsertCategory,
          target: "editor"
        })[0];
        this.selectedActionId = defaultRecipe?.actionId ?? "";
      }
      this.mode = "app";
      this.params = {};
    }

    if (this.mode === "app" && !this.selectedActionId) {
      renderWizard(this, contentEl);
      return;
    }

    const flowPlan = describeTemplateInsertFlow({
      isCreate,
      mode: this.mode,
      actionMode: this.actionMode,
      selectedActionId: this.selectedActionId,
      selectedInsertCategory: this.selectedInsertCategory
    });
    let subtitle: string | undefined;
    let onBack: (() => void) | undefined;
    if (isCreate && this.selectedContractId) {
      onBack = () => {
        this.selectedContractId = "";
        this.selectedTemplateId = "";
        this.selectedInsertCategory = "";
        this.params = {};
        this.workflowPane = "selection";
        this.renderPreservingScroll();
      };
      const contract = this.plugin.runtime.applicationContracts.list().find(c => c.id === this.selectedContractId);
      subtitle = contract ? `创建快捷指令：${contract.label}` : "创建快捷指令";
    } else if (isCreate && this.mode === "app" && this.selectedActionId) {
      onBack = () => {
        this.selectedActionId = "";
        this.selectedAppId = "";
        this.selectedContractId = "";
        this.selectedTemplateId = "";
        this.selectedInsertCategory = "";
        this.params = {};
        this.workflowPane = "selection";
        this.renderPreservingScroll();
      };
      subtitle = "创建快捷指令";
    } else if (!isCreate && this.selectedInsertCategory) {
      onBack = () => {
        this.selectedInsertCategory = "";
        this.selectedActionId = "";
        this.selectedAppId = "";
        this.mode = "app";
        this.params = {};
        this.workflowPane = "selection";
        this.renderPreservingScroll();
      };
      subtitle = this.selectedInsertCategory === "fact" ? "原子事实快捷指令" : "共享视图快捷指令";
    } else if (this.mode === "app" && this.selectedActionId) {
      onBack = () => {
        this.selectedActionId = "";
        this.selectedContractId = "";
        this.selectedTemplateId = "";
        this.selectedInsertCategory = "";
        this.workflowPane = "selection";
        this.renderPreservingScroll();
      };
      subtitle = isCreate ? "创建快捷指令" : "插入快捷指令";
    }
    const shell = renderTemplateWorkflowShell(contentEl, {
      plan: flowPlan,
      subtitle,
      pane: this.workflowPane,
      hasWork: true,
      backLabel: flowPlan.backLabel ?? (isCreate && this.selectedContractId ? "返回选择" : undefined),
      onBack,
      onPaneChange: (pane) => {
        this.workflowPane = pane;
        this.renderPreservingScroll();
      }
    });

    const selectedRecipe = this.selectedActionId
      ? findAppRecipe(this.plugin.runtime.appPackages.actions(), this.selectedActionId)
      : null;
    const directCreateSelected = isCreate && selectedRecipe?.kind === "create" && selectedRecipe.target === "new-note";
    if (directCreateSelected) {
      const action = selectedRecipe.action;
      this.selectedAppId = action.appId;
      renderAppModeTabs(this, shell.toolbar);
      renderDirectActionFlow(this, shell, action);
      return;
    }

    if (!isCreate && this.selectedInsertCategory) {
      renderAppModeTabs(this, shell.toolbar);
      if (this.actionMode === "simple") {
        renderUnifiedInsertWizard(this, shell);
      } else {
        renderAppTemplateAdvanced(this, shell);
      }
      return;
    }

    if (this.mode === "app") {
      renderAppModeTabs(this, shell.toolbar);
      if (this.actionMode === "simple") {
        renderAppActionWizard(this, shell);
      } else {
        renderAppTemplateAdvanced(this, shell);
      }
      return;
    }

    const contracts = this.plugin.runtime.applicationContracts.list().filter((contract) =>
      contract.templates.some((template) => this.matchesTemplate(template))
    );
    if (!contracts.length) {
      shell.work.createDiv({ text: "没有匹配的契约模板。" });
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

    const selectorSection = renderTemplateWorkflowSection(
      shell.selection,
      "selection",
      isCreate ? "已选创建类型" : "模板选择",
      isCreate ? undefined : "先确认所属契约和模板，再继续填写字段与预览。"
    );
    if (isCreate) {
      const selected = selectorSection.createDiv({ cls: "atom-action-choice is-selected" });
      selected.createDiv({ cls: "atom-action-choice-label", text: selectedContract.label });
      selected.createDiv({ cls: "atom-action-choice-desc", text: selectedTemplate.label });
    } else {
      new Setting(selectorSection)
        .setName("Contract")
        .addDropdown((dropdown) => {
          for (const contract of contracts) dropdown.addOption(contract.id, contract.label);
          dropdown.setValue(selectedContract.id);
          dropdown.onChange((value) => {
            this.selectedContractId = value;
            this.selectedTemplateId = "";
            this.params = {};
            this.renderPreservingScroll();
          });
        });

      new Setting(selectorSection)
        .setName("Template")
        .addDropdown((dropdown) => {
          for (const template of templates) dropdown.addOption(template.id, `${template.label} (${template.kind})`);
          dropdown.setValue(selectedTemplate.id);
          dropdown.onChange((value) => {
            this.selectedTemplateId = value;
            this.params = {};
            this.renderPreservingScroll();
          });
        });
    }

    const summarySection = renderTemplateWorkflowSection(shell.work, "summary", "模板摘要");
    renderTemplateInfo(this, summarySection, selectedResolvedTemplate, this.actionMode === "developer");
    const fieldsSection = renderTemplateWorkflowSection(shell.work, "fields", "参数填写");
    renderTemplateFields(this, fieldsSection, selectedTemplate, selectedResolvedTemplate.id);
    const previewSection = renderTemplateWorkflowSection(shell.work, "preview", "预览确认");
    renderPreviewAndAction(this, previewSection, selectedResolvedTemplate);
  }

  public renderPreservingScroll(): void {
    const scroll = this.captureScrollState();
    this.render();
    this.restoreScrollState(scroll);
    requestAnimationFrame(() => this.restoreScrollState(scroll));
    setTimeout(() => this.restoreScrollState(scroll), 0);
  }

  private captureScrollState(): TemplateWorkflowScrollState {
    return {
      contentTop: this.contentEl.scrollTop,
      selectionTop: this.contentEl.querySelector<HTMLElement>(".atom-workflow-shell-selection")?.scrollTop ?? 0,
      workTop: this.contentEl.querySelector<HTMLElement>(".atom-workflow-shell-work")?.scrollTop ?? 0
    };
  }

  private restoreScrollState(scroll: TemplateWorkflowScrollState): void {
    this.contentEl.scrollTop = scroll.contentTop;
    const selection = this.contentEl.querySelector<HTMLElement>(".atom-workflow-shell-selection");
    const work = this.contentEl.querySelector<HTMLElement>(".atom-workflow-shell-work");
    if (selection) selection.scrollTop = scroll.selectionTop;
    if (work) work.scrollTop = scroll.workTop;
  }
}
