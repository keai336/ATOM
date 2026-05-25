import { App, PluginSettingTab, Setting } from "obsidian";
import { renderAppGraphOverview } from "../apps/app-graph-renderer";
import type { LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import type { RuntimeStatus } from "../core/AtomRuntime";
import type AtomPlugin from "../main";
import { DEFAULT_SETTINGS, PLUGIN_DIR_TOKEN } from "./defaults";

export class AtomSettingTab extends PluginSettingTab {
  private activeTab: "ordinary" | "advanced" | "developer" = "ordinary";
  private unsubscribeStatus: (() => void) | null = null;

  constructor(app: App, private readonly plugin: AtomPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    this.unsubscribeStatus?.();
    this.unsubscribeStatus = null;
    containerEl.empty();
    containerEl.createEl("h2", { text: "atom 控制中心" });

    // 渲染模式切换 Tab
    const tabsContainer = containerEl.createDiv({ cls: "atom-settings-tabs-container" });
    
    const tabOrdinary = tabsContainer.createEl("button", {
      cls: `atom-settings-tab-btn ${this.activeTab === "ordinary" ? "is-active" : ""}`,
      text: "🎨 普通模式"
    });
    tabOrdinary.addEventListener("click", () => {
      this.activeTab = "ordinary";
      this.display();
    });

    const tabAdvanced = tabsContainer.createEl("button", {
      cls: `atom-settings-tab-btn ${this.activeTab === "advanced" ? "is-active" : ""}`,
      text: "⚙️ 高级模式"
    });
    tabAdvanced.addEventListener("click", () => {
      this.activeTab = "advanced";
      this.display();
    });

    const tabDeveloper = tabsContainer.createEl("button", {
      cls: `atom-settings-tab-btn ${this.activeTab === "developer" ? "is-active" : ""}`,
      text: "🛠️ 开发者"
    });
    tabDeveloper.addEventListener("click", () => {
      this.activeTab = "developer";
      this.display();
    });

    this.unsubscribeStatus = renderStatusOverview(containerEl, this.plugin);

    if (this.activeTab === "ordinary") {
      renderAppPackageSurface(containerEl, this.plugin);
    } else if (this.activeTab === "advanced") {
      renderRuntimeSettings(containerEl, this.plugin);
    } else {
      renderRuntimeSettings(containerEl, this.plugin);
      renderContractDeliverySurface(containerEl, this.plugin);
    }
  }

  hide(): void {
    this.unsubscribeStatus?.();
    this.unsubscribeStatus = null;
    super.hide();
  }
}

function renderRuntimeSettings(containerEl: HTMLElement, plugin: AtomPlugin): void {
  const panel = containerEl.createDiv({ cls: "atom-panel" });
  panel.createDiv({ cls: "atom-section-title", text: "运行设置" });
  new Setting(panel)
    .setName("单次最大索引批大小")
    .setDesc("每次索引更新时的最大文件处理批大小。")
    .addText((text) => text
      .setValue(String(plugin.settings.maxIndexBatchSize))
      .onChange(async (value) => {
        plugin.settings.maxIndexBatchSize = Math.max(1, Number(value) || DEFAULT_SETTINGS.maxIndexBatchSize);
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("启用后台索引")
    .setDesc("控制启动后的首次全局索引扫描。关闭时依然支持实时变更同步。")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.enableBackgroundIndex)
      .onChange(async (value) => {
        plugin.settings.enableBackgroundIndex = value;
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("调试模式")
    .setDesc("控制控制台中的调试日志输出。")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.debugMode)
      .onChange(async (value) => {
        plugin.settings.debugMode = value;
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("启用外部应用包")
    .setDesc("从外部应用包文件夹中动态加载应用配置，无需将其硬编码至 main.js 中。")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.enableExternalAppPackages)
      .onChange(async (value) => {
        plugin.settings.enableExternalAppPackages = value;
        await plugin.saveSettings();
        await plugin.loadExternalAppPackages();
      }));
  new Setting(panel)
    .setName("外部应用包目录")
    .setDesc(`指定扫描含有 manifest.json 应用配置的目录。可使用 ${PLUGIN_DIR_TOKEN} 来定位到插件文件夹内。`)
    .addText((text) => text
      .setValue(plugin.settings.externalAppPackagesPath)
      .onChange(async (value) => {
        plugin.settings.externalAppPackagesPath = value.trim() || DEFAULT_SETTINGS.externalAppPackagesPath;
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("重新加载外部应用")
    .setDesc("重新读取所有 manifest.json 配置并重建应用图谱。")
    .addButton((button) => button
      .setButtonText("重新加载")
      .onClick(() => void plugin.loadExternalAppPackages()));
}

function renderAppPackageSurface(containerEl: HTMLElement, plugin: AtomPlugin): void {
  const registry = plugin.runtime.appPackages;
  const diagnostics = registry.diagnostics();
  const panel = containerEl.createDiv({ cls: "atom-panel atom-settings-app-surface" });
  panel.createDiv({ cls: "atom-section-title", text: "应用中心" });
  panel.createDiv({
    cls: "atom-settings-contract-note",
    text: "这里展示应用能做什么，并提供直接入口。底层诊断保留在高级设置里。"
  });

  const metrics = panel.createDiv({ cls: "atom-metrics" });
  renderMetric(metrics, "已安装应用", diagnostics.appCount);
  renderMetric(metrics, "快捷指令", registry.actions().length);
  renderMetric(metrics, "Prism 预设", diagnostics.presetCount);
  renderMetric(metrics, "诊断警告", diagnostics.warningCount);

  renderAppGraphOverview(panel, registry, {
    title: "应用能力地图",
    detail: "选择一个应用，查看它能执行的常用动作。",
    compact: true,
    mode: "simple",
    onOpenAction: (actionId, appId) => plugin.openAppActionTemplate(actionId, appId),
    onOpenApp: (appId) => void plugin.openContractExplorer(appId)
  });
}

function renderStatusOverview(containerEl: HTMLElement, plugin: AtomPlugin): () => void {
  const panel = containerEl.createDiv({ cls: "atom-panel atom-settings-status atom-settings-health-strip" });
  panel.createDiv({ cls: "atom-section-title", text: "运行状态" });
  const appDiagnostics = plugin.runtime.appPackages.diagnostics();
  const contractDiagnostics = plugin.runtime.applicationContracts.diagnostics();
  const metrics = panel.createDiv({ cls: "atom-metrics" });
  const statusValue = renderMetric(metrics, "索引状态", "");
  const pendingValue = renderMetric(metrics, "待处理任务", 0);
  const dirtyValue = renderMetric(metrics, "待刷新文件", 0);
  renderMetric(metrics, "警告/错误", appDiagnostics.warningCount + contractDiagnostics.warningCount);

  return plugin.runtime.subscribeStatus((runtimeStatus) => {
    const state = settingsStatusState(runtimeStatus);
    for (const candidate of ["failed", "indexing", "dirty", "idle", "starting"]) {
      panel.toggleClass(`is-${candidate}`, candidate === state);
    }
    statusValue.setText(settingsStatusLabel(state));
    pendingValue.setText(String(runtimeStatus.queue?.pending ?? 0));
    dirtyValue.setText(String(runtimeStatus.dirtyFiles));
  });
}

function renderContractDeliverySurface(containerEl: HTMLElement, plugin: AtomPlugin): void {
  const registry = plugin.runtime.applicationContracts;
  const diagnostics = registry.diagnostics();
  const contracts = registry.list();
  const panel = containerEl.createDiv({ cls: "atom-panel atom-settings-contract-surface" });
  panel.createDiv({ cls: "atom-section-title", text: "系统架构交付（契约面板）" });
  panel.createDiv({
    cls: "atom-settings-contract-note",
    text: "这里展示原子、对象与契约的绑定关系，并非简单的运行时开关。"
  });

  const metrics = panel.createDiv({ cls: "atom-metrics" });
  renderMetric(metrics, "激活契约", diagnostics.contractCount);
  renderMetric(metrics, "绑定关系", contracts.reduce((sum, contract) => sum + bindingLabels(contract).length, 0));
  renderMetric(metrics, "预设模板", diagnostics.templateCount);
  renderMetric(metrics, "校验警告", diagnostics.warningCount);

  const actions = panel.createDiv({ cls: "atom-settings-contract-actions" });
  new Setting(actions)
    .setName("契约与应用图谱")
    .setDesc("查看系统完整的原子/对象绑定、资源映射、视图、模板及参考文档。")
    .addButton((button) => button
      .setButtonText("打开图谱")
      .onClick(() => void plugin.openContractExplorer()));
  new Setting(actions)
    .setName("运行时诊断")
    .setDesc("打开硬核的控制台诊断工具，查看详细契约报错与日志。")
    .addButton((button) => button
      .setButtonText("打开诊断")
      .onClick(() => void plugin.openDiagnostics()));

  const list = panel.createDiv({ cls: "atom-settings-contract-cards" });
  contracts.forEach((contract, index) => {
    const card = list.createEl("details", {
      cls: "atom-settings-contract-card",
      attr: index < 2 ? { open: "true" } : undefined
    });
    const summary = card.createEl("summary", { cls: "atom-settings-contract-card-summary" });
    const title = summary.createDiv({ cls: "atom-settings-contract-card-title" });
    title.createEl("span", { cls: "atom-settings-contract-label", text: contract.label });
    title.createEl("span", { cls: "atom-settings-contract-namespace", text: contract.namespace });
    const chips = summary.createDiv({ cls: "atom-settings-contract-chips" });
    renderContractChip(chips, "绑定", bindingLabels(contract).length);
    renderContractChip(chips, "资源", contractResourceCount(contract));
    renderContractChip(chips, "视图", contract.views.length);
    renderContractChip(chips, "模板", contract.templates.length);

    const body = card.createDiv({ cls: "atom-settings-contract-card-body" });
    renderContractCardField(body, "绑定元素", contractBindingSummary(contract));
    renderContractCardField(body, "依赖资源", contractResourceSummary(contract));
    renderContractCardField(body, "系统视图", contractViewSummary(contract));
    renderContractCardField(body, "预设模板", contract.templates.map((template) => template.id).join(", ") || "-");
    renderContractCardField(body, "参考文档", contract.docs.summary);
  });
}

function renderMetric(container: HTMLElement, label: string, value: number | string): HTMLElement {
  const card = container.createDiv({ cls: "atom-metric-card" });
  card.createDiv({ cls: "atom-metric-label", text: label });
  return card.createDiv({ cls: "atom-metric-value", text: String(value) });
}

function settingsStatusState(runtimeStatus: RuntimeStatus): string {
  const queue = runtimeStatus.queue;
  const failed = queue?.failed ?? 0;
  const pending = queue?.pending ?? 0;
  if (failed > 0) return "failed";
  if (queue?.running || pending > 0) return "indexing";
  if (runtimeStatus.dirtyFiles > 0) return "dirty";
  return runtimeStatus.started ? "idle" : "starting";
}

function settingsStatusLabel(state: string): string {
  if (state === "failed") return "⚛ ! 异常";
  if (state === "indexing") return "⚛ ⟳ 索引中";
  if (state === "dirty") return "⚛ ◆ 待刷新";
  if (state === "starting") return "⚛ … 启动中";
  return "⚛ ✓ 空闲";
}

function renderContractChip(container: HTMLElement, label: string, value: number): void {
  const chip = container.createDiv({ cls: "atom-settings-contract-chip" });
  chip.createEl("span", { text: label });
  chip.createEl("strong", { text: String(value) });
}

function renderContractCardField(container: HTMLElement, label: string, value: string): void {
  const field = container.createDiv({ cls: "atom-settings-contract-field" });
  field.createDiv({ cls: "atom-settings-contract-field-label", text: label });
  field.createDiv({ cls: "atom-settings-contract-field-value", text: value });
}

function contractResourceCount(contract: LifeOSApplicationContractDefinition): number {
  return (contract.resources.projections?.length ?? 0)
    + (contract.resources.caches?.length ?? 0)
    + (contract.resources.indexes?.length ?? 0)
    + (contract.resources.metrics?.length ?? 0);
}

function contractBindingSummary(contract: LifeOSApplicationContractDefinition): string {
  return bindingLabels(contract).join(", ") || "-";
}

function contractResourceSummary(contract: LifeOSApplicationContractDefinition): string {
  return [
    ...(contract.resources.projections ?? []).map((item) => `数据投影:${item.namespace}`),
    ...(contract.resources.caches ?? []).map((item) => `物理缓存:${item.namespace}`),
    ...(contract.resources.indexes ?? []).map((item) => `增量索引:${item.namespace}`),
    ...(contract.resources.metrics ?? []).map((item) => `度量组件:${item.key}`)
  ].join(", ") || "-";
}

function contractViewSummary(contract: LifeOSApplicationContractDefinition): string {
  return contract.views.map((item) => `${item.viewType}:${item.owner ?? "contract"}`).join(", ") || "-";
}

function bindingLabels(contract: LifeOSApplicationContractDefinition): string[] {
  return [
    ...(contract.bindings.atoms ?? []).map((item) => `原子元素:${item.atomRef ?? item.type}`),
    ...(contract.bindings.objects ?? []).map((item) => `实体对象:${item.objectRef ?? item.objectType}`),
    ...(contract.bindings.extensions ?? []).map((item) => `外部扩展:${item.namespace}`),
    ...(contract.bindings.tags ?? []).map((item) => `标签:${item.tag}`),
    ...(contract.bindings.links ?? []).map((item) => `链接:${item.role ?? item.targetObjectType ?? "any"}`)
  ];
}
