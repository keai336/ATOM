import { MarkdownView, Modal, Notice, Setting } from "obsidian";
import type AtomPlugin from "../main";
import type { PrismPresetV1, UserPrismPresetV1 } from "../prism/prism-presets";
import { USER_PRISM_PRESET_SCHEMA_V1 } from "../prism/prism-presets";
import { executePrism } from "../prism/prism-executor";
import {
  parsePrismParams,
  prismSpecToParams,
  serializePrismBlock
} from "../prism/prism-serializer";
import type {
  PrismExecutionResultV1,
  PrismFacetedAtomV1,
  PrismFilterOperatorV1,
  PrismLiteralV1,
  PrismValueFilterV1
} from "../prism/prism-spec";
import { readQueryField } from "../query/query-executor";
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

const FILTER_OPERATORS: Array<[PrismFilterOperatorV1, string]> = [
  ["=", "等于"],
  ["!=", "不等于"],
  [">", "大于"],
  ["<", "小于"],
  [">=", "大于等于"],
  ["<=", "小于等于"],
  ["contains", "包含文本"],
  ["startsWith", "开头是"]
];

const COMMON_FIELDS = ["amount", "time", "emotion", "occurredAt", "atomType", "sourcePath", "displayText", "cleanText"];

interface FieldOption {
  field: string;
  count: number;
  numericCount: number;
  sampleSize: number;
}

interface EditableFilter {
  field: string;
  operator: PrismFilterOperatorV1;
  value: string;
}

interface PrismBuilderScrollState {
  contentTop: number;
  configTop: number;
  previewTop: number;
}

export class PrismBuilderModal extends Modal {
  private params: Record<string, string>;
  private previewHost?: HTMLElement;
  private facetsHost?: HTMLElement;
  private sourceHost?: HTMLElement;
  private generation = 0;
  private pane: "config" | "preview" = "config";
  private fieldOptions: FieldOption[] = [];
  private numericFieldOptions: FieldOption[] = [];
  private fieldSignature = "";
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

    const layout = contentEl.createDiv({ cls: `atom-prism-builder-layout is-${this.pane}` });
    const config = layout.createDiv({ cls: "atom-prism-builder-config" });
    const preview = layout.createDiv({ cls: "atom-prism-builder-preview" });

    this.renderPresetSettings(config);
    this.renderConditionSummary(config);
    this.renderSourceSettings(config);
    this.renderFacetSettings(config);
    this.renderValueFilterSettings(config);
    this.renderTransformSettings(config);
    this.facetsHost = config.createDiv({ cls: "atom-prism-builder-facet-options" });

