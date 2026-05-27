import { MarkdownView, Modal, Notice, Setting } from "obsidian";
import type AtomPlugin from "../main";
import { objectIdentityBasisLabel, type ObjectIdentityMatchBasis } from "../core/object-identity";
import type { PrismPresetV1, UserPrismPresetV1 } from "../prism/prism-presets";
import { USER_PRISM_PRESET_SCHEMA_V1 } from "../prism/prism-presets";
import { executePrism } from "../prism/prism-executor";
import {
  compilePrismBuilderConditions,
  normalizePrismBuilderPath,
  parsePrismBuilderConditions,
  parsePrismBuilderValueFilter,
  prismBuilderConditionLabel,
  serializePrismBuilderValueFilter,
  splitPrismBuilderValues,
  type PrismBuilderCondition,
  type PrismBuilderConditionOperator,
  type PrismBuilderFieldCondition
} from "../prism/prism-condition-builder";
import {
  defaultPrismBuilderCondition,
  normalizePrismBuilderOperatorForField,
  prismBuilderOperatorOptions,
  prismBuilderValueMode
} from "../prism/prism-condition-operators";
import {
  parsePrismParams,
  prismSpecToParams,
  serializePrismBlock
} from "../prism/prism-serializer";
import type {
  PrismConditionLogicV1,
  PrismConditionV1,
  PrismExecutionResultV1,
  PrismValueFilterV1
} from "../prism/prism-spec";
import {
  collectPrismFieldCatalog,
  ensurePrismFieldOption,
  fallbackPrismFieldCatalog,
  fallbackPrismNumericFieldCatalog,
  fieldKindLabel,
  prismFieldMetadataFromProjectionFields,
  prismFilterInputType,
  prismFilterInputValue,
  prismFilterValueFromInput,
  prismFieldMetadataLabel,
  sortPrismFieldCatalog,
  type PrismFieldCatalogOption,
  type PrismFieldMetadataRegistry
} from "../prism/prism-field-catalog";
import {
  normalizePrismFacetStoredValue,
  normalizePrismFacetValue,
  parsePrismLinkTokenText,
  parsePrismTagTokenText,
  prismFacetTokenLabel,
  splitPrismFacetValues
} from "../prism/prism-token-input";
import { protocolTokenDefinitionsFromSemanticDefinitions, type SemanticProtocolTokenDefinition } from "../parser/protocol-token-provenance";
import type { ContractSemanticConflictKind } from "../contracts/application-contracts";
import { renderPrismResult } from "../view/views/prism";

export type PrismBlockCommit = (markdown: string) => Promise<void> | void;

const DEFAULT_PARAMS: Record<string, string> = {
  schema: "prism@1",
  source: "atoms",
  scope: "all",
  groupBy: "tag",
  measure: "count",
  visual: "rank",
  title: "标签分布"
};

interface PrismBuilderScrollState {
  contentTop: number;
  configTop: number;
  previewTop: number;
}

interface PrismBuilderLinkSuggestion {
  label: string;
  value: string;
  count: number;
  targetPath?: string;
  role?: string;
  objectSourcePath?: string;
  objectType?: string;
  supertag?: string;
  objectMatchBasis?: ObjectIdentityMatchBasis;
  objectCandidateCount?: number;
}

interface PrismBuilderSemanticConflictMarker {
  semanticConflictCount?: number;
  semanticConflictKinds?: ContractSemanticConflictKind[];
  semanticConflictOwners?: string[];
  semanticConflictMessages?: string[];
}

interface PrismBuilderTagSuggestion extends PrismBuilderSemanticConflictMarker {
  label: string;
  count: number;
  token?: string;
  ownerApp?: string;
  namespace?: string;
  contractId?: string;
  kind?: SemanticProtocolTokenDefinition["kind"];
  source?: SemanticProtocolTokenDefinition["source"];
}

interface PrismBuilderObjectScopeSuggestion extends PrismBuilderSemanticConflictMarker {
  label: string;
  count: number;
  objectType?: string;
  supertag?: string;
  ownerApp?: string;
  namespace?: string;
  contractId?: string;
  source?: string;
}

interface PrismBuilderTextSuggestion {
  value: string;
  label?: string;
}

