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
import type AtomPlugin from "../main";
import { PrismBuilderModal } from "./prism-builder-modal";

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
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: contract ? `创建快捷指令：${contract.label}` : "创建快捷指令" });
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
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: "创建快捷指令" });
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
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: this.selectedInsertCategory === "fact" ? "原子事实快捷指令" : "共享视图快捷指令" });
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
      titleRow.createDiv({ cls: "atom-template-insert-subtitle", text: isCreate ? "创建快捷指令" : "插入快捷指令" });
    }

    const selectedRecipe = this.selectedActionId
      ? findAppRecipe(this.plugin.runtime.appPackages.actions(), this.selectedActionId)
      : null;
    const directCreateSelected = isCreate && selectedRecipe?.kind === "create" && selectedRecipe.target === "new-note";
    if (directCreateSelected) {
      const action = selectedRecipe.action;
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
