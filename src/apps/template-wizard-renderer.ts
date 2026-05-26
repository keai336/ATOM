import { Setting } from "obsidian";
import type AtomPlugin from "../main";
import {
  type AppActionMode,
  type AppActionTemplate,
  type AppActionEndpoint
} from "./app-actions";
import {
  describeTemplateInsertFlow,
  summarizeAppActionWorkflow,
  appActionEndpointLabel
} from "./app-action-workflow";
import {
  appRecipes,
  recipeSelectionLabel,
  recipeSummaryLabel,
  type AppRecipeDescriptor
} from "./app-recipes";
import type { AppPackageTemplateRef } from "./app-registry";
import {
  type TemplateInsertMode,
  type TemplateInsertSpec,
  resolvedTemplate
} from "./template-constants";
import { renderTemplateFields, renderActionFields } from "./template-form-fields";
import { renderPreviewAndAction, renderActionPreviewAndButton } from "./template-preview";

export interface IWizardModal {
  plugin: AtomPlugin;
  mode: TemplateInsertMode;
  target?: "editor" | "new-note" | "clipboard";
  kind?: "atom" | "object" | "view" | "example" | "migration";
  selectedAppId: string;
  selectedContractId: string;
  selectedTemplateId: string;
  selectedActionId: string;
  actionMode: AppActionMode;
  params: Record<string, unknown>;
  selectedWizardAppId: string;
  selectedInsertCategory: "fact" | "view" | "";
  contentEl: HTMLElement;
  close(): void;
  render(): void;
  openPrismBuilder(presetId?: string): void;
  matchesTemplate(template: { kind: string; target: string }): boolean;
  matchesAction(action: AppActionTemplate): boolean;
}

export function renderWizard(modal: IWizardModal, contentEl: HTMLElement): void {
  contentEl.empty();
  const isCreate = modal.target === "new-note";
  const flow = contentEl.createDiv({ cls: "atom-template-insert-flow" });
  const flowPlan = describeTemplateInsertFlow({
    isCreate,
    mode: modal.mode,
    actionMode: modal.actionMode,
    selectedActionId: modal.selectedActionId,
    selectedInsertCategory: modal.selectedInsertCategory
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
        modal.selectedContractId = "";
        modal.selectedTemplateId = "";
        modal.selectedActionId = "";
        modal.selectedAppId = "";
        modal.selectedInsertCategory = "";
        modal.mode = "app";
      } else {
        modal.selectedContractId = "";
        modal.selectedTemplateId = "";
        modal.selectedInsertCategory = "";
        modal.selectedActionId = "";
        modal.selectedAppId = "";
        modal.mode = "app";
      }
      modal.params = {};
      modal.render();
    });
  }

  if (isCreate) {
    const section = flow.createDiv({ cls: "atom-template-insert-section" });
    section.createDiv({ cls: "atom-template-insert-section-title", text: "选择创建类型" });
    section.createDiv({ cls: "atom-template-insert-section-desc", text: "先选创建快捷指令，再进入参数填写与预览确认。" });
    const grid = section.createDiv({ cls: "atom-quick-action-actions-grid" });

    const createRecipes = appRecipes(appActions(modal), { kind: "create", target: "new-note" });
    const appIcons: Record<string, string> = {
      wallet: "钱包",
      person: "人物",
      project: "项目",
      task: "任务"
    };

    createRecipes.forEach((recipe) => {
      const card = grid.createDiv({ cls: "atom-quick-action-card" });

      const cardHeader = card.createDiv({ cls: "atom-quick-action-card-header" });
      const appLabel = appIcons[recipe.appId] || recipe.appId;
      cardHeader.createDiv({ cls: "atom-quick-action-card-title", text: recipe.label });

      cardHeader.createDiv({
        cls: "atom-quick-action-card-badge is-cyan",
        text: appLabel
      });

      card.createDiv({ cls: "atom-quick-action-card-desc", text: recipe.description });

      card.addEventListener("click", () => {
        modal.mode = "app";
        modal.selectedActionId = recipe.actionId;
        modal.selectedAppId = recipe.appId;
        modal.selectedContractId = "";
        modal.selectedTemplateId = "";
        modal.selectedInsertCategory = "";
        modal.params = {};
        modal.render();
      });
    });
  } else {
    const section = flow.createDiv({ cls: "atom-template-insert-section" });
    section.createDiv({ cls: "atom-template-insert-section-title", text: "选择插入类型" });
    section.createDiv({ cls: "atom-template-insert-section-desc", text: "先选事实或视图快捷指令，再继续确认字段与预览。" });
    const grid = section.createDiv({ cls: "atom-quick-action-actions-grid" });

    const wizardItems = [
      {
        id: "fact",
        label: "事实快捷指令",
        badge: "数据插入",
        badgeColor: "green",
        description: "向库中录入记一笔账、记录订阅或事件等具体契约原子数据，或在当前光标位置插入原子契约元数据定义声明。"
      },
      {
        id: "view",
        label: "视图快捷指令",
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
        modal.selectedInsertCategory = item.id as "fact" | "view";
        modal.selectedActionId = "";
        modal.selectedContractId = "";
        modal.selectedTemplateId = "";
        modal.params = {};
        modal.render();
      });
    });
  }
}

