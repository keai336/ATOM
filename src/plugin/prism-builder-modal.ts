import { MarkdownView, Modal, Notice, Setting } from "obsidian";
import { executePrism } from "../prism/prism-executor";
import { parsePrismParams, serializePrismBlock } from "../prism/prism-serializer";
import type { PrismExecutionResultV1 } from "../prism/prism-spec";
import { renderPrismResult } from "../view/views/prism";
import type AtomPlugin from "../main";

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

export class PrismBuilderModal extends Modal {
  private readonly params: Record<string, string>;
  private previewHost?: HTMLElement;
  private facetsHost?: HTMLElement;
  private sourceHost?: HTMLElement;
  private generation = 0;
  private pane: "config" | "preview" = "config";

  constructor(
    public readonly plugin: AtomPlugin,
    initialParams: Record<string, string> = {},
    private readonly commitBlock?: PrismBlockCommit
  ) {
    super(plugin.app);
    this.params = Object.keys(initialParams).length
      ? { schema: "prism@1", source: "atoms", ...initialParams }
      : { ...DEFAULT_PARAMS };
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
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    const header = contentEl.createDiv({ cls: "atom-prism-builder-header" });
    header.createEl("h2", { text: this.commitBlock ? "编辑棱镜视图" : "插入棱镜视图" });
    header.createDiv({ cls: "atom-prism-builder-schema", text: "prism@1" });

    const mobileTabs = contentEl.createDiv({ cls: "atom-prism-builder-mobile-tabs" });
    this.renderPaneButton(mobileTabs, "config", "配置");
    this.renderPaneButton(mobileTabs, "preview", "预览");

    const layout = contentEl.createDiv({ cls: `atom-prism-builder-layout is-${this.pane}` });
    const config = layout.createDiv({ cls: "atom-prism-builder-config" });
    const preview = layout.createDiv({ cls: "atom-prism-builder-preview" });

    this.renderSourceSettings(config);
    this.renderFacetSettings(config);
    this.renderTransformSettings(config);
    this.facetsHost = config.createDiv({ cls: "atom-prism-builder-facet-options" });

    preview.createDiv({ cls: "atom-prism-builder-section-title", text: "结果预览" });
    this.previewHost = preview.createDiv({ cls: "atom-prism-builder-result" });
    const details = preview.createEl("details", { cls: "atom-prism-builder-source" });
    details.createEl("summary", { text: "Markdown" });
    this.sourceHost = details.createEl("pre");

    const footer = contentEl.createDiv({ cls: "atom-prism-builder-footer" });
    const submit = footer.createEl("button", {
      cls: "mod-cta atom-prism-builder-submit",
      text: this.commitBlock ? "更新视图" : "插入视图",
      attr: { type: "button" }
    });
    submit.addEventListener("click", () => void this.commit());
    void this.refreshPreview();
  }

  private renderPaneButton(container: HTMLElement, pane: "config" | "preview", label: string): void {
    const button = container.createEl("button", {
      cls: `atom-prism-builder-pane-button${this.pane === pane ? " is-active" : ""}`,
      text: label,
      attr: { type: "button" }
    });
    button.addEventListener("click", () => {
      this.pane = pane;
      this.render();
    });
  }

  private renderSourceSettings(container: HTMLElement): void {
    const section = this.section(container, "数据范围");
    this.dropdown(section, "原子类型", "atomType", [
      ["", "全部"],
      ["bill", "账单"],
      ["event", "事件"],
      ["task", "任务"],
      ["project", "项目"]
    ]);
    this.dropdown(section, "范围", "scope", [
      ["all", "全部"],
      ["current-file", "当前文件"],
      ["linked-to-current", "链接到当前文件"],
      ["linked-to-target", "链接到目标"]
    ], true);
    if (this.params.scope === "linked-to-target") {
      this.text(section, "链接目标", "target", "[[目标笔记]] 或路径");
    }
    this.dropdown(section, "链接角色", "linkRole", [
      ["", "全部角色"],
      ["object", "对象"],
      ["wallet", "钱包"],
      ["unknown", "未分类"],
      ["source", "来源"]
    ]);
  }

  private renderFacetSettings(container: HTMLElement): void {
    const section = this.section(container, "标签与链接");
    this.text(section, "包含标签", "includeTags", "例如：餐饮, 会议");
    this.text(section, "排除标签", "excludeTags", "例如：测试");
    this.text(section, "包含链接", "includeLinks", "例如：[[项目 A]]");
    this.text(section, "排除链接", "excludeLinks", "例如：[[归档]]");
    this.dropdown(section, "匹配方式", "match", [
      ["all", "同时匹配"],
      ["any", "任一匹配"]
    ]);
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
      this.text(section, "数值字段", "valueField", "例如：amount");
    }
    this.dropdown(section, "视图", "visual", [
      ["list", "列表"],
      ["timeline", "时间线"],
      ["heatmap", "热力图"],
      ["rank", "排行"],
      ["doughnut", "占比"],
      ["line", "趋势"]
    ], true);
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
    new Setting(container).setName(label).addDropdown((dropdown) => {
      for (const [value, optionLabel] of options) dropdown.addOption(value, optionLabel);
      dropdown.setValue(this.params[key] ?? "");
      dropdown.onChange((value) => {
        this.setParam(key, value);
        this.normalize(key);
        if (rerender) this.render();
        else void this.refreshPreview();
      });
    });
  }

  private text(container: HTMLElement, label: string, key: string, placeholder: string): void {
    new Setting(container).setName(label).addText((text) => {
      text.setPlaceholder(placeholder);
      text.setValue(this.params[key] ?? "");
      text.onChange((value) => {
        this.setParam(key, value);
        void this.refreshPreview();
      });
    });
  }

  private setParam(key: string, value: string): void {
    const normalized = value.trim();
    if (normalized) this.params[key] = normalized;
    else delete this.params[key];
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
    if (this.params.measure === "count") delete this.params.valueField;
    if (this.params.measure !== "count" && !this.params.valueField) this.params.valueField = "amount";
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
        currentPath: this.plugin.app.workspace.getActiveFile?.()?.path
      });
      if (generation !== this.generation) return;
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
        const button = choices.createEl("button", {
          cls: "atom-prism-builder-candidate",
          text: `${dimension === "tag" ? "#" : "[["}${bucket.label}${dimension === "tag" ? "" : "]]"} (${bucket.count})`,
          attr: { type: "button" }
        });
        button.addEventListener("click", () => {
          this.toggleInclude(dimension === "tag" ? "includeTags" : "includeLinks", bucket.label);
          this.render();
        });
      }
    }
  }

  private toggleInclude(key: "includeTags" | "includeLinks", value: string): void {
    const values = String(this.params[key] ?? "")
      .split(/[,，、|\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
    const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
    this.setParam(key, next.join(", "));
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