    preview.createDiv({ cls: "atom-prism-builder-section-title", text: "结果预览" });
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
    const section = this.section(container, "当前条件");
    const chips = section.createDiv({ cls: "atom-prism-builder-summary" });
    this.staticChip(chips, this.atomTypeLabel(this.params.atomType));
    this.staticChip(chips, this.scopeLabel(this.params.scope));
    this.staticChip(chips, this.groupLabel());
    for (const tag of splitValues(this.params.includeTags)) this.removableChip(chips, `包含 #${tag}`, () => this.removeValue("includeTags", tag));
    for (const tag of splitValues(this.params.excludeTags)) this.removableChip(chips, `排除 #${tag}`, () => this.removeValue("excludeTags", tag));
    for (const link of splitValues(this.params.includeLinks)) this.removableChip(chips, `包含 [[${link}]]`, () => this.removeValue("includeLinks", link));
    for (const link of splitValues(this.params.excludeLinks)) this.removableChip(chips, `排除 [[${link}]]`, () => this.removeValue("excludeLinks", link));
    this.getFilters().forEach((filter, index) => this.removableChip(chips, `${filter.field} ${filter.operator} ${filter.value}`, () => {
      const next = this.getFilters();
      next.splice(index, 1);
      this.setFilters(next);
      this.renderPreservingScroll();
    }));
    const filters = this.getFilters();
    if (filters.length > 1 || this.conditionLogic() === "or") {
      this.staticChip(chips, this.conditionLogic() === "or" ? "任一条件满足" : "全部条件满足");
    }
    if (chips.children.length <= 3) section.createDiv({ cls: "atom-prism-builder-empty-note", text: "未选择标签、链接或字段条件。" });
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
      ["all", "不按链接筛选"],
      ["current-file", "当前文件内"],
      ["linked-to-current", "链接到当前文件"],
      ["linked-to-target", "链接到指定页面"]
    ], true);
    if (this.params.scope === "linked-to-target") {
      this.text(section, "指定页面", "target", "[[目标笔记]] 或路径", true);
    }
    this.dropdown(section, "链接角色", "linkRole", [
      ["", "全部角色"],
      ["object", "对象"],
      ["wallet", "钱包"],
      ["unknown", "未分类"],
      ["source", "来源"]
    ], true);
  }

  private renderFacetSettings(container: HTMLElement): void {
    const section = this.section(container, "标签与链接筛选");
    this.renderSelectedFacetChips(section);
    this.text(section, "包含标签", "includeTags", "例如：餐饮, 会议");
    this.text(section, "排除标签", "excludeTags", "例如：测试");
    this.text(section, "包含链接", "includeLinks", "例如：[[项目 A]]");
    this.text(section, "排除链接", "excludeLinks", "例如：[[归档]]");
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

  private renderValueFilterSettings(container: HTMLElement): void {
    const section = this.section(container, "字段条件");
    const filters = this.getFilters();
    this.dropdown(section, "条件逻辑", "conditionLogic", [
      ["and", "全部满足 AND"],
      ["or", "任一满足 OR"]
    ]);
    if (!filters.length) section.createDiv({ cls: "atom-prism-builder-empty-note", text: "没有字段条件。应用预设中的隐藏条件会在这里显示。" });
    filters.forEach((filter, index) => this.renderFilterRow(section, filter, index));
    const add = section.createEl("button", {
      cls: "atom-prism-builder-secondary",
      text: "添加条件",
      attr: { type: "button" }
    });
    add.addEventListener("click", () => {
      const next = this.getFilters();
      next.push({ field: this.defaultFilterField(), operator: "=", value: "0" });
      this.setFilters(next);
      this.renderPreservingScroll();
    });
    const group = section.createEl("button", {
      cls: "atom-prism-builder-secondary",
      text: "添加 OR 分组",
      attr: { type: "button" }
    });
    group.addEventListener("click", () => {
      if (!this.getFilters().length) this.setFilters([{ field: this.defaultFilterField(), operator: "=", value: "0" }]);
      this.setParam("conditionLogic", "or");
      this.renderPreservingScroll();
    });
  }

  private renderFilterRow(container: HTMLElement, filter: EditableFilter, index: number): void {
    const row = container.createDiv({ cls: "atom-prism-builder-filter-row" });
    this.inlineSelect(row, filter.field, this.fieldSelectOptions(filter.field), (value) => {
      const next = this.getFilters();
      next[index] = { ...next[index], field: value };
      this.setFilters(next);
      this.schedulePreviewRefresh();
    });
    this.inlineSelect(row, filter.operator, FILTER_OPERATORS, (value) => {
      const next = this.getFilters();
      next[index] = { ...next[index], operator: value as PrismFilterOperatorV1 };
      this.setFilters(next);
      this.schedulePreviewRefresh();
    });
    const input = row.createEl("input", {
      cls: "atom-prism-builder-filter-value",
      attr: { type: "text", value: filter.value }
    });
    input.addEventListener("input", () => {
      const next = this.getFilters();
      next[index] = { ...next[index], value: input.value.trim() };
      this.setFilters(next);
      this.schedulePreviewRefresh();
    });
    const remove = row.createEl("button", {
      cls: "atom-prism-builder-filter-remove",
      text: "移除",
      attr: { type: "button" }
    });
    remove.addEventListener("click", () => {
      const next = this.getFilters();
      next.splice(index, 1);
      this.setFilters(next);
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
    if (this.params.scope !== "linked-to-target") delete this.params.target;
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
    const facetsHost = this.facetsHost;
    const sourceHost = this.sourceHost;
    if (!host || !facetsHost || !sourceHost) return;
    host.empty();
    facetsHost.empty();
    sourceHost.setText("");
    try {
      const spec = parsePrismParams(this.params);
      sourceHost.setText(serializePrismBlock(spec));
      const result = await executePrism(this.plugin.runtime.store, spec, {
        currentPath: this.plugin.app.workspace.getActiveFile?.()?.path,
        sampleSize: 500
      });
      if (generation !== this.generation) return;
      if (this.updateFieldCatalog(result)) {
        this.renderPreservingScroll();
        return;
      }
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
        const selected = this.hasValue(key, bucket.label);
        const button = choices.createEl("button", {
          cls: `atom-prism-builder-candidate${selected ? " is-active" : ""}`,
          text: `${selected ? "已选 " : ""}${dimension === "tag" ? "#" : "[["}${bucket.label}${dimension === "tag" ? "" : "]]"} (${bucket.count})`,
          attr: { type: "button" }
        });
        button.addEventListener("click", () => {
          this.toggleInclude(key, bucket.label);
          this.renderPreservingScroll();
        });
      }
    }
  }

  private updateFieldCatalog(result: PrismExecutionResultV1): boolean {
    const records = result.trace.scoped.records.length ? result.trace.scoped.records : result.trace.selected.records;
    const options = collectFieldOptions(records);
    const numeric = options.filter((option) => option.numericCount > 0);
    const required = new Set([
      this.params.valueField,
      ...this.getFilters().map((filter) => filter.field)
    ].filter((value): value is string => !!value));
    for (const field of required) {
      if (!options.some((option) => option.field === field)) {
        options.push({ field, count: 0, numericCount: 0, sampleSize: records.length });
      }
      if (!numeric.some((option) => option.field === field) && field === this.params.valueField) {
        numeric.push({ field, count: 0, numericCount: 0, sampleSize: records.length });
      }
    }
    sortFieldOptions(options);
    sortFieldOptions(numeric);
    const signature = JSON.stringify({
      fields: options.map((option) => [option.field, option.count, option.numericCount]),
      numeric: numeric.map((option) => [option.field, option.count, option.numericCount])
    });
    if (signature === this.fieldSignature) return false;
    this.fieldOptions = options;
    this.numericFieldOptions = numeric;
    this.fieldSignature = signature;
    return true;
  }

  private toggleInclude(key: "includeTags" | "includeLinks", value: string): void {
    const values = splitValues(this.params[key]);
    const normalized = normalizeFacetValue(value);
    const next = values.some((item) => normalizeFacetValue(item) === normalized)
      ? values.filter((item) => normalizeFacetValue(item) !== normalized)
      : [...values, value];
    this.setParam(key, next.join(", "));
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

  private getFilters(): EditableFilter[] {
    return Object.entries(this.params)
      .filter(([key]) => /^filter(?:\.\d+)?$/i.test(key))
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, value]) => parseEditableFilter(value))
      .filter((filter): filter is EditableFilter => !!filter);
  }

  private setFilters(filters: EditableFilter[]): void {
    for (const key of Object.keys(this.params)) {
      if (/^filter(?:\.\d+)?$/i.test(key)) delete this.params[key];
    }
    filters
      .filter((filter) => filter.field.trim() && filter.operator && filter.value.trim())
      .forEach((filter, index) => {
        this.params[`filter.${index + 1}`] = `${filter.field.trim()} ${filter.operator} ${filter.value.trim()}`;
      });
    this.dirty = true;
  }

  private fieldSelectOptions(current?: string): Array<[string, string]> {
    const options = this.fieldOptions.length ? this.fieldOptions : fallbackFieldOptions();
    return ensureOption(options, current).map((option) => [option.field, fieldLabel(option)]);
  }

  private numericFieldSelectOptions(current?: string): Array<[string, string]> {
    const options = this.numericFieldOptions.length ? this.numericFieldOptions : fallbackNumericFieldOptions();
    return ensureOption(options, current).map((option) => [option.field, numericFieldLabel(option)]);
  }

  private defaultNumericField(): string {
    return this.numericFieldOptions[0]?.field ?? "amount";
  }

  private defaultFilterField(): string {
    return this.fieldOptions[0]?.field ?? this.numericFieldOptions[0]?.field ?? "amount";
  }

  private conditionLogic(): "and" | "or" {
    return this.params.conditionLogic?.trim().toLowerCase() === "or" ? "or" : "and";
  }

  private sortSelectOptions(): Array<[string, string]> {
    const visual = this.params.visual ?? "rank";
    if (visual === "list" || visual === "timeline") return [["recent", "最近时间"], ["value", "数值"], ["label", "标题"]];
    if (visual === "heatmap" || visual === "line") return [["day", "日期"], ["value", "数值"]];
    return [["value", "数值"], ["count", "数量"], ["label", "名称"]];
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

function parseEditableFilter(value: string): EditableFilter | null {
  const match = value.match(/^([A-Za-z0-9_.-]+)\s*(>=|<=|!=|=|>|<|contains|startsWith)\s*(.+)$/i);
  if (!match) return null;
  const operator = match[2].toLowerCase() === "startswith" ? "startsWith" : match[2] as PrismFilterOperatorV1;
  return { field: match[1], operator, value: unquoteLiteral(match[3]) };
}

function collectFieldOptions(records: PrismFacetedAtomV1[]): FieldOption[] {
  const rows = new Map<string, { values: unknown[]; numericCount: number }>();
  for (const field of COMMON_FIELDS) ensureField(rows, field);
  for (const record of records) {
    for (const key of Object.keys(record)) {
      const value = readQueryField(record, key);
      if (isCatalogValue(value)) pushField(rows, key, value);
    }
    for (const key of Object.keys(record.value ?? {})) {
      const value = readQueryField(record, key);
      if (isCatalogValue(value)) pushField(rows, key, value);
    }
  }
  return [...rows.entries()].map(([field, row]) => ({
    field,
    count: row.values.length,
    numericCount: row.numericCount,
    sampleSize: records.length
  }));
}

function ensureField(rows: Map<string, { values: unknown[]; numericCount: number }>, field: string): void {
  if (!rows.has(field)) rows.set(field, { values: [], numericCount: 0 });
}

function pushField(rows: Map<string, { values: unknown[]; numericCount: number }>, field: string, value: unknown): void {
  const row = rows.get(field) ?? { values: [], numericCount: 0 };
  row.values.push(value);
  if (isNumericValue(value)) row.numericCount += 1;
  rows.set(field, row);
}

function isCatalogValue(value: unknown): boolean {
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}

function isNumericValue(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string" || !value.trim()) return false;
  return Number.isFinite(Number(value));
}

function sortFieldOptions(options: FieldOption[]): void {
  options.sort((left, right) => fieldPriority(left.field) - fieldPriority(right.field) || left.field.localeCompare(right.field));
}

function fieldPriority(field: string): number {
  const index = COMMON_FIELDS.indexOf(field);
  return index >= 0 ? index : COMMON_FIELDS.length;
}

function ensureOption(options: FieldOption[], current?: string): FieldOption[] {
  const value = current?.trim();
  if (!value || options.some((option) => option.field === value)) return options;
  return [{ field: value, count: 0, numericCount: 0, sampleSize: 0 }, ...options];
}

function fallbackFieldOptions(): FieldOption[] {
  return COMMON_FIELDS.map((field) => ({ field, count: 0, numericCount: 0, sampleSize: 0 }));
}

function fallbackNumericFieldOptions(): FieldOption[] {
  return ["amount", "time", "emotion"].map((field) => ({ field, count: 0, numericCount: 0, sampleSize: 0 }));
}

function fieldLabel(option: FieldOption): string {
  return option.sampleSize ? `${option.field} · ${option.count}/${option.sampleSize}` : option.field;
}

function numericFieldLabel(option: FieldOption): string {
  return option.sampleSize ? `${option.field} · 数值 ${option.numericCount}/${option.sampleSize}` : option.field;
}

function splitValues(value: string | undefined): string[] {
  return String(value ?? "").split(/[,，、|\n]/).map((item) => item.trim()).filter(Boolean);
}

function normalizeFacetValue(value: string): string {
  return value.replace(/^\[\[|\]\]$/g, "").replace(/^#/, "").trim().toLowerCase();
}

function unquoteLiteral(raw: string): string {
  const text = raw.trim();
  if (/^".*"$/.test(text)) {
    try {
      const parsed = JSON.parse(text) as PrismLiteralV1;
      return String(parsed ?? "");
    } catch {
      return text;
    }
  }
  return text;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-").replace(/^-+|-+$/g, "") || "preset";
}