export class PrismBuilderModal extends Modal {
  private params: Record<string, string>;
  private previewHost?: HTMLElement;
  private previewMetaHost?: HTMLElement;
  private facetsHost?: HTMLElement;
  private sourceHost?: HTMLElement;
  private generation = 0;
  private pane: "config" | "preview" = "config";
  private fieldOptions: PrismFieldCatalogOption[] = [];
  private numericFieldOptions: PrismFieldCatalogOption[] = [];
  private projectionFieldMetadata: PrismFieldMetadataRegistry = {};
  private fieldSignature = "";
  private tagSuggestions: PrismBuilderTagSuggestion[] = [];
  private linkSuggestions: PrismBuilderLinkSuggestion[] = [];
  private objectScopeSuggestions: PrismBuilderObjectScopeSuggestion[] = [
    { label: "钱包", count: 0 },
    { label: "项目", count: 0 },
    { label: "人物", count: 0 },
    { label: "任务", count: 0 }
  ];
  private facetSignature = "";
  private activeAppPresetId = "";
  private activeUserPresetId = "";
  private sourceLabel = "空白配置";
  private dirty = false;
  private previewTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    public readonly plugin: AtomPlugin,
    initialParams: Record<string, string> = {},
    private readonly commitBlock?: PrismBlockCommit,
    private readonly initialPresetId?: string
  ) {
    super(plugin.app);
    this.params = Object.keys(initialParams).length
      ? { schema: "prism@1", source: "atoms", ...initialParams }
      : { ...DEFAULT_PARAMS };
    if (Object.keys(initialParams).length) this.sourceLabel = "当前视图";
    this.normalize();
  }

  onOpen(): void {
    this.modalEl.addClass("atom-prism-builder-modal");
    this.contentEl.addClass("atom-prism-builder-content");
    this.contentEl.createDiv({ cls: "atom-prism-builder-loading", text: "载入棱镜数据..." });
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    if (!this.plugin.runtime.status().started) await this.plugin.runtime.start();
    await this.plugin.runtime.ensureFresh("view");
    this.projectionFieldMetadata = prismFieldMetadataFromProjectionFields(this.plugin.runtime.applicationContracts.projectionFields());
    await this.refreshObjectScopeSuggestions();
    if (this.initialPresetId && this.sourceLabel === "空白配置") {
      this.loadAppPreset(this.initialPresetId, false);
    }
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    const header = contentEl.createDiv({ cls: "atom-prism-builder-header" });
    header.createEl("h2", { text: this.commitBlock ? "编辑棱镜视图" : "插入棱镜视图" });
    const status = header.createDiv({ cls: "atom-prism-builder-schema" });
    status.createSpan({ text: "prism@1" });
    status.createSpan({ text: ` · ${this.sourceLabel}${this.dirty ? "（已修改）" : ""}` });

    const mobileTabs = contentEl.createDiv({ cls: "atom-prism-builder-mobile-tabs" });
    this.renderPaneButton(mobileTabs, "config", "配置");
    this.renderPaneButton(mobileTabs, "preview", "预览");
    this.renderSemanticSummary(contentEl);

    const layout = contentEl.createDiv({ cls: `atom-prism-builder-layout is-${this.pane}` });
    const config = layout.createDiv({ cls: "atom-prism-builder-config" });
    const preview = layout.createDiv({ cls: "atom-prism-builder-preview" });

    this.renderConditionSummary(config);
    this.renderPresetSettings(config);
    this.renderSourceSettings(config);
    this.renderFacetSettings(config);
    this.renderValueFilterSettings(config);
    this.renderTransformSettings(config);
    this.facetsHost = config.createDiv({ cls: "atom-prism-builder-facet-options" });

    preview.createDiv({ cls: "atom-prism-builder-section-title", text: "结果预览" });
    this.previewMetaHost = preview.createDiv({ cls: "atom-prism-builder-preview-meta" });
    this.previewHost = preview.createDiv({ cls: "atom-prism-builder-result" });
    const details = preview.createEl("details", { cls: "atom-prism-builder-source" });
    details.createEl("summary", { text: "Markdown" });
    this.sourceHost = details.createEl("pre");

    const footer = contentEl.createDiv({ cls: "atom-prism-builder-footer" });
    const saveAs = footer.createEl("button", {
      cls: "atom-prism-builder-secondary",
      text: "另存为我的预设",
      attr: { type: "button" }
    });
    saveAs.addEventListener("click", () => void this.saveAsUserPreset());
    const update = footer.createEl("button", {
      cls: "atom-prism-builder-secondary",
      text: this.activeUserPresetId ? "更新我的预设" : "保存为我的预设",
      attr: { type: "button" }
    });
    update.addEventListener("click", () => void this.updateOrSaveUserPreset());
    if (this.activeUserPresetId) {
      const remove = footer.createEl("button", {
        cls: "atom-prism-builder-secondary",
        text: "删除预设",
        attr: { type: "button" }
      });
      remove.addEventListener("click", () => void this.deleteUserPreset());
    }
    const submit = footer.createEl("button", {
      cls: "mod-cta atom-prism-builder-submit",
      text: this.commitBlock ? "更新视图" : "插入视图",
      attr: { type: "button" }
    });
    submit.addEventListener("click", () => void this.commit());
    this.schedulePreviewRefresh(0);
  }

  onClose(): void {
    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = null;
  }

  private renderPresetSettings(container: HTMLElement): void {
    const section = this.section(container, "预设");
    const apps = this.appPresets();
    this.select(section, "应用预设", this.activeAppPresetId, [
      ["", "不使用应用预设"],
      ...apps.map((preset): [string, string] => [preset.id, `${preset.label} · ${this.appLabel(preset)}`])
    ], (value) => {
      if (value) this.loadAppPreset(value);
      else {
        this.activeAppPresetId = "";
        this.sourceLabel = this.activeUserPresetId ? this.sourceLabel : "空白配置";
        this.dirty = true;
        this.renderPreservingScroll();
      }
    });
    const users = this.userPresets();
    this.select(section, "我的预设", this.activeUserPresetId, [
      ["", "不使用我的预设"],
      ...users.map((preset): [string, string] => [preset.id, preset.label])
    ], (value) => {
      if (value) this.loadUserPreset(value);
      else {
        this.activeUserPresetId = "";
        this.sourceLabel = this.activeAppPresetId ? this.appPresetSourceLabel(this.activeAppPresetId) : "空白配置";
        this.dirty = true;
        this.renderPreservingScroll();
      }
    });
  }

  private renderConditionSummary(container: HTMLElement): void {
    const section = container.createDiv({ cls: "atom-prism-builder-context-panel" });
    this.renderExecutionFlow(section);
    this.renderSemanticWarnings(section);
  }

  private renderSemanticSummary(container: HTMLElement): void {
    const section = container.createDiv({ cls: "atom-prism-builder-global-summary" });
    section.createDiv({ cls: "atom-prism-builder-global-summary-title", text: "当前条件" });
    const groups = section.createDiv({ cls: "atom-prism-builder-summary-groups" });
    this.renderSemanticSummaryGroup(groups, "范围", [
      this.atomTypeLabel(this.params.atomType),
      this.scopeLabel(this.params.scope)
    ]);
    this.renderSemanticSummaryGroup(groups, "面", this.facetSummaryLabels());
    this.renderSemanticSummaryGroup(groups, "字段", this.conditionSummaryLabels());
    this.renderSemanticSummaryGroup(groups, "输出", [
      this.groupLabel(),
      this.visualLabel()
    ]);
  }

  private renderSemanticSummaryGroup(container: HTMLElement, label: string, values: string[]): void {
    const group = container.createDiv({ cls: "atom-prism-builder-summary-group" });
    group.createDiv({ cls: "atom-prism-builder-summary-label", text: label });
    const chips = group.createDiv({ cls: "atom-prism-builder-summary-chips" });
    for (const value of values.length ? values : ["未选择"]) this.staticChip(chips, value);
  }

  private facetSummaryLabels(): string[] {
    const labels: string[] = [];
    const includeTags = splitValues(this.params.includeTags);
    const excludeTags = splitValues(this.params.excludeTags);
    const includeLinks = splitValues(this.params.includeLinks);
    const excludeLinks = splitValues(this.params.excludeLinks);
    if (includeTags.length) labels.push(`包含 ${compactFacetValues("#", includeTags)}`);
    if (excludeTags.length) labels.push(`排除 ${compactFacetValues("#", excludeTags)}`);
    if (includeLinks.length) labels.push(`包含 ${compactFacetValues("[[", includeLinks)}`);
    if (excludeLinks.length) labels.push(`排除 ${compactFacetValues("[[", excludeLinks)}`);
    return labels.length ? labels : ["未选择标签/链接"];
  }

  private conditionSummaryLabels(): string[] {
    const conditions = this.getConditions();
    if (!conditions.length) return ["无字段条件"];
    const labels = conditions.slice(0, 3).map((condition) => this.conditionChipLabel(condition));
    if (conditions.length > 3) labels.push(`等 ${conditions.length} 个字段条件`);
    if (conditions.length > 1 || this.conditionLogic() === "or") {
      labels.unshift(this.conditionLogic() === "or" ? "任一条件满足 OR" : "全部条件满足 AND");
    }
    return labels;
  }

  private renderPaneButton(container: HTMLElement, pane: "config" | "preview", label: string): void {
    const button = container.createEl("button", {
      cls: `atom-prism-builder-pane-button${this.pane === pane ? " is-active" : ""}`,
      text: label,
      attr: { type: "button" }
    });
    button.addEventListener("click", () => {
      this.pane = pane;
      this.renderPreservingScroll();
    });
  }

  private renderSourceSettings(container: HTMLElement): void {
    const section = this.section(container, "数据与关联范围");
    this.dropdown(section, "原子类型", "atomType", [
      ["", "全部"],
      ["bill", "账单"],
      ["event", "事件"],
      ["task", "任务"],
      ["project", "项目"]
    ], true);
    this.dropdown(section, "关联范围", "scope", [
      ["all", "全部记录"],
      ["current-file", "只看当前文件"],
      ["linked-to-current", "记录链接了当前文件"],
      ["linked-to-target", "记录链接了指定页面"],
      ["linked-to-supertag", "记录链接了某类对象"]
    ], true);
    if (this.params.scope === "linked-to-target") {
      this.textWithSuggestions(section, "指定页面", "target", "[[目标笔记]] 或路径", this.linkSuggestions.map((item) => this.linkTextSuggestion(item)), true);
      section.createDiv({ cls: "atom-prism-builder-empty-note", text: "这是范围条件：只保留记录中直接出现该页面链接的原子。" });
    } else if (this.params.scope === "linked-to-supertag") {
      this.textWithSuggestions(section, "对象类型或标签", "target", "例如：钱包、wallet、项目", this.objectScopeSuggestions.map((item) => ({
        value: item.label,
        label: this.objectScopeSuggestionOptionLabel(item)
      })), true);
      section.createDiv({ cls: "atom-prism-builder-inline-note", text: "按对象标签/类型筛；不会排除同一记录上的其他对象链接。" });
    } else if (this.params.scope === "linked-to-current") {
      section.createDiv({ cls: "atom-prism-builder-inline-note", text: "动态范围；和下方“包含链接”不是同一个条件。" });
    } else if (this.params.scope === "current-file") {
      section.createDiv({ cls: "atom-prism-builder-inline-note", text: "只读取当前文件里的原子，不要求链接到当前文件。" });
    }
    if (this.linkRoleApplies()) {
      this.dropdown(section, "链接角色（高级）", "linkRole", [
        ["", "常规链接（排除来源证据）"],
        ["object", "对象用途"],
        ["wallet", "账单钱包位置"],
        ["unknown", "未分类"],
        ["source", "来源证据"]
      ], true);
      section.createDiv({ cls: "atom-prism-builder-inline-note", text: "高级项。目标是否为钱包/项目请用“记录链接了某类对象”。" });
    }
  }

  private renderFacetSettings(container: HTMLElement): void {
    const section = this.section(container, "标签与链接筛选");
    this.renderSelectedFacetChips(section);
    this.renderFacetTokenInput(section, "包含标签", "includeTags", "tag", "输入 #标签，空格或回车确认");
    this.renderFacetTokenInput(section, "排除标签", "excludeTags", "tag", "输入 !#标签 或标签，回车确认");
    this.renderFacetTokenInput(section, "包含链接", "includeLinks", "link", "输入 [[页面]] 或页面名，回车确认");
    this.renderFacetTokenInput(section, "排除链接", "excludeLinks", "link", "输入 ![[页面]] 或页面名，回车确认");
    section.createDiv({ cls: "atom-prism-builder-empty-note", text: "可像 Obsidian 一样粘贴多个：#餐饮 #会议 !#转账，或 [[页面]] ![[页面|显示文本]]。" });
    this.dropdown(section, "匹配方式", "match", [
      ["all", "同时匹配"],
      ["any", "任一匹配"]
    ]);
  }

  private renderSelectedFacetChips(container: HTMLElement): void {
    const selected = container.createDiv({ cls: "atom-prism-builder-selected-facets" });
    const pairs: Array<[string, string, "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks"]> = [
      ...splitValues(this.params.includeTags).map((value): [string, string, "includeTags"] => [`#${value}`, value, "includeTags"]),
      ...splitValues(this.params.excludeTags).map((value): [string, string, "excludeTags"] => [`排除 #${value}`, value, "excludeTags"]),
      ...splitValues(this.params.includeLinks).map((value): [string, string, "includeLinks"] => [`[[${value}]]`, value, "includeLinks"]),
      ...splitValues(this.params.excludeLinks).map((value): [string, string, "excludeLinks"] => [`排除 [[${value}]]`, value, "excludeLinks"])
    ];
    if (!pairs.length) {
      selected.createDiv({ cls: "atom-prism-builder-empty-note", text: "点击下方候选标签或链接后，会在这里显示已选条件。" });
      return;
    }
    for (const [label, value, key] of pairs) {
      this.removableChip(selected, label, () => this.removeValue(key, value));
    }
  }

  private renderFacetTokenInput(
    container: HTMLElement,
    label: string,
    key: "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks",
    dimension: "tag" | "link",
    placeholder: string
  ): void {
    const row = container.createDiv({ cls: "atom-prism-builder-token-row" });
    row.createDiv({ cls: "atom-prism-builder-token-label", text: label });
    const box = row.createDiv({ cls: `atom-prism-builder-token-box is-${dimension}` });
    for (const value of splitValues(this.params[key])) {
      const chip = box.createEl("button", {
        cls: `atom-prism-builder-chip atom-prism-builder-token is-${key.startsWith("exclude") ? "exclude" : "include"}`,
        text: `${prismFacetTokenLabel(value, dimension)} ×`,
        attr: { type: "button" }
      });
      chip.addEventListener("click", () => this.removeValue(key, value));
    }
    const input = box.createEl("input", {
      cls: "atom-prism-builder-token-input",
      attr: {
        type: "text",
        placeholder,
        "aria-label": label,
        list: `atom-prism-${key}-suggestions`
      }
    });
    const suggestions = dimension === "tag" ? this.tagSuggestions : this.linkSuggestions;
    const datalist = box.createEl("datalist", { attr: { id: `atom-prism-${key}-suggestions` } });
    for (const suggestion of suggestions) {
      if (dimension === "link") {
        const linkSuggestion = suggestion as PrismBuilderLinkSuggestion;
        datalist.createEl("option", {
          attr: { value: `[[${linkSuggestion.value}]]`, label: this.linkSuggestionOptionLabel(linkSuggestion) }
        });
        continue;
      }
      const tagSuggestion = suggestion as PrismBuilderTagSuggestion;
      datalist.createEl("option", {
        attr: { value: `#${tagSuggestion.label}`, label: this.tagSuggestionOptionLabel(tagSuggestion) }
      });
    }
    const commit = () => {
      const text = input.value.trim();
      if (!text) return;
      this.addFacetTokenText(key, dimension, text);
      input.value = "";
      this.renderPreservingScroll();
    };
    const suggestionButtons = this.renderFacetTokenSuggestions(row, key, dimension);
    let activeSuggestionIndex = -1;
    const setActiveSuggestion = (nextIndex: number) => {
      activeSuggestionIndex = suggestionButtons.length ? (nextIndex + suggestionButtons.length) % suggestionButtons.length : -1;
      suggestionButtons.forEach((button, index) => {
        button.toggleClass("is-active", index === activeSuggestionIndex);
        button.setAttr("aria-selected", index === activeSuggestionIndex ? "true" : "false");
      });
    };
    const commitActiveSuggestion = (): boolean => {
      const button = suggestionButtons[activeSuggestionIndex];
      const token = button?.dataset.prismToken;
      if (!token) return false;
      this.addFacetTokenText(key, dimension, token);
      input.value = "";
      this.renderPreservingScroll();
      return true;
    };
    input.addEventListener("keydown", (event) => {
      if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestionButtons.length) {
        event.preventDefault();
        setActiveSuggestion(activeSuggestionIndex + (event.key === "ArrowDown" ? 1 : -1));
        return;
      }
      if (event.key === "Enter" || event.key === "," || event.key === "，") {
        event.preventDefault();
        if (event.key === "Enter" && commitActiveSuggestion()) return;
        commit();
      }
      if (event.key === "Escape" && activeSuggestionIndex >= 0) {
        event.preventDefault();
        suggestionButtons.forEach((button) => {
          button.removeClass("is-active");
          button.setAttr("aria-selected", "false");
        });
        activeSuggestionIndex = -1;
      }
      if (event.key === " " && dimension === "tag") {
        event.preventDefault();
        commit();
      }
      if (event.key === "Backspace" && !input.value) {
        const values = splitValues(this.params[key]);
        if (values.length) {
          values.pop();
          this.setParam(key, values.join(", "));
          this.renderPreservingScroll();
        }
      }
    });
    input.addEventListener("blur", commit);
    input.addEventListener("paste", () => setTimeout(commit, 0));
  }

  private renderFacetTokenSuggestions(
    container: HTMLElement,
    key: "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks",
    dimension: "tag" | "link"
  ): HTMLButtonElement[] {
    const selected = new Set(splitValues(this.params[key]).map(normalizeFacetValue));
    const suggestions = dimension === "tag"
      ? this.tagSuggestions.filter((suggestion) => !selected.has(normalizeFacetValue(suggestion.label))).slice(0, 8)
      : this.linkSuggestions.filter((suggestion) => !selected.has(normalizeFacetValue(suggestion.value))).slice(0, 8);
    if (!suggestions.length) return [];
    const row = container.createDiv({ cls: `atom-prism-builder-token-suggestions is-${dimension}` });
    const buttons: HTMLButtonElement[] = [];
    for (const suggestion of suggestions) {
      const value = dimension === "tag"
        ? (suggestion as PrismBuilderTagSuggestion).label
        : (suggestion as PrismBuilderLinkSuggestion).value;
      const tokenText = this.facetSuggestionTokenText(key, dimension, value);
      const button = row.createEl("button", {
        cls: "atom-prism-builder-token-suggestion",
        text: this.facetSuggestionButtonLabel(dimension, suggestion),
        attr: { type: "button", "data-prism-token": tokenText, "aria-selected": "false" }
      });
      button.addEventListener("mouseenter", () => {
        buttons.forEach((item) => item.removeClass("is-active"));
        button.addClass("is-active");
      });
      button.addEventListener("click", () => {
        this.addFacetTokenText(key, dimension, tokenText);
        this.renderPreservingScroll();
      });
      buttons.push(button);
    }
    return buttons;
  }

  private facetSuggestionButtonLabel(
    dimension: "tag" | "link",
    suggestion: PrismBuilderTagSuggestion | PrismBuilderLinkSuggestion
  ): string {
    if (dimension === "tag") {
      const tag = suggestion as PrismBuilderTagSuggestion;
      const meta = [tag.count ? `${tag.count}` : "", tag.ownerApp, this.semanticConflictChip(tag)].filter(Boolean).join(" · ");
      return meta ? `#${tag.label} · ${meta}` : `#${tag.label}`;
    }
    const link = suggestion as PrismBuilderLinkSuggestion;
    const path = link.objectSourcePath || link.targetPath || link.value;
    const type = [link.supertag, link.objectType].filter(Boolean).join("/");
    const meta = [link.count ? `${link.count}` : "", compactPath(path, link.label), type, link.objectCandidateCount && link.objectCandidateCount > 1 ? `候选${link.objectCandidateCount}` : ""].filter(Boolean).join(" · ");
    return meta ? `[[${link.label}]] · ${meta}` : `[[${link.label}]]`;
  }

  private facetSuggestionTokenText(
    key: "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks",
    dimension: "tag" | "link",
    value: string
  ): string {
    const prefix = key.startsWith("exclude") ? "!" : "";
    return dimension === "tag" ? `${prefix}#${value}` : `${prefix}[[${value}]]`;
  }

  private renderValueFilterSettings(container: HTMLElement): void {
    const section = this.section(container, "字段条件");
    const conditions = this.getConditions();
    this.select(section, "条件逻辑", this.conditionLogic(), [
      ["and", "全部满足 AND"],
      ["or", "任一满足 OR"]
    ], (value) => {
      this.setConditions(conditions, value === "or" ? "or" : "and");
      this.renderPreservingScroll();
    });
    if (!conditions.length) section.createDiv({ cls: "atom-prism-builder-empty-note", text: "没有字段条件。应用预设中的隐藏条件会在这里显示。" });
    conditions.forEach((condition, index) => this.renderConditionRow(section, condition, index));
    const add = section.createEl("button", {
      cls: "atom-prism-builder-secondary",
      text: "添加条件",
      attr: { type: "button" }
    });
    add.addEventListener("click", () => {
      const next = this.getConditions();
      const field = this.defaultFilterField();
      const option = this.fieldOption(field);
      next.push(defaultPrismBuilderCondition(option));
      this.setConditions(next);
      this.renderPreservingScroll();
    });
    const group = section.createEl("button", {
      cls: "atom-prism-builder-secondary",
      text: "添加 OR 分组",
      attr: { type: "button" }
    });
    group.addEventListener("click", () => {
      const next = this.getConditions();
      if (!next.length) {
        const field = this.defaultFilterField();
        const option = this.fieldOption(field);
        next.push(defaultPrismBuilderCondition(option));
      }
      this.setConditions(next, "or");
      this.renderPreservingScroll();
    });
  }

  private renderConditionRow(container: HTMLElement, condition: PrismBuilderCondition, index: number): void {
    const row = container.createDiv({ cls: `atom-prism-builder-filter-row${condition.kind === "advanced" ? " is-advanced" : ""}` });
    if (condition.kind === "advanced") {
      row.createDiv({ cls: "atom-prism-builder-condition-static", text: condition.label || "高级条件" });
      row.createEl("code", { cls: "atom-prism-builder-condition-json", text: JSON.stringify(condition.condition) });
      this.renderConditionRemove(row, index);
      return;
    }
    const fieldOption = this.fieldOption(condition.field);
    const normalizedOperator = normalizePrismBuilderOperatorForField(condition.operator, fieldOption);
    if (normalizedOperator !== condition.operator) {
      const next = this.getConditions();
      next[index] = this.conditionForOperator({ ...condition, operator: normalizedOperator }, normalizedOperator, fieldOption);
      this.setConditions(next);
      this.schedulePreviewRefresh();
    }
    this.inlineSelect(row, condition.field, this.fieldSelectOptions(condition.field), (value) => {
      const next = this.getConditions();
      const option = this.fieldOption(value);
      const current = next[index];
      const fallback = defaultPrismBuilderCondition(option);
      const previous: PrismBuilderFieldCondition = current.kind === "field"
        ? current
        : fallback.kind === "field"
          ? fallback
          : { kind: "field", field: value, operator: "=", value: "" };
      const operator = normalizePrismBuilderOperatorForField(previous.operator, option);
      next[index] = this.conditionForOperator({
        ...previous,
        field: value,
        operator
      }, operator, option);
      this.setConditions(next);
      this.schedulePreviewRefresh();
      this.renderPreservingScroll();
    });
    this.inlineSelect(row, normalizedOperator, prismBuilderOperatorOptions(fieldOption), (value) => {
      const next = this.getConditions();
      const current = next[index];
      if (current.kind === "field") next[index] = this.conditionForOperator(current, value as PrismBuilderConditionOperator, fieldOption);
      this.setConditions(next);
      this.schedulePreviewRefresh();
      this.renderPreservingScroll();
    });
    this.renderConditionValueControl(row, { ...condition, operator: normalizedOperator }, index, fieldOption);
    this.renderConditionRemove(row, index);
    row.createDiv({ cls: "atom-prism-builder-field-meta", text: prismFieldMetadataLabel(fieldOption) });
  }

  private renderConditionValueControl(
    row: HTMLElement,
    condition: PrismBuilderFieldCondition,
    index: number,
    fieldOption: PrismFieldCatalogOption
  ): void {
    const mode = prismBuilderValueMode(condition.operator);
    if (mode === "none") {
      row.createDiv({
        cls: "atom-prism-builder-condition-static",
        text: condition.operator === "thisMonth" ? "保存时写入固定月份范围" : "无需输入"
      });
      return;
    }
    if (mode === "range") {
      const range = row.createDiv({ cls: "atom-prism-builder-condition-range" });
      const inputType = fieldOption.kind === "date" ? "date" : "number";
      const start = range.createEl("input", {
        cls: "atom-prism-builder-filter-value",
        attr: { type: inputType, value: this.conditionInputValue(condition.value ?? "", fieldOption) }
      });
      const end = range.createEl("input", {
        cls: "atom-prism-builder-filter-value",
        attr: { type: inputType, value: this.conditionInputValue(condition.valueEnd ?? "", fieldOption) }
      });
      const update = () => {
        const next = this.getConditions();
        const current = next[index];
        if (current.kind === "field") {
          next[index] = {
            ...current,
            value: this.conditionValueFromInput(start.value, fieldOption),
            valueEnd: this.conditionValueFromInput(end.value, fieldOption)
          };
          this.setConditions(next);
          this.schedulePreviewRefresh();
        }
      };
      start.addEventListener("input", update);
      end.addEventListener("input", update);
      return;
    }
    if (mode === "multi") {
      this.renderConditionMultiValueInput(row, condition, index, fieldOption);
      return;
    }
    if (mode === "days") {
      const input = row.createEl("input", {
        cls: "atom-prism-builder-filter-value",
        attr: { type: "number", min: "1", value: String(condition.days ?? condition.value ?? 30) }
      });
      input.addEventListener("input", () => {
        const next = this.getConditions();
        const current = next[index];
        if (current.kind === "field") {
          next[index] = { ...current, days: Number(input.value), value: input.value };
          this.setConditions(next);
          this.schedulePreviewRefresh();
        }
      });
      return;
    }
    const input = row.createEl("input", {
      cls: "atom-prism-builder-filter-value",
      attr: {
        type: this.singleConditionInputType(condition.operator, fieldOption),
        value: this.conditionInputValue(condition.value ?? "", fieldOption),
        list: fieldOption.uniqueValues.length ? `atom-prism-field-${index}` : ""
      }
    });
    if (fieldOption.uniqueValues.length) {
      const list = row.createEl("datalist", { attr: { id: `atom-prism-field-${index}` } });
      for (const value of fieldOption.uniqueValues) list.createEl("option", { attr: { value } });
    }
    input.addEventListener("input", () => {
      const next = this.getConditions();
      const current = next[index];
      if (current.kind === "field") {
        next[index] = { ...current, value: this.conditionValueFromInput(input.value, fieldOption) };
        this.setConditions(next);
        this.schedulePreviewRefresh();
      }
    });
  }

  private renderConditionMultiValueInput(
    row: HTMLElement,
    condition: PrismBuilderFieldCondition,
    index: number,
    fieldOption: PrismFieldCatalogOption
  ): void {
    const box = row.createDiv({ cls: "atom-prism-builder-condition-token-box" });
    const values = condition.values?.length ? condition.values : splitPrismBuilderValues(condition.value);
    for (const value of values) {
      const chip = box.createEl("button", {
        cls: "atom-prism-builder-chip atom-prism-builder-token",
        text: `${value} ×`,
        attr: { type: "button" }
      });
      chip.addEventListener("click", () => {
        const next = this.getConditions();
        const current = next[index];
        if (current.kind === "field") {
          next[index] = { ...current, values: values.filter((item) => item !== value) };
          this.setConditions(next);
          this.renderPreservingScroll();
        }
      });
    }
    const input = box.createEl("input", {
      cls: "atom-prism-builder-token-input",
      attr: {
        type: "text",
        placeholder: fieldOption.kind === "enum" ? "输入枚举值" : "输入值",
        list: `atom-prism-field-multi-${index}`
      }
    });
    const list = box.createEl("datalist", { attr: { id: `atom-prism-field-multi-${index}` } });
    for (const value of fieldOption.uniqueValues.filter((value) => !values.includes(value))) list.createEl("option", { attr: { value } });
    const commit = () => {
      const committed = splitPrismBuilderValues(input.value);
      if (!committed.length) return;
      const next = this.getConditions();
      const current = next[index];
      if (current.kind === "field") {
        next[index] = { ...current, values: [...new Set([...values, ...committed])] };
        this.setConditions(next);
        input.value = "";
        this.renderPreservingScroll();
      }
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === "," || event.key === "，") {
        event.preventDefault();
        commit();
      }
      if (event.key === "Backspace" && !input.value && values.length) {
        const next = this.getConditions();
        const current = next[index];
        if (current.kind === "field") {
          next[index] = { ...current, values: values.slice(0, -1) };
          this.setConditions(next);
          this.renderPreservingScroll();
        }
      }
    });
    input.addEventListener("blur", commit);
    input.addEventListener("paste", () => setTimeout(commit, 0));
  }

  private renderConditionRemove(row: HTMLElement, index: number): void {
    const remove = row.createEl("button", {
      cls: "atom-prism-builder-filter-remove",
      text: "移除",
      attr: { type: "button" }
    });
    remove.addEventListener("click", () => {
      const next = this.getConditions();
      next.splice(index, 1);
      this.setConditions(next);
      this.renderPreservingScroll();
    });
  }

  private renderTransformSettings(container: HTMLElement): void {
    const section = this.section(container, "聚合与呈现");
    this.dropdown(section, "聚合维度", "groupBy", [
      ["records", "不聚合"],
      ["day", "日期"],
      ["tag", "标签"],
      ["link", "链接"]
    ], true);
    this.dropdown(section, "统计方式", "measure", [
      ["count", "计数"],
      ["sum", "求和"],
      ["average", "平均"]
    ], true);
    if (this.params.measure !== "count") {
      this.dropdown(section, "数值字段", "valueField", this.numericFieldSelectOptions(this.params.valueField), false);
    }
    this.dropdown(section, "视图", "visual", [
      ["list", "列表"],
      ["timeline", "时间线"],
      ["heatmap", "热力图"],
      ["rank", "排行"],
      ["doughnut", "占比"],
      ["line", "趋势"]
    ], true);
    this.dropdown(section, "排序依据", "sortBy", this.sortSelectOptions(), false);
    this.dropdown(section, "排序方向", "sortOrder", [
      ["desc", "降序"],
      ["asc", "升序"]
    ], false);
    this.dropdown(section, "绝对值排序", "sortAbs", [
      ["", "按原值"],
      ["true", "按绝对值"]
    ], false);
    this.dropdown(section, "来源显示", "evidence", [
      ["", "跟随视图默认"],
      ["none", "不显示来源"],
      ["selected", "在条目内显示"],
      ["panel", "显示来源面板"]
    ], false);
    this.text(section, "标题", "title", "视图标题");
    this.text(section, "数量上限", "limit", "可留空");
  }

  private section(container: HTMLElement, title: string): HTMLElement {
    const section = container.createDiv({ cls: "atom-prism-builder-section" });
    section.createDiv({ cls: "atom-prism-builder-section-title", text: title });
    return section;
  }

  private dropdown(
    container: HTMLElement,
    label: string,
    key: string,
    options: Array<[string, string]>,
    rerender = false
  ): void {
    const current = this.params[key] ?? options[0]?.[0] ?? "";
    this.select(container, label, current, options, (value) => {
      this.setParam(key, value);
      this.normalize(key);
      if (rerender) this.renderPreservingScroll();
      else this.schedulePreviewRefresh();
    });
  }

  private select(
    container: HTMLElement,
    label: string,
    value: string,
    options: Array<[string, string]>,
    onChange: (value: string) => void
  ): void {
    new Setting(container).setName(label).addDropdown((dropdown) => {
      for (const [optionValue, optionLabel] of options) dropdown.addOption(optionValue, optionLabel);
      dropdown.setValue(value);
      dropdown.onChange(onChange);
    });
  }

  private inlineSelect(container: HTMLElement, value: string, options: Array<[string, string]>, onChange: (value: string) => void): void {
    const select = container.createEl("select");
    for (const [optionValue, optionLabel] of options) {
      select.createEl("option", { text: optionLabel, value: optionValue });
    }
    select.value = value;
    select.addEventListener("change", () => onChange(select.value));
  }

  private text(container: HTMLElement, label: string, key: string, placeholder: string, rerender = false): void {
    new Setting(container).setName(label).addText((text) => {
      text.setPlaceholder(placeholder);
      text.setValue(this.params[key] ?? "");
      text.onChange((value) => {
        this.setParam(key, value);
        if (rerender) this.renderPreservingScroll();
        else this.schedulePreviewRefresh();
      });
    });
  }

  private textWithSuggestions(
    container: HTMLElement,
    label: string,
    key: string,
    placeholder: string,
    suggestions: Array<string | PrismBuilderTextSuggestion>,
    rerender = false
  ): void {
    const listId = `atom-prism-${key}-scope-suggestions`;
    new Setting(container).setName(label).addText((text) => {
      text.setPlaceholder(placeholder);
      text.setValue(this.params[key] ?? "");
      text.inputEl.setAttr("list", listId);
      text.onChange((value) => {
        this.setParam(key, normalizePrismFacetStoredValue(value));
        if (rerender) this.renderPreservingScroll();
        else this.schedulePreviewRefresh();
      });
    });
    const list = container.createEl("datalist", { attr: { id: listId } });
    for (const suggestion of suggestions) {
      const value = typeof suggestion === "string" ? suggestion : suggestion.value;
      const label = typeof suggestion === "string" ? undefined : suggestion.label;
      list.createEl("option", { attr: { value, ...(label ? { label } : {}) } });
    }
  }

  private setParam(key: string, value: string, markDirty = true): void {
    const normalized = value.trim();
    if (normalized) this.params[key] = normalized;
    else delete this.params[key];
    if (markDirty) this.dirty = true;
  }

  private normalize(changed?: string): void {
    const visual = this.params.visual ?? "rank";
    const groupBy = this.params.groupBy ?? "tag";
    if (changed === "groupBy" && groupBy === "records" && ["rank", "doughnut", "heatmap", "line"].includes(visual)) {
      this.params.visual = "list";
    } else if (changed === "groupBy" && groupBy !== "day" && ["heatmap", "line"].includes(visual)) {
      this.params.visual = groupBy === "records" ? "list" : "rank";
    } else if (["heatmap", "line"].includes(visual)) {
      this.params.groupBy = "day";
    } else if (["rank", "doughnut"].includes(visual) && groupBy === "records") {
      this.params.groupBy = "tag";
    }
    if (this.params.scope !== "linked-to-target" && this.params.scope !== "linked-to-supertag") delete this.params.target;
    if (!this.linkRoleApplies()) delete this.params.linkRole;
    if (this.params.measure === "count") delete this.params.valueField;
    if (this.params.measure !== "count" && !this.params.valueField) this.params.valueField = this.defaultNumericField();
    if ((this.params.sortBy === "day" || this.params.sortBy === "recent") && ["rank", "doughnut"].includes(this.params.visual ?? "")) {
      this.params.sortBy = "value";
    }
  }

  private renderPreservingScroll(): void {
    const scroll = this.captureScrollState();
    this.render();
    this.restoreScrollState(scroll);
    requestAnimationFrame(() => {
      this.restoreScrollState(scroll);
    });
    setTimeout(() => this.restoreScrollState(scroll), 0);
  }

  private captureScrollState(): PrismBuilderScrollState {
    return {
      contentTop: this.contentEl.scrollTop,
      configTop: this.contentEl.querySelector<HTMLElement>(".atom-prism-builder-config")?.scrollTop ?? 0,
      previewTop: this.contentEl.querySelector<HTMLElement>(".atom-prism-builder-preview")?.scrollTop ?? 0
    };
  }

  private restoreScrollState(scroll: PrismBuilderScrollState): void {
    this.contentEl.scrollTop = scroll.contentTop;
    const config = this.contentEl.querySelector<HTMLElement>(".atom-prism-builder-config");
    const preview = this.contentEl.querySelector<HTMLElement>(".atom-prism-builder-preview");
    if (config) config.scrollTop = scroll.configTop;
    if (preview) preview.scrollTop = scroll.previewTop;
  }

  private schedulePreviewRefresh(delayMs = 150): void {
    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => {
      this.previewTimer = null;
      void this.refreshPreview();
    }, delayMs);
  }

  private async refreshPreview(): Promise<void> {
    const generation = ++this.generation;
    const host = this.previewHost;
    const metaHost = this.previewMetaHost;
    const facetsHost = this.facetsHost;
    const sourceHost = this.sourceHost;
    if (!host || !metaHost || !facetsHost || !sourceHost) return;
    host.empty();
    metaHost.empty();
    facetsHost.empty();
    sourceHost.setText("");
    try {
      const spec = parsePrismParams(this.params);
      sourceHost.setText(serializePrismBlock(spec));
      const result = await executePrism(this.plugin.runtime.store, spec, {
        currentPath: this.plugin.app.workspace.getActiveFile?.()?.path,
        sampleSize: 500,
        traceSampleSize: 8
      });
      if (generation !== this.generation) return;
      if (this.updateFieldCatalog(result)) {
        this.renderPreservingScroll();
        return;
      }
      if (this.updateFacetSuggestionCatalog(result)) {
        this.renderPreservingScroll();
        return;
      }
      this.renderPreviewSemantics(metaHost, result);
      this.renderFacetOptions(facetsHost, result);
      renderPrismResult(host, this.plugin.app, result);
    } catch (error) {
      if (generation !== this.generation) return;
      host.createDiv({
        cls: "atom-prism-builder-error",
        text: error instanceof Error ? error.message : String(error)
      });
    }
  }

  private renderFacetOptions(container: HTMLElement, result: PrismExecutionResultV1): void {
    const buckets = result.facetBuckets;
    for (const dimension of ["tag", "link"] as const) {
      const matching = buckets.filter((bucket) => bucket.dimension === dimension).slice(0, 12);
      if (!matching.length) continue;
      const section = container.createDiv({ cls: "atom-prism-builder-candidate-group" });
      section.createDiv({
        cls: "atom-prism-builder-section-title",
        text: dimension === "tag" ? "可用标签" : "可用链接"
      });
      const choices = section.createDiv({ cls: "atom-prism-builder-candidates" });
      for (const bucket of matching) {
        const key = dimension === "tag" ? "includeTags" : "includeLinks";
        const linkSuggestion = dimension === "link" ? this.linkSuggestionForBucket(bucket) : undefined;
        const value = linkSuggestion?.value ?? bucket.label;
        const selected = this.hasValue(key, value) || this.hasValue(key, bucket.label);
        const button = choices.createEl("button", {
          cls: `atom-prism-builder-candidate${selected ? " is-active" : ""}`,
          text: selected
            ? `已选 ${dimension === "tag" ? `#${bucket.label}` : this.linkSuggestionButtonLabel(linkSuggestion, bucket.label)}`
            : dimension === "tag"
              ? `#${bucket.label} (${bucket.count})`
              : this.linkSuggestionButtonLabel(linkSuggestion, bucket.label),
          attr: { type: "button" }
        });
        button.addEventListener("click", () => {
          this.toggleInclude(key, value);
          this.renderPreservingScroll();
        });
      }
    }
  }

  private renderPreviewSemantics(container: HTMLElement, result: PrismExecutionResultV1): void {
    const metrics = container.createDiv({ cls: "atom-prism-builder-step-counts" });
    const outputCount = result.spec.transform.kind === "group" ? result.buckets.length : result.records.length;
    const outputUnit = result.spec.transform.kind === "group" ? "桶" : "条";
    const rows: Array<[string, string]> = [
      ["源", `${result.trace.selected.count} 条`],
      ["范围", `${result.trace.scoped.count} 条`],
      ["候选面", `${result.facetBuckets.length} 桶`],
      ["条件后", `${result.trace.filtered.count} 条`],
      ["输出", `${outputCount} ${outputUnit}`]
    ];
    for (const [label, value] of rows) {
      const step = metrics.createDiv({ cls: "atom-prism-builder-step-count" });
      step.createSpan({ cls: "atom-prism-builder-step-count-label", text: label });
      step.createSpan({ cls: "atom-prism-builder-step-count-value", text: value });
    }
    const notes = [
      `执行顺序：${this.executionFlowSteps().join(" -> ")}`,
      ...result.trace.diagnostics.filter((diagnostic) => diagnostic.severity === "warning").map((diagnostic) => diagnostic.message)
    ];
    if (!notes.length) return;
    const noteHost = container.createDiv({ cls: "atom-prism-builder-preview-notes" });
    for (const note of notes) noteHost.createDiv({ cls: "atom-prism-builder-preview-note", text: note });
    this.renderSemanticTrace(container, result);
  }

  private renderSemanticTrace(container: HTMLElement, result: PrismExecutionResultV1): void {
    const traces = result.trace.recordTraces.slice(0, 8);
    if (!traces.length) return;
    const details = container.createEl("details", {
      cls: "atom-prism-builder-trace",
      attr: { "data-debug-surface": "prism-sample-trace" }
    });
    details.createEl("summary", { text: "高级排查：样本解释" });
    const list = details.createDiv({ cls: "atom-prism-builder-trace-list" });
    for (const trace of traces) {
      const row = list.createDiv({ cls: `atom-prism-builder-trace-row ${trace.included ? "is-included" : "is-excluded"}` });
      const header = row.createDiv({ cls: "atom-prism-builder-trace-header" });
      header.createSpan({ cls: "atom-prism-builder-trace-status", text: trace.included ? "包含" : `排除: ${this.traceStageLabel(trace.excludedAt)}` });
      header.createSpan({ cls: "atom-prism-builder-trace-title", text: trace.displayText || trace.atomId });
      row.createDiv({ cls: "atom-prism-builder-trace-meta", text: `${trace.sourcePath}${trace.line ? `:${trace.line}` : ""}` });
      const reasons = [
        trace.scope,
        ...trace.provenance,
        ...trace.facets,
        ...trace.filters,
        ...trace.conditions
      ].filter((reason) => reason.status !== "skipped").slice(0, 8);
      const reasonHost = row.createDiv({ cls: "atom-prism-builder-trace-reasons" });
      for (const reason of reasons) {
        const reasonEl = reasonHost.createDiv({ cls: `atom-prism-builder-trace-reason is-${reason.status}` });
        reasonEl.createSpan({ cls: "atom-prism-builder-trace-stage", text: this.traceStageLabel(reason.stage) });
        reasonEl.createSpan({ cls: "atom-prism-builder-trace-label", text: reason.detail ? `${reason.label} · ${reason.detail}` : reason.label });
      }
    }
  }

  private traceStageLabel(stage: string | undefined): string {
    if (stage === "scope") return "范围";
    if (stage === "provenance") return "解析";
    if (stage === "facet") return "标签/链接";
    if (stage === "filter") return "字段";
    if (stage === "condition") return "条件";
    return "未命中";
  }

  private updateFieldCatalog(result: PrismExecutionResultV1): boolean {
    const records = result.trace.scoped.records.length ? result.trace.scoped.records : result.trace.selected.records;
    const options = collectPrismFieldCatalog(records, this.projectionFieldMetadata);
    const numeric = options.filter((option) => option.kind === "number" || option.numericCount > 0);
    const required = new Set([
      this.params.valueField,
      ...this.getConditions().filter((condition): condition is PrismBuilderFieldCondition => condition.kind === "field").map((condition) => condition.field)
    ].filter((value): value is string => !!value));
    for (const field of required) {
      if (!options.some((option) => option.field === field)) {
        options.push(...ensurePrismFieldOption([], field, this.projectionFieldMetadata));
      }
      if (!numeric.some((option) => option.field === field) && field === this.params.valueField) {
        numeric.push(...ensurePrismFieldOption([], field, this.projectionFieldMetadata));
      }
    }
    sortPrismFieldCatalog(options);
    sortPrismFieldCatalog(numeric);
    const signature = JSON.stringify({
      fields: options.map((option) => [option.field, option.kind, option.count, option.numericCount, option.dateCount]),
      numeric: numeric.map((option) => [option.field, option.kind, option.count, option.numericCount])
    });
    if (signature === this.fieldSignature) return false;
    this.fieldOptions = options;
    this.numericFieldOptions = numeric;
    this.fieldSignature = signature;
    return true;
  }

  private updateFacetSuggestionCatalog(result: PrismExecutionResultV1): boolean {
    const tagRows = result.facetBuckets
      .filter((bucket) => bucket.dimension === "tag")
      .map((bucket) => ({ label: bucket.label, count: bucket.count }))
      .slice(0, 60);
    const tags = this.mergeProtocolTagSuggestions(tagRows);
    const links = result.facetBuckets
      .filter((bucket) => bucket.dimension === "link")
      .map((bucket) => this.linkSuggestionFromBucket(bucket))
      .slice(0, 60);
    const signature = JSON.stringify({ tags, links });
    if (signature === this.facetSignature) return false;
    this.tagSuggestions = tags;
    this.linkSuggestions = links;
    this.facetSignature = signature;
    return true;
  }

  private linkSuggestionFromBucket(bucket: PrismExecutionResultV1["facetBuckets"][number]): PrismBuilderLinkSuggestion {
    const links = bucket.items.flatMap((item) => item.facetLinks).filter((link) => link.key === bucket.key);
    const link = links.find((candidate) => candidate.objectSourcePath) ?? links[0];
    const stableValue = link?.objectSourcePath || link?.targetPath || bucket.label;
    return {
      label: bucket.label,
      value: normalizePrismFacetStoredValue(stableValue),
      count: bucket.count,
      targetPath: link?.targetPath,
      role: link?.role,
      objectSourcePath: link?.objectSourcePath,
      objectType: link?.objectType,
      supertag: link?.supertag,
      objectMatchBasis: link?.objectMatchBasis,
      objectCandidateCount: link?.objectCandidateCount
    };
  }

  private linkSuggestionForBucket(bucket: PrismExecutionResultV1["facetBuckets"][number]): PrismBuilderLinkSuggestion | undefined {
    return this.linkSuggestions.find((suggestion) => normalizeFacetValue(suggestion.value) === normalizeFacetValue(this.linkSuggestionFromBucket(bucket).value))
      ?? this.linkSuggestions.find((suggestion) => suggestion.label === bucket.label && suggestion.count === bucket.count);
  }

  private linkTextSuggestion(suggestion: PrismBuilderLinkSuggestion): PrismBuilderTextSuggestion {
    return {
      value: suggestion.value,
      label: this.linkSuggestionOptionLabel(suggestion)
    };
  }

  private linkSuggestionOptionLabel(suggestion: PrismBuilderLinkSuggestion): string {
    const parts = [
      `${suggestion.count} 条`,
      suggestion.objectSourcePath || suggestion.targetPath,
      [suggestion.supertag, suggestion.objectType].filter(Boolean).join("/"),
      suggestion.objectMatchBasis ? `依据:${objectIdentityBasisLabel(suggestion.objectMatchBasis)}` : "",
      suggestion.objectCandidateCount && suggestion.objectCandidateCount > 1 ? `候选:${suggestion.objectCandidateCount}` : ""
    ].filter(Boolean);
    return parts.join(" · ");
  }

  private linkSuggestionButtonLabel(suggestion: PrismBuilderLinkSuggestion | undefined, fallback: string): string {
    if (!suggestion) return `[[${fallback}]]`;
    const type = [suggestion.supertag, suggestion.objectType].filter(Boolean).join("/");
    const path = suggestion.objectSourcePath || suggestion.targetPath || suggestion.value;
    const ambiguity = suggestion.objectCandidateCount && suggestion.objectCandidateCount > 1 ? ` · 候选${suggestion.objectCandidateCount}个` : "";
    return `[[${suggestion.label}]] (${suggestion.count}) · ${path}${type ? ` · ${type}` : ""}${ambiguity}`;
  }

  private mergeProtocolTagSuggestions(rows: PrismBuilderTagSuggestion[]): PrismBuilderTagSuggestion[] {
    const byLabel = new Map<string, PrismBuilderTagSuggestion>();
    for (const row of rows) {
      const label = normalizePrismFacetStoredValue(row.label);
      if (!label) continue;
      byLabel.set(label, { ...row, label });
    }
    for (const suggestion of this.protocolTagSuggestions()) {
      const existing = byLabel.get(suggestion.label);
      byLabel.set(suggestion.label, existing ? { ...suggestion, count: existing.count } : suggestion);
    }
    return [...byLabel.values()]
      .sort((left, right) => right.count - left.count || Number(Boolean(right.ownerApp)) - Number(Boolean(left.ownerApp)) || left.label.localeCompare(right.label, "zh-CN"))
      .slice(0, 80);
  }

  private protocolTagSuggestions(): PrismBuilderTagSuggestion[] {
    const byLabel = new Map<string, PrismBuilderTagSuggestion>();
    const definitions = protocolTokenDefinitionsFromSemanticDefinitions(this.plugin.runtime.applicationContracts.semanticDefinitions());
    for (const definition of definitions.filter((item) => item.kind === "tag")) {
      for (const alias of definition.aliases) {
        const label = normalizePrismFacetStoredValue(alias);
        if (!label) continue;
        byLabel.set(label, {
          label,
          count: 0,
          token: definition.token,
          ownerApp: definition.ownerApp,
          namespace: definition.namespace,
          contractId: definition.contractId,
          kind: definition.kind,
          source: definition.source,
          ...this.semanticConflictMarker(label, ["protocol-token", "protocol-alias"])
        });
      }
    }
    return [...byLabel.values()];
  }

  private tagSuggestionOptionLabel(suggestion: PrismBuilderTagSuggestion): string {
    const parts = [
      `${suggestion.count} 条`,
      suggestion.ownerApp ? "协议标签" : "",
      suggestion.ownerApp,
      suggestion.namespace && suggestion.namespace !== suggestion.ownerApp ? suggestion.namespace : "",
      this.semanticConflictChip(suggestion)
    ].filter(Boolean);
    return parts.join(" · ");
  }

  private async refreshObjectScopeSuggestions(): Promise<void> {
    const byLabel = new Map<string, PrismBuilderObjectScopeSuggestion>();
    const upsert = (value: string | undefined, patch: Partial<PrismBuilderObjectScopeSuggestion> = {}) => {
      const label = normalizePrismFacetStoredValue(value ?? "");
      if (!label) return;
      const existing = byLabel.get(label) ?? { label, count: 0 };
      byLabel.set(label, { ...existing, ...patch, label, count: patch.count ?? existing.count });
    };
    try {
      for (const object of await this.plugin.runtime.store.queryObjects({})) {
        for (const value of [object.supertag, object.objectType]) {
          const label = normalizePrismFacetStoredValue(value ?? "");
          if (!label) continue;
          const existing = byLabel.get(label);
          upsert(label, { count: (existing?.count ?? 0) + 1, objectType: object.objectType, supertag: object.supertag });
        }
      }
    } catch {
      // Suggestions are an affordance only; the scope itself is validated by the executor.
    }
    for (const definition of this.plugin.runtime.applicationContracts.semanticDefinitions().objectDefinitions) {
      for (const label of [definition.objectType, ...definition.supertags]) {
        upsert(label, {
          objectType: definition.objectType,
          supertag: definition.supertags[0],
          ownerApp: definition.ownerApp,
          namespace: definition.namespace,
          contractId: definition.contractId,
          source: definition.source,
          ...this.semanticConflictMarker(label, ["object-type", "object-supertag"])
        });
      }
    }
    for (const fallback of this.objectScopeSuggestions) {
      if (!byLabel.has(fallback.label)) {
        upsert(fallback.label, fallback);
      }
    }
    this.objectScopeSuggestions = [...byLabel.values()]
      .sort((left, right) => right.count - left.count || Number(Boolean(right.ownerApp)) - Number(Boolean(left.ownerApp)) || left.label.localeCompare(right.label, "zh-CN"))
      .slice(0, 40);
  }

  private objectScopeSuggestionOptionLabel(suggestion: PrismBuilderObjectScopeSuggestion): string {
    const identity = [suggestion.supertag, suggestion.objectType].filter(Boolean).join("/");
    const parts = [
      `${suggestion.count} 对象`,
      suggestion.ownerApp ? `owner:${suggestion.ownerApp}` : "",
      identity && identity !== suggestion.label ? identity : "",
      this.semanticConflictChip(suggestion)
    ].filter(Boolean);
    return parts.join(" · ");
  }

  private semanticConflictMarker(
    value: string | undefined,
    kinds: ContractSemanticConflictKind[]
  ): PrismBuilderSemanticConflictMarker {
    const key = semanticConflictKey(value);
    if (!key) return {};
    const conflicts = this.plugin.runtime.applicationContracts.semanticConflicts()
      .filter((conflict) => conflict.key === key && kinds.includes(conflict.kind));
    if (!conflicts.length) return {};
    return {
      semanticConflictCount: conflicts.length,
      semanticConflictKinds: uniqueSorted(conflicts.map((conflict) => conflict.kind)),
      semanticConflictOwners: uniqueSorted(conflicts.flatMap((conflict) => conflict.ownerApps)),
      semanticConflictMessages: conflicts.map((conflict) => conflict.message)
    };
  }

  private semanticConflictChip(marker: PrismBuilderSemanticConflictMarker): string {
    if (!marker.semanticConflictCount) return "";
    const owners = marker.semanticConflictOwners?.slice(0, 3).join("/") || "owner";
    return `语义冲突:${owners}`;
  }

  private linkRoleApplies(): boolean {
    const scope = this.params.scope ?? "all";
    return scope === "linked-to-current"
      || scope === "linked-to-target"
      || this.params.groupBy === "link"
      || Boolean(this.params.includeLinks || this.params.excludeLinks);
  }

  private toggleInclude(key: "includeTags" | "includeLinks", value: string): void {
    const values = splitValues(this.params[key]);
    const normalized = normalizeFacetValue(value);
    const next = values.some((item) => normalizeFacetValue(item) === normalized)
      ? values.filter((item) => normalizeFacetValue(item) !== normalized)
      : [...values, value];
    this.setParam(key, next.join(", "));
  }

  private addFacetTokenText(
    key: "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks",
    dimension: "tag" | "link",
    text: string
  ): void {
    const tokens = dimension === "tag" ? parsePrismTagTokenText(text) : parsePrismLinkTokenText(text);
    if (!tokens.length) return;
    let includeKey: "includeTags" | "includeLinks" = dimension === "tag" ? "includeTags" : "includeLinks";
    let excludeKey: "excludeTags" | "excludeLinks" = dimension === "tag" ? "excludeTags" : "excludeLinks";
    const defaultMode = key.startsWith("exclude") ? "exclude" : "include";
    for (const token of tokens) {
      const mode = token.mode ?? defaultMode;
      const targetKey = mode === "exclude" ? excludeKey : includeKey;
      this.addFacetValue(targetKey, token.value);
    }
  }

  private addFacetValue(key: "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks", value: string): void {
    const normalized = normalizeFacetValue(value);
    if (!normalized) return;
    const values = splitValues(this.params[key]);
    if (!values.some((item) => normalizeFacetValue(item) === normalized)) {
      this.setParam(key, [...values, normalizePrismFacetStoredValue(value)].join(", "));
    }
  }

  private removeValue(key: "includeTags" | "excludeTags" | "includeLinks" | "excludeLinks", value: string): void {
    const normalized = normalizeFacetValue(value);
    this.setParam(key, splitValues(this.params[key]).filter((item) => normalizeFacetValue(item) !== normalized).join(", "));
    this.renderPreservingScroll();
  }

  private hasValue(key: "includeTags" | "includeLinks", value: string): boolean {
    const normalized = normalizeFacetValue(value);
    return splitValues(this.params[key]).some((item) => normalizeFacetValue(item) === normalized);
  }

  private getConditions(): PrismBuilderCondition[] {
    const filters = Object.entries(this.params)
      .filter(([key]) => /^filter(?:\.\d+)?$/i.test(key))
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, value]) => parsePrismBuilderValueFilter(value))
      .filter((filter): filter is PrismValueFilterV1 => !!filter);
    let condition: PrismConditionV1 | undefined;
    if (this.params.condition?.trim()) {
      try {
        condition = JSON.parse(this.params.condition) as PrismConditionV1;
      } catch {
        condition = undefined;
      }
    }
    return parsePrismBuilderConditions({
      filters,
      condition,
      conditionLogic: this.conditionLogic()
    }, { fieldOptions: this.conditionFieldOptions() }).conditions;
  }

  private setConditions(conditions: PrismBuilderCondition[], logic = this.conditionLogic()): void {
    for (const key of Object.keys(this.params)) {
      if (/^filter(?:\.\d+)?$/i.test(key)) delete this.params[key];
    }
    delete this.params.condition;
    delete this.params.conditionLogic;
    const compiled = compilePrismBuilderConditions(conditions, {
      logic,
      fieldOptions: this.conditionFieldOptions()
    });
    if (compiled.condition) {
      const flat = this.flattenConditionForParams(compiled.condition);
      if (flat) {
        if (flat.logic === "or") this.params.conditionLogic = "or";
        flat.filters.forEach((filter, index) => {
          this.params[`filter.${index + 1}`] = serializePrismBuilderValueFilter(filter);
        });
      } else {
        this.params.condition = JSON.stringify(compiled.condition);
      }
    } else {
      compiled.filters?.forEach((filter, index) => {
        this.params[`filter.${index + 1}`] = serializePrismBuilderValueFilter(filter);
      });
      if (logic === "or" && compiled.filters && compiled.filters.length > 1) this.params.conditionLogic = "or";
    }
    this.dirty = true;
  }

  private flattenConditionForParams(condition: PrismConditionV1): { logic: PrismConditionLogicV1; filters: PrismValueFilterV1[] } | null {
    if (condition.kind !== "group") return null;
    const filters: PrismValueFilterV1[] = [];
    for (const child of condition.children) {
      if (child.kind !== "rule") return null;
      filters.push({ field: child.field, operator: child.operator, value: child.value });
    }
    return { logic: condition.logic, filters };
  }

  private conditionFieldOptions(): PrismFieldCatalogOption[] {
    return this.fieldOptions.length ? this.fieldOptions : fallbackPrismFieldCatalog(this.projectionFieldMetadata);
  }

  private fieldSelectOptions(current?: string): Array<[string, string]> {
    const options = this.fieldOptions.length ? this.fieldOptions : fallbackPrismFieldCatalog(this.projectionFieldMetadata);
    return ensurePrismFieldOption(options, current, this.projectionFieldMetadata).map((option) => [option.field, this.builderFieldOptionLabel(option)]);
  }

  private numericFieldSelectOptions(current?: string): Array<[string, string]> {
    const options = this.numericFieldOptions.length ? this.numericFieldOptions : fallbackPrismNumericFieldCatalog(this.projectionFieldMetadata);
    return ensurePrismFieldOption(options, current, this.projectionFieldMetadata).map((option) => [option.field, this.builderFieldOptionLabel(option)]);
  }

  private builderFieldOptionLabel(option: PrismFieldCatalogOption): string {
    const name = option.label && option.label !== option.field ? `${option.label} (${option.field})` : option.field;
    return `${name} · ${fieldKindLabel(option.kind)}`;
  }

  private defaultNumericField(): string {
    return this.numericFieldOptions[0]?.field ?? "amount";
  }

  private defaultFilterField(): string {
    return this.fieldOptions[0]?.field ?? this.numericFieldOptions[0]?.field ?? "amount";
  }

  private conditionLogic(): "and" | "or" {
    if (this.params.conditionLogic?.trim().toLowerCase() === "or") return "or";
    if (this.params.condition?.trim()) {
      try {
        const condition = JSON.parse(this.params.condition) as PrismConditionV1;
        if (condition.kind === "group" && condition.logic === "or") return "or";
      } catch {
        return "and";
      }
    }
    return "and";
  }

  private conditionForOperator(
    condition: PrismBuilderFieldCondition,
    operator: PrismBuilderConditionOperator,
    option: PrismFieldCatalogOption
  ): PrismBuilderFieldCondition {
    const fallback = defaultPrismBuilderCondition({ ...option, field: condition.field });
    const fallbackValue = fallback.kind === "field" ? fallback.value ?? "" : "";
    const base: PrismBuilderFieldCondition = { ...condition, operator };
    const mode = prismBuilderValueMode(operator);
    if (mode === "none") return { kind: "field", field: condition.field, operator };
    if (mode === "range") {
      const startValue = this.conditionValueOrFallback(condition.value, fallbackValue, option);
      return {
        ...base,
        value: startValue,
        valueEnd: this.conditionValueOrFallback(condition.valueEnd ?? condition.value, option.kind === "number" ? "0" : this.todayInput(), option)
      };
    }
    if (mode === "multi") {
      const values = condition.values?.length ? condition.values : splitPrismBuilderValues(condition.value);
      return { ...base, values: values.length ? values : option.uniqueValues.slice(0, 1), value: undefined, valueEnd: undefined };
    }
    if (mode === "days") {
      const days = condition.days ?? (Number(condition.value) || 30);
      return { ...base, days, value: String(days), valueEnd: undefined, values: undefined };
    }
    return {
      ...base,
      value: this.conditionValueOrFallback(condition.value, fallbackValue, option),
      valueEnd: undefined,
      values: undefined,
      days: undefined
    };
  }

  private conditionValueOrFallback(
    value: string | undefined,
    fallback: string,
    option: PrismFieldCatalogOption
  ): string {
    const raw = value ?? "";
    if (option.kind === "date") return this.conditionInputValue(raw, option) ? raw : fallback;
    if (option.kind === "number") return raw.trim() && Number.isFinite(Number(raw)) ? raw : fallback;
    return value ?? fallback;
  }

  private singleConditionInputType(
    operator: PrismBuilderConditionOperator,
    option: PrismFieldCatalogOption
  ): "text" | "number" | "date" {
    if (operator === "underFolder") return "text";
    return prismFilterInputType(option);
  }

  private conditionInputValue(value: string, option: PrismFieldCatalogOption): string {
    return option.kind === "date" ? prismFilterInputValue(value, option) : value;
  }

  private conditionValueFromInput(value: string, option: PrismFieldCatalogOption): string {
    if (option.kind === "path") return normalizePrismBuilderPath(value);
    return option.kind === "date" ? prismFilterValueFromInput(value, option) : value.trim();
  }

  private todayInput(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private sortSelectOptions(): Array<[string, string]> {
    const visual = this.params.visual ?? "rank";
    if (visual === "list" || visual === "timeline") return [["recent", "最近时间"], ["value", "数值"], ["label", "标题"]];
    if (visual === "heatmap" || visual === "line") return [["day", "日期"], ["value", "数值"]];
    return [["value", "数值"], ["count", "数量"], ["label", "名称"]];
  }

  private fieldOption(field: string | undefined): PrismFieldCatalogOption {
    const value = field?.trim() || this.defaultFilterField();
    return ensurePrismFieldOption(this.fieldOptions.length ? this.fieldOptions : fallbackPrismFieldCatalog(this.projectionFieldMetadata), value, this.projectionFieldMetadata)
      .find((option) => option.field === value)
      ?? fallbackPrismFieldCatalog(this.projectionFieldMetadata)[0];
  }

  private conditionChipLabel(condition: PrismBuilderCondition): string {
    return prismBuilderConditionLabel(condition, condition.kind === "field" ? this.fieldOption(condition.field) : undefined);
  }

  private renderExecutionFlow(container: HTMLElement): void {
    const flow = container.createDiv({ cls: "atom-prism-builder-execution-flow" });
    flow.createDiv({ cls: "atom-prism-builder-flow-title", text: "执行链路" });
    const row = flow.createDiv({ cls: "atom-prism-builder-flow-steps" });
    this.executionFlowSteps().forEach((step, index) => {
      if (index) row.createSpan({ cls: "atom-prism-builder-flow-separator", text: "->" });
      row.createSpan({ cls: "atom-prism-builder-flow-step", text: step });
    });
  }

  private executionFlowSteps(): string[] {
    const steps = [this.atomTypeLabel(this.params.atomType), this.scopeFlowLabel()];
    const tagFlow = this.facetFlowLabel("标签", "#", splitValues(this.params.includeTags), splitValues(this.params.excludeTags));
    const linkFlow = this.facetFlowLabel("链接", "[[", splitValues(this.params.includeLinks), splitValues(this.params.excludeLinks));
    if (tagFlow) steps.push(tagFlow);
    if (linkFlow) steps.push(linkFlow);
    const conditions = this.getConditions();
    if (conditions.length === 1) steps.push(this.conditionChipLabel(conditions[0]));
    else if (conditions.length > 1) steps.push(`${conditions.length} 个字段条件 · ${this.conditionLogic().toUpperCase()}`);
    steps.push(this.groupLabel());
    return steps.filter(Boolean);
  }

  private scopeFlowLabel(): string {
    const scope = this.params.scope ?? "all";
    if (scope === "linked-to-supertag") return `链接到 ${this.params.target || "某类"} 对象`;
    return this.scopeLabel(scope);
  }

  private facetFlowLabel(label: string, prefix: "#" | "[[", includes: string[], excludes: string[]): string {
    const parts: string[] = [];
    if (includes.length) parts.push(`包含 ${compactFacetValues(prefix, includes)}`);
    if (excludes.length) parts.push(`排除 ${compactFacetValues(prefix, excludes)}`);
    return parts.length ? `${label}: ${parts.join("；")}` : "";
  }

  private renderSemanticWarnings(container: HTMLElement): void {
    const warnings = this.semanticWarnings();
    if (!warnings.length) return;
    const host = container.createDiv({ cls: "atom-prism-builder-semantic-warnings" });
    for (const warning of warnings) host.createDiv({ cls: "atom-prism-builder-semantic-warning", text: warning });
  }

  private semanticWarnings(): string[] {
    const warnings: string[] = [];
    const scope = this.params.scope ?? "all";
    const includeLinks = splitValues(this.params.includeLinks);
    const currentPath = this.plugin.app.workspace.getActiveFile?.()?.path ?? "";
    if (scope === "linked-to-current" && currentPath && includeLinks.some((link) => targetsOverlap(link, currentPath))) {
      warnings.push("“链接到当前文件”和“包含同一当前文件链接”会叠加为 AND 条件，通常是重复筛选。");
    }
    if (scope === "linked-to-supertag") {
      warnings.push("对象范围只要求记录直接链接到这类对象；同一条记录仍可同时链接项目、人物或其他对象。");
      const marker = this.semanticConflictMarker(this.params.target, ["object-type", "object-supertag"]);
      if (marker.semanticConflictCount) {
        warnings.push(`对象范围「${this.params.target}」存在语义 owner 冲突：${this.semanticConflictChip(marker)}。`);
      }
    }
    if (this.params.linkRole === "wallet") {
      warnings.push("“账单钱包角色”来自 parser 的账单链接位置约定；若要按目标对象是否为钱包筛选，请使用“链接到某类对象”。");
    }
    if (!this.params.linkRole && this.linkRoleApplies()) {
      warnings.push("常规角色默认不包含 SOURCE 来源证据链接；需要证据链接时请明确选择“来源证据”。");
    }
    for (const tag of [...new Set([...splitValues(this.params.includeTags), ...splitValues(this.params.excludeTags)])]) {
      const marker = this.semanticConflictMarker(tag, ["protocol-token", "protocol-alias"]);
      if (marker.semanticConflictCount) {
        warnings.push(`标签 #${tag} 存在协议 owner 冲突：${this.semanticConflictChip(marker)}。`);
      }
    }
    for (const target of [...new Set([...includeLinks, ...splitValues(this.params.excludeLinks), this.params.scope === "linked-to-target" ? this.params.target : ""].filter(Boolean))]) {
      const matches = this.linkSuggestions.filter((suggestion) =>
        targetsOverlap(target, suggestion.value)
        || targetsOverlap(target, suggestion.label)
        || Boolean(suggestion.objectSourcePath && targetsOverlap(target, suggestion.objectSourcePath))
      );
      const uniqueTargets = new Set(matches.map((suggestion) => suggestion.objectSourcePath || suggestion.targetPath || suggestion.value));
      const maxCandidates = Math.max(0, ...matches.map((suggestion) => suggestion.objectCandidateCount ?? 0));
      if (uniqueTargets.size > 1 || maxCandidates > 1) {
        warnings.push(`链接 [[${target}]] 可能匹配多个对象；建议选择带完整路径的候选项以消除歧义。`);
      }
    }
    return warnings;
  }

  private appPresets(): PrismPresetV1[] {
    return this.plugin.runtime.appPackages.presets();
  }

  private userPresets(): UserPrismPresetV1[] {
    return this.plugin.settings.userPrismPresets ?? [];
  }

  private appLabel(preset: PrismPresetV1): string {
    return this.plugin.runtime.appPackages.get(preset.appId)?.title ?? preset.appId;
  }

  private appPresetSourceLabel(id: string): string {
    const preset = this.plugin.runtime.appPackages.findPreset(id);
    return preset ? `应用预设：${preset.label}` : "空白配置";
  }

  private loadAppPreset(id: string, rerender = true): void {
    const preset = this.plugin.runtime.appPackages.findPreset(id);
    if (!preset) return;
    this.params = { ...DEFAULT_PARAMS, ...prismSpecToParams(preset.spec) };
    this.activeAppPresetId = preset.id;
    this.activeUserPresetId = "";
    this.sourceLabel = `应用预设：${preset.label}`;
    this.dirty = false;
    this.normalize();
    if (rerender) this.renderPreservingScroll();
  }

  private loadUserPreset(id: string): void {
    const preset = this.userPresets().find((item) => item.id === id);
    if (!preset) return;
    this.params = { ...DEFAULT_PARAMS, ...prismSpecToParams(preset.spec) };
    this.activeUserPresetId = preset.id;
    this.activeAppPresetId = preset.origin?.presetId ?? "";
    this.sourceLabel = `我的预设：${preset.label}`;
    this.dirty = false;
    this.normalize();
    this.renderPreservingScroll();
  }

  private async updateOrSaveUserPreset(): Promise<void> {
    if (!this.activeUserPresetId) {
      await this.saveAsUserPreset();
      return;
    }
    const preset = this.userPresets().find((item) => item.id === this.activeUserPresetId);
    if (!preset) {
      await this.saveAsUserPreset();
      return;
    }
    try {
      preset.spec = parsePrismParams(this.params);
      preset.updatedAt = Date.now();
      await this.plugin.saveSettings();
      this.sourceLabel = `我的预设：${preset.label}`;
      this.dirty = false;
      new Notice(`已更新 Prism 预设：${preset.label}`);
      this.renderPreservingScroll();
    } catch (error) {
      new Notice(error instanceof Error ? error.message : String(error));
    }
  }

  private async saveAsUserPreset(): Promise<void> {
    try {
      const spec = parsePrismParams(this.params);
      const title = this.params.title || this.sourceLabel.replace(/^应用预设：|^我的预设：/, "") || "我的 Prism 预设";
      const label = window.prompt("保存为我的 Prism 预设", title)?.trim();
      if (!label) return;
      const now = Date.now();
      const preset: UserPrismPresetV1 = {
        schema: USER_PRISM_PRESET_SCHEMA_V1,
        id: `user.${slug(label)}.${now.toString(36)}`,
        label,
        origin: this.activeAppPresetId
          ? { kind: "app-preset", presetId: this.activeAppPresetId, appId: this.plugin.runtime.appPackages.findPreset(this.activeAppPresetId)?.appId }
          : { kind: this.commitBlock ? "view-block" : "blank" },
        spec,
        createdAt: now,
        updatedAt: now
      };
      this.plugin.settings.userPrismPresets = [preset, ...this.userPresets()];
      await this.plugin.saveSettings();
      this.activeUserPresetId = preset.id;
      this.sourceLabel = `我的预设：${preset.label}`;
      this.dirty = false;
      new Notice(`已保存 Prism 预设：${preset.label}`);
      this.renderPreservingScroll();
    } catch (error) {
      new Notice(error instanceof Error ? error.message : String(error));
    }
  }

  private async deleteUserPreset(): Promise<void> {
    const preset = this.userPresets().find((item) => item.id === this.activeUserPresetId);
    if (!preset) return;
    if (!window.confirm(`删除 Prism 预设「${preset.label}」？`)) return;
    this.plugin.settings.userPrismPresets = this.userPresets().filter((item) => item.id !== preset.id);
    await this.plugin.saveSettings();
    this.activeUserPresetId = "";
    this.sourceLabel = this.activeAppPresetId ? this.appPresetSourceLabel(this.activeAppPresetId) : "空白配置";
    this.dirty = true;
    new Notice(`已删除 Prism 预设：${preset.label}`);
    this.renderPreservingScroll();
  }

  private staticChip(container: HTMLElement, label: string): void {
    container.createDiv({ cls: "atom-prism-builder-chip is-static", text: label });
  }

  private removableChip(container: HTMLElement, label: string, onRemove: () => void): void {
    const chip = container.createEl("button", {
      cls: "atom-prism-builder-chip",
      text: `${label} ×`,
      attr: { type: "button" }
    });
    chip.addEventListener("click", onRemove);
  }

  private atomTypeLabel(value: string | undefined): string {
    return value === "bill" ? "账单"
      : value === "event" ? "事件"
        : value === "task" ? "任务"
          : value === "project" ? "项目"
            : "全部原子";
  }

  private scopeLabel(value: string | undefined): string {
    return value === "current-file" ? "当前文件内"
      : value === "linked-to-current" ? "链接到当前文件"
        : value === "linked-to-target" ? `链接到 ${this.params.target || "指定页面"}`
          : value === "linked-to-supertag" ? `链接到 ${this.params.target || "某类"} 对象`
            : "不按链接筛选";
  }

  private groupLabel(): string {
    const measure = this.params.measure === "sum" ? `求和 ${this.params.valueField ?? ""}`.trim()
      : this.params.measure === "average" ? `平均 ${this.params.valueField ?? ""}`.trim()
        : "计数";
    const group = this.params.groupBy === "records" ? "不聚合"
      : this.params.groupBy === "day" ? "按日期"
        : this.params.groupBy === "link" ? "按链接"
          : "按标签";
    return `${group} · ${measure}`;
  }

  private visualLabel(): string {
    const visual = this.params.visual ?? "rank";
    return visual === "list" ? "列表"
      : visual === "timeline" ? "时间线"
        : visual === "heatmap" ? "热力图"
          : visual === "doughnut" ? "占比"
            : visual === "line" ? "趋势"
              : "排行";
  }

  private async commit(): Promise<void> {
    try {
      const markdown = serializePrismBlock(parsePrismParams(this.params));
      if (this.commitBlock) {
        await this.commitBlock(markdown);
        new Notice("已更新棱镜视图");
      } else {
        const view = this.plugin.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view) throw new Error("需要打开可编辑的 Markdown 文件。");
        view.editor.replaceSelection(markdown);
        new Notice("已插入棱镜视图");
      }
      this.close();
    } catch (error) {
      new Notice(error instanceof Error ? error.message : String(error));
    }
  }
}

