import { App, PluginSettingTab, Setting } from "obsidian";
import { renderAppGraphOverview } from "../apps/app-graph-renderer";
import type { LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import type LifeOSPlugin from "../main";
import { DEFAULT_SETTINGS, PLUGIN_DIR_TOKEN } from "./defaults";

export class LifeOSSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: LifeOSPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "LifeOS IndexedDB Runtime" });
    renderQuickActions(containerEl, this.plugin);
    renderAppPackageSurface(containerEl, this.plugin);
    renderStatusOverview(containerEl, this.plugin);
    renderAdvancedSettings(containerEl, this.plugin);
  }
}

function renderQuickActions(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const panel = containerEl.createDiv({ cls: "lifeos-panel lifeos-settings-quick-actions" });
  panel.createDiv({ cls: "lifeos-section-title", text: "快速操作" });
  const actions = panel.createDiv({ cls: "lifeos-settings-contract-actions" });
  new Setting(actions)
    .setName("插入 LifeOS 动作")
    .setDesc("记录事项、新建对象或插入常用视图。")
    .addButton((button) => button
      .setButtonText("打开")
      .setCta()
      .onClick(() => plugin.openAppActionTemplate()));
  new Setting(actions)
    .setName("新建钱包")
    .setDesc("创建钱包对象页并可插入钱包画像。")
    .addButton((button) => button
      .setButtonText("创建")
      .onClick(() => plugin.openAppActionTemplate("wallet.create")));
  new Setting(actions)
    .setName("插入当前文件画像")
    .setDesc("插入日记画像视图。")
    .addButton((button) => button
      .setButtonText("插入")
      .onClick(() => plugin.openAppActionTemplate("activity.diary-profile")));
  new Setting(actions)
    .setName("打开应用中心")
    .setDesc("查看已安装应用和可用能力。")
    .addButton((button) => button
      .setButtonText("打开")
      .onClick(() => void plugin.openContractExplorer()));
}

function renderAdvancedSettings(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const details = containerEl.createEl("details", { cls: "lifeos-panel lifeos-settings-advanced" });
  details.createEl("summary", { cls: "lifeos-section-title", text: "高级设置与诊断" });
  renderRuntimeSettings(details, plugin);
  renderContractDeliverySurface(details, plugin);
}