export function renderAppModeTabs(modal: IWizardModal, contentEl: HTMLElement): void {
  const tabs = contentEl.createDiv({ cls: "atom-action-mode-tabs" });
  for (const mode of ["simple", "advanced", "developer"] as AppActionMode[]) {
    const labels: Record<AppActionMode, string> = {
      simple: "普通",
      advanced: "高级",
      developer: "开发者"
    };
    const button = tabs.createEl("button", {
      cls: `atom-action-mode-tab${modal.actionMode === mode ? " is-active" : ""}`,
      text: labels[mode],
      attr: { type: "button", "data-action-mode": mode }
    });
    button.addEventListener("click", () => {
      modal.actionMode = mode;
      modal.params = {};
      modal.render();
    });
  }
}

export function renderAppActionWizard(modal: IWizardModal, contentEl: HTMLElement): void {
  const recipes = appRecipes(appActions(modal).filter((action) => modal.matchesAction(action)));
  if (!recipes.length) {
    contentEl.createDiv({ text: "没有匹配的快捷指令。" });
    return;
  }
  const kindOrder: AppRecipeDescriptor["kind"][] = ["create", "fact", "view"];
  recipes.sort((left, right) => kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind) || left.label.localeCompare(right.label, "zh-CN"));
  if (!modal.selectedActionId || !recipes.some((recipe) => recipe.actionId === modal.selectedActionId)) {
    const preferred = modal.selectedAppId ? recipes.find((recipe) => recipe.appId === modal.selectedAppId) : undefined;
    modal.selectedActionId = preferred?.actionId ?? recipes[0].actionId;
    modal.params = {};
  }
  const selectedRecipe = recipes.find((recipe) => recipe.actionId === modal.selectedActionId) ?? recipes[0];
  if (!selectedRecipe) return;
  const selectedAction = selectedRecipe.action;
  const chooser = contentEl.createDiv({ cls: "atom-template-insert-section" });
  chooser.createDiv({ cls: "atom-template-insert-section-title", text: recipeSelectionLabel() });
  chooser.createDiv({ cls: "atom-template-insert-section-desc", text: "选择一个快捷指令后，摘要、字段和预览会按顺序展开。" });
  const grouped = chooser.createDiv({ cls: "atom-action-picker" });
  for (const recipe of recipes) {
    const button = grouped.createEl("button", {
      cls: `atom-action-choice${recipe.actionId === selectedRecipe.actionId ? " is-selected" : ""}`,
      attr: { type: "button", "data-action-id": recipe.actionId }
    });
    button.createDiv({ cls: "atom-action-choice-label", text: recipe.label });
    button.createDiv({ cls: "atom-action-choice-desc", text: recipe.description });
    button.addEventListener("click", () => {
      modal.selectedActionId = recipe.actionId;
      modal.params = {};
      modal.render();
    });
  }
  const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  summarySection.createDiv({ cls: "atom-template-insert-section-title", text: recipeSummaryLabel() });
  renderActionInfo(modal, summarySection, selectedAction);

  const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
  renderActionFields(modal, fieldsSection, selectedAction);

  const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
  renderActionPreviewAndButton(modal, previewSection, selectedAction);
}