function splitValues(value: string | undefined): string[] {
  return splitPrismFacetValues(value);
}

function normalizeFacetValue(value: string): string {
  return normalizePrismFacetValue(value);
}

function compactFacetValues(prefix: "#" | "[[", values: string[]): string {
  const formatted = values.slice(0, 2).map((value) => prefix === "#" ? `#${value}` : `[[${value}]]`);
  if (values.length > 2) formatted.push(`等 ${values.length} 项`);
  return formatted.join("、");
}

function compactPath(value: string | undefined, label: string): string {
  const path = String(value ?? "").trim();
  if (!path || targetsOverlap(path, label)) return "";
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length > 2 ? `.../${parts.slice(-2).join("/")}` : path;
}

function targetsOverlap(left: string, right: string): boolean {
  const rightCandidates = targetCandidates(right);
  return [...targetCandidates(left)].some((candidate) => rightCandidates.has(candidate));
}

function targetCandidates(value: string): Set<string> {
  const normalized = normalizeTargetValue(value);
  const basename = normalized.split("/").filter(Boolean).pop() ?? normalized;
  return new Set([normalized, basename].filter(Boolean));
}

function normalizeTargetValue(value: string): string {
  return normalizePrismFacetStoredValue(value)
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\.md$/i, "")
    .trim()
    .toLowerCase();
}

function semanticConflictKey(value: string | undefined): string {
  return normalizePrismFacetStoredValue(value ?? "").toLowerCase();
}

function uniqueSorted<T extends string>(values: T[]): T[] {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-").replace(/^-+|-+$/g, "") || "preset";
}