function renderRuntimeSettings(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const panel = containerEl.createDiv({ cls: "lifeos-panel" });
  panel.createDiv({ cls: "lifeos-section-title", text: "运行设置" });
  new Setting(panel)
    .setName("Max index batch size")
    .addText((text) => text
      .setValue(String(plugin.settings.maxIndexBatchSize))
      .onChange(async (value) => {
        plugin.settings.maxIndexBatchSize = Math.max(1, Number(value) || DEFAULT_SETTINGS.maxIndexBatchSize);
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("Enable background index")
    .setDesc("Controls the initial vault scan after startup. Live vault changes still sync when this is off.")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.enableBackgroundIndex)
      .onChange(async (value) => {
        plugin.settings.enableBackgroundIndex = value;
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("Debug mode")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.debugMode)
      .onChange(async (value) => {
        plugin.settings.debugMode = value;
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("Enable external app packages")
    .setDesc("Load app package manifests from the plugin-maintained app folder instead of requiring every app to be compiled into main.js.")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.enableExternalAppPackages)
      .onChange(async (value) => {
        plugin.settings.enableExternalAppPackages = value;
        await plugin.saveSettings();
        await plugin.loadExternalAppPackages();
      }));
  new Setting(panel)
    .setName("External app package folder")
    .setDesc(`Folder scanned recursively for app package folders with manifest.json files. Use ${PLUGIN_DIR_TOKEN} to keep app packages inside this plugin directory.`)
    .addText((text) => text
      .setValue(plugin.settings.externalAppPackagesPath)
      .onChange(async (value) => {
        plugin.settings.externalAppPackagesPath = value.trim() || DEFAULT_SETTINGS.externalAppPackagesPath;
        await plugin.saveSettings();
      }));
  new Setting(panel)
    .setName("Reload external app packages")
    .setDesc("Read manifest.json files from the external app package folder and register them in the app package graph.")
    .addButton((button) => button
      .setButtonText("Reload")
      .onClick(() => void plugin.loadExternalAppPackages()));
}

function renderAppPackageSurface(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const registry = plugin.runtime.appPackages;
  const diagnostics = registry.diagnostics();
  const panel = containerEl.createDiv({ cls: "lifeos-panel lifeos-settings-app-surface" });
  panel.createDiv({ cls: "lifeos-section-title", text: "应用中心" });
  panel.createDiv({
    cls: "lifeos-settings-contract-note",
    text: "这里展示应用能做什么，并提供直接入口。底层诊断保留在高级设置里。"
  });

  const metrics = panel.createDiv({ cls: "lifeos-metrics" });
  renderMetric(metrics, "应用", diagnostics.appCount);
  renderMetric(metrics, "动作", registry.templates().length);
  renderMetric(metrics, "提醒", diagnostics.warningCount);

  renderAppGraphOverview(panel, registry, {
    title: "应用能力地图",
    detail: "选择一个应用，查看它能执行的常用动作。",
    compact: true,
    mode: "simple",
    onOpenAction: (actionId) => plugin.openAppActionTemplate(actionId),
    onOpenApp: (appId) => void plugin.openContractExplorer(appId)
  });
}

function renderStatusOverview(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const panel = containerEl.createDiv({ cls: "lifeos-panel lifeos-settings-status" });
  panel.createDiv({ cls: "lifeos-section-title", text: "状态概览" });
  const runtimeStatus = plugin.runtime.status();
  const appDiagnostics = plugin.runtime.appPackages.diagnostics();
  const contractDiagnostics = plugin.runtime.applicationContracts.diagnostics();
  const metrics = panel.createDiv({ cls: "lifeos-metrics" });
  renderMetric(metrics, "索引", runtimeStatus.started ? "运行中" : "未启动");
  renderMetric(metrics, "待处理", runtimeStatus.queue?.pending ?? 0);
  renderMetric(metrics, "错误", appDiagnostics.warningCount + contractDiagnostics.warningCount);
}

function renderContractDeliverySurface(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const registry = plugin.runtime.applicationContracts;
  const diagnostics = registry.diagnostics();
  const contracts = registry.list();
  const panel = containerEl.createDiv({ cls: "lifeos-panel lifeos-settings-contract-surface" });
  panel.createDiv({ cls: "lifeos-section-title", text: "契约交付面" });
  panel.createDiv({
    cls: "lifeos-settings-contract-note",
    text: "This section exposes atom/object/contract relationships, not just runtime toggles."
  });

  const metrics = panel.createDiv({ cls: "lifeos-metrics" });
  renderMetric(metrics, "Contracts", diagnostics.contractCount);
  renderMetric(metrics, "Bindings", contracts.reduce((sum, contract) => sum + bindingLabels(contract).length, 0));
  renderMetric(metrics, "Templates", diagnostics.templateCount);
  renderMetric(metrics, "Warnings", diagnostics.warningCount);

  const actions = panel.createDiv({ cls: "lifeos-settings-contract-actions" });
  new Setting(actions)
    .setName("Contract Explorer")
    .setDesc("Inspect atom/object bindings, resources, views, templates, and docs.")
    .addButton((button) => button
      .setButtonText("Open")
      .onClick(() => void plugin.openContractExplorer()));
  new Setting(actions)
    .setName("Diagnostics")
    .setDesc("Open the runtime diagnostics view and contract warnings.")
    .addButton((button) => button
      .setButtonText("Open")
      .onClick(() => void plugin.openDiagnostics()));

  const tableShell = panel.createDiv({ cls: "lifeos-table-scroll" });
  const table = tableShell.createEl("table", { cls: "lifeos-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["Contract", "Bindings", "Resources", "Views", "Templates", "Docs"]) {
    head.createEl("th", { text: label });
  }
  const body = table.createEl("tbody");
  for (const contract of contracts) {
    const row = body.createEl("tr");
    row.createEl("td", { text: `${contract.label} (${contract.namespace})` });
    row.createEl("td", { text: contractBindingSummary(contract) });
    row.createEl("td", { text: contractResourceSummary(contract) });
    row.createEl("td", { text: contractViewSummary(contract) });
    row.createEl("td", { text: contract.templates.map((template) => template.id).join(", ") || "-" });
    row.createEl("td", { text: contract.docs.summary });
  }
}

function renderMetric(container: HTMLElement, label: string, value: number | string): void {
  const card = container.createDiv({ cls: "lifeos-metric-card" });
  card.createDiv({ cls: "lifeos-metric-label", text: label });
  card.createDiv({ cls: "lifeos-metric-value", text: String(value) });
}

function contractBindingSummary(contract: LifeOSApplicationContractDefinition): string {
  return bindingLabels(contract).join(", ") || "-";
}

function contractResourceSummary(contract: LifeOSApplicationContractDefinition): string {
  return [
    ...(contract.resources.projections ?? []).map((item) => `projection:${item.namespace}`),
    ...(contract.resources.caches ?? []).map((item) => `cache:${item.namespace}`),
    ...(contract.resources.indexes ?? []).map((item) => `index:${item.namespace}`),
    ...(contract.resources.metrics ?? []).map((item) => `metric:${item.key}`)
  ].join(", ") || "-";
}

function contractViewSummary(contract: LifeOSApplicationContractDefinition): string {
  return contract.views.map((item) => `${item.viewType}:${item.owner ?? "contract"}`).join(", ") || "-";
}

function bindingLabels(contract: LifeOSApplicationContractDefinition): string[] {
  return [
    ...(contract.bindings.atoms ?? []).map((item) => `atom:${item.atomRef ?? item.type}`),
    ...(contract.bindings.objects ?? []).map((item) => `object:${item.objectRef ?? item.objectType}`),
    ...(contract.bindings.extensions ?? []).map((item) => `extension:${item.namespace}`),
    ...(contract.bindings.tags ?? []).map((item) => `tag:${item.tag}`),
    ...(contract.bindings.links ?? []).map((item) => `link:${item.role ?? item.targetObjectType ?? "any"}`)
  ];
}