export function renderDirectActionFlow(modal: IWizardModal, contentEl: HTMLElement, action: AppActionTemplate): void {
  const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  summarySection.createDiv({ cls: "atom-template-insert-section-title", text: recipeSummaryLabel() });
  renderActionInfo(modal, summarySection, action);

  const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
  renderActionFields(modal, fieldsSection, action);

  const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
  renderActionPreviewAndButton(modal, previewSection, action);
}

export function renderAppTemplateAdvanced(modal: IWizardModal, contentEl: HTMLElement): void {
  const availableTemplates = modal.plugin.runtime.appPackages.templates().filter((template) => modal.matchesTemplate(template));
  if (!availableTemplates.length) {
    contentEl.createDiv({ text: "没有匹配的应用模板。" });
    return;
  }
  const appIds = [...new Set(availableTemplates.map((template) => template.appId))];
  if (!modal.selectedAppId || !appIds.includes(modal.selectedAppId)) {
    modal.selectedAppId = appIds[0] ?? "";
  }
  const appTemplates = availableTemplates.filter((template) => template.appId === modal.selectedAppId);
  if (!modal.selectedTemplateId || !appTemplates.some((template) => template.id === modal.selectedTemplateId)) {
    modal.selectedTemplateId = appTemplates[0]?.id ?? "";
    modal.params = {};
  }
  const selectedTemplate = appTemplates.find((template) => template.id === modal.selectedTemplateId) ?? appTemplates[0];
  if (!selectedTemplate) return;
  const selectorSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  selectorSection.createDiv({ cls: "atom-template-insert-section-title", text: "开发者模板选择" });
  selectorSection.createDiv({ cls: "atom-template-insert-section-desc", text: "开发者模式下可直接切换应用和模板，再逐步填写参数。" });
  renderAppSelectors(modal, selectorSection, appIds, appTemplates, selectedTemplate);

  const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "模板摘要（开发者）" });
  renderTemplateInfo(modal, summarySection, selectedTemplate, modal.actionMode === "developer");

  const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
  renderTemplateFields(modal, fieldsSection, selectedTemplate, selectedTemplate.id);

  const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
  previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
  renderPreviewAndAction(modal, previewSection, selectedTemplate);
}

export function renderAppSelectors(
  modal: IWizardModal,
  contentEl: HTMLElement,
  appIds: string[],
  appTemplates: AppPackageTemplateRef[],
  selectedTemplate: AppPackageTemplateRef
): void {
  new Setting(contentEl)
    .setName("App")
    .addDropdown((dropdown) => {
      for (const appId of appIds) {
        const app = modal.plugin.runtime.appPackages.get(appId);
        dropdown.addOption(appId, app?.title ?? appId);
      }
      dropdown.setValue(modal.selectedAppId);
      dropdown.onChange((value) => {
        modal.selectedAppId = value;
        modal.selectedTemplateId = "";
        modal.params = {};
        modal.render();
      });
    });

  new Setting(contentEl)
    .setName("Template")
    .addDropdown((dropdown) => {
      for (const template of appTemplates) dropdown.addOption(template.id, `${template.label} (${template.kind})`);
      dropdown.setValue(selectedTemplate.id);
      dropdown.onChange((value) => {
        modal.selectedTemplateId = value;
        modal.params = {};
        modal.render();
      });
    });
}

export function renderUnifiedInsertWizard(modal: IWizardModal, contentEl: HTMLElement): void {
  interface VirtualActionItem {
    id: string;
    label: string;
    description: string;
    isVirtual: boolean;
    recipe?: AppRecipeDescriptor;
  }

  const items: VirtualActionItem[] = [];
  const category = modal.selectedInsertCategory || "fact";
  for (const recipe of appRecipes(appActions(modal), { kind: category, target: "editor" })) {
    items.push({ id: recipe.actionId, label: recipe.label, description: recipe.description, recipe, isVirtual: false });
  }
  if (modal.selectedInsertCategory === "fact") {
    items.push({ id: "insert-contract-template", label: "契约模板快捷指令", description: "在光标处插入原子或契约的底层规范元数据声明与 Markdown 结构占位符。", isVirtual: true });
  } else {
    items.unshift({ id: "insert-prism-view", label: "棱镜观察视图", description: "按原子、标签或链接选择范围，聚合后插入只读 atom-view 视图。", isVirtual: true });
    items.push({ id: "insert-contract-view", label: "共享视图快捷指令", description: "在光标处插入原子或契约的财务大盘、汇总趋势等共享式系统 atom-view 看板块。", isVirtual: true });
  }

  if (!modal.selectedActionId || !items.some((item) => item.id === modal.selectedActionId)) {
    modal.selectedActionId = items[0]?.id ?? "";
    modal.params = {};
  }
  const selectedItem = items.find((item) => item.id === modal.selectedActionId) ?? items[0];
  if (!selectedItem) return;

  const chooser = contentEl.createDiv({ cls: "atom-template-insert-section" });
  chooser.createDiv({ cls: "atom-template-insert-section-title", text: recipeSelectionLabel() });
  chooser.createDiv({ cls: "atom-template-insert-section-desc", text: "先选插入快捷指令，再继续查看摘要、填写参数和预览。" });
  const grouped = chooser.createDiv({ cls: "atom-action-picker" });
  for (const item of items) {
    const button = grouped.createEl("button", {
      cls: `atom-action-choice${item.id === selectedItem.id ? " is-selected" : ""}`,
      attr: { type: "button", "data-action-id": item.id }
    });
    button.createDiv({ cls: "atom-action-choice-label", text: item.label });
    button.createDiv({ cls: "atom-action-choice-desc", text: item.description });
    button.addEventListener("click", () => {
      modal.selectedActionId = item.id;
      modal.params = {};
      if (item.id === "insert-contract-template") {
        modal.mode = "contract";
        modal.kind = "atom";
        modal.selectedContractId = "";
        modal.selectedTemplateId = "";
      } else if (item.id === "insert-contract-view") {
        modal.mode = "contract";
        modal.kind = "view";
        modal.selectedContractId = "";
        modal.selectedTemplateId = "";
      } else {
        modal.mode = "app";
        modal.kind = undefined;
      }
      modal.render();
    });
  }

  if (selectedItem.id === "insert-prism-view") {
    const section = contentEl.createDiv({ cls: "atom-template-insert-section atom-prism-recipe-entry" });
    section.createDiv({ cls: "atom-template-insert-section-title", text: "棱镜观察视图" });
    const dimensions = section.createDiv({ cls: "atom-prism-recipe-dimensions" });
    dimensions.createDiv({ cls: "atom-prism-recipe-dimension", text: "# 标签" });
    dimensions.createDiv({ cls: "atom-prism-recipe-dimension", text: "[[链接]]" });
    const button = section.createEl("button", {
      cls: "mod-cta atom-prism-recipe-open",
      text: "打开棱镜构建器",
      attr: { type: "button" }
    });
    button.addEventListener("click", () => modal.openPrismBuilder());
    return;
  }

  const presetEndpoint = selectedItem.recipe?.action.outputs?.find((endpoint) => endpoint.kind === "preset");
  if (presetEndpoint) {
    const section = contentEl.createDiv({ cls: "atom-template-insert-section atom-prism-recipe-entry" });
    section.createDiv({ cls: "atom-template-insert-section-title", text: "棱镜预设" });
    section.createDiv({
      cls: "atom-template-insert-section-desc",
      text: "先载入应用维护的预设，再在构建器中查看条件、调整标签/链接/字段并保存为自己的预设。"
    });
    const dimensions = section.createDiv({ cls: "atom-prism-recipe-dimensions" });
    dimensions.createDiv({ cls: "atom-prism-recipe-dimension", text: selectedItem.label });
    dimensions.createDiv({ cls: "atom-prism-recipe-dimension", text: "可另存为我的预设" });
    const button = section.createEl("button", {
      cls: "mod-cta atom-prism-recipe-open",
      text: "载入构建器",
      attr: { type: "button" }
    });
    button.addEventListener("click", () => modal.openPrismBuilder(presetEndpoint.id));
    return;
  }

  if (selectedItem.isVirtual) {
    const contracts = modal.plugin.runtime.applicationContracts.list().filter((contract) =>
      contract.templates.some((template) => modal.matchesTemplate(template))
    );
    if (!contracts.length) {
      contentEl.createDiv({ text: "没有匹配的契约模板。" });
      return;
    }
    if (!modal.selectedContractId || !contracts.some((contract) => contract.id === modal.selectedContractId)) {
      modal.selectedContractId = contracts[0].id;
    }
    const selectedContract = contracts.find((contract) => contract.id === modal.selectedContractId) ?? contracts[0];
    const templates = selectedContract.templates.filter((template) => modal.matchesTemplate(template));
    if (!modal.selectedTemplateId || !templates.some((template) => template.id === modal.selectedTemplateId)) {
      modal.selectedTemplateId = templates[0]?.id ?? "";
      modal.params = {};
    }
    const selectedTemplate = templates.find((template) => template.id === modal.selectedTemplateId) ?? templates[0];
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
          modal.selectedContractId = value;
          modal.selectedTemplateId = "";
          modal.params = {};
          modal.render();
        });
      });

    new Setting(selectorSection)
      .setName("Template (选择模板/大盘)")
      .addDropdown((dropdown) => {
        for (const template of templates) dropdown.addOption(template.id, `${template.label} (${template.kind})`);
        dropdown.setValue(selectedTemplate.id);
        dropdown.onChange((value) => {
          modal.selectedTemplateId = value;
          modal.params = {};
          modal.render();
        });
      });

    const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    summarySection.createDiv({ cls: "atom-template-insert-section-title", text: "模板摘要（开发者）" });
    renderTemplateInfo(modal, summarySection, selectedResolvedTemplate, modal.actionMode === "developer");

    const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
    renderTemplateFields(modal, fieldsSection, selectedTemplate, selectedResolvedTemplate.id);

    const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
    renderPreviewAndAction(modal, previewSection, selectedResolvedTemplate);
  } else {
    const selectedAction = selectedItem.recipe?.action;
    if (!selectedAction) return;

    const summarySection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    summarySection.createDiv({ cls: "atom-template-insert-section-title", text: recipeSummaryLabel() });
    renderActionInfo(modal, summarySection, selectedAction);

    const fieldsSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    fieldsSection.createDiv({ cls: "atom-template-insert-section-title", text: "参数填写" });
    renderActionFields(modal, fieldsSection, selectedAction);

    const previewSection = contentEl.createDiv({ cls: "atom-template-insert-section" });
    previewSection.createDiv({ cls: "atom-template-insert-section-title", text: "预览确认" });
    renderActionPreviewAndButton(modal, previewSection, selectedAction);
  }
}

export function renderTemplateInfo(
  modal: IWizardModal,
  contentEl: HTMLElement,
  template: TemplateInsertSpec,
  showDeveloperMeta = true
): void {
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

export function renderActionInfo(modal: IWizardModal, contentEl: HTMLElement, action: AppActionTemplate): void {
  const summary = summarizeAppActionWorkflow(action, modal.actionMode === "developer");
  const info = contentEl.createDiv({ cls: "atom-template-insert-info atom-action-info" });
  info.createDiv({ cls: "atom-template-insert-title", text: action.label });
  const meta = info.createDiv({ cls: "atom-action-execution-summary" });
  renderActionSummaryItem(meta, "指令类型", summary.categoryLabel);
  renderActionSummaryItem(meta, "写入位置", summary.targetLabel);
  renderActionSummaryItem(meta, "模板来源", summary.templateLabel);
  info.createDiv({ cls: "atom-template-insert-description", text: action.description });
  renderActionEndpointInfo(info, "输入", action.inputs, modal.actionMode === "developer");
  renderActionEndpointInfo(info, "输出", action.outputs, modal.actionMode === "developer");
  if (action.impactPath?.length) {
    const path = info.createDiv({ cls: "atom-action-impact-path" });
    path.createDiv({ cls: "atom-action-impact-title", text: "影响路径" });
    for (const item of action.impactPath) path.createDiv({ cls: "atom-action-impact-step", text: item });
  }
}

export function renderActionSummaryItem(container: HTMLElement, label: string, value: string): void {
  const item = container.createDiv({ cls: "atom-action-summary-item" });
  item.createDiv({ cls: "atom-action-summary-label", text: label });
  item.createDiv({ cls: "atom-action-summary-value", text: value });
}

export function renderActionEndpointInfo(
  container: HTMLElement,
  title: string,
  endpoints?: AppActionEndpoint[],
  includeDeveloperMeta = false
): void {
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

function appActions(modal: IWizardModal): AppActionTemplate[] {
  return modal.plugin.runtime.appPackages.actions();
}
