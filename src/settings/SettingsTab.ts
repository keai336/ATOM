import { App, PluginSettingTab, Setting } from "obsidian";
import type { LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import type LifeOSPlugin from "../main";
import { DEFAULT_SETTINGS } from "./defaults";

export class LifeOSSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: LifeOSPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "LifeOS IndexedDB Runtime" });
    renderRuntimeSettings(containerEl, this.plugin);
    renderAppPackageSurface(containerEl, this.plugin);
    renderContractDeliverySurface(containerEl, this.plugin);
  }
}

function renderRuntimeSettings(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const panel = containerEl.createDiv({ cls: "lifeos-panel" });
  panel.createDiv({ cls: "lifeos-section-title", text: "Runtime settings" });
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
    .setDesc("Load app package manifests from the vault instead of requiring every app to be compiled into main.js.")
    .addToggle((toggle) => toggle
      .setValue(plugin.settings.enableExternalAppPackages)
      .onChange(async (value) => {
        plugin.settings.enableExternalAppPackages = value;
        await plugin.saveSettings();
        await plugin.loadExternalAppPackages();
      }));
  new Setting(panel)
    .setName("External app package folder")
    .setDesc("Folder containing app package folders with manifest.json files.")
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
  panel.createDiv({ cls: "lifeos-section-title", text: "Application package graph" });
  panel.createDiv({
    cls: "lifeos-settings-contract-note",
    text: "Apps reference shared atom/object definitions. Atom definitions are not repeated inside each contract."
  });

  const metrics = panel.createDiv({ cls: "lifeos-metrics" });
  renderMetric(metrics, "Apps", diagnostics.appCount);
  renderMetric(metrics, "Atom defs", diagnostics.atomDefinitionCount);
  renderMetric(metrics, "Object defs", diagnostics.objectDefinitionCount);
  renderMetric(metrics, "Consumes", diagnostics.consumeBindingCount);
  renderMetric(metrics, "Plans", diagnostics.queryPlanCount);
  renderMetric(metrics, "Warnings", diagnostics.warningCount);

  const atomMap = panel.createDiv({ cls: "lifeos-settings-app-map" });
  atomMap.createDiv({ cls: "lifeos-section-title", text: "Shared atoms" });
  for (const atom of registry.listAtoms()) {
    const apps = registry.appsForAtom(atom.id).map((app) => app.title).join(", ") || "-";
    atomMap.createDiv({ text: `${atom.label} (${atom.id}) -> ${apps}` });
  }

  const tableShell = panel.createDiv({ cls: "lifeos-table-scroll" });
  const table = tableShell.createEl("table", { cls: "lifeos-table" });
  const head = table.createEl("thead").createEl("tr");
  for (const label of ["App", "Atom refs", "Object refs", "Consumes", "Resources", "Views", "Scripts", "Docs"]) {
    head.createEl("th", { text: label });
  }
  const body = table.createEl("tbody");
  for (const appPackage of registry.list()) {
    const row = body.createEl("tr");
    row.createEl("td", { text: `${appPackage.title} (${appPackage.id})` });
    row.createEl("td", { text: appPackage.atomRefs.join(", ") || "-" });
    row.createEl("td", { text: appPackage.objectRefs.join(", ") || "-" });
    row.createEl("td", { text: appPackage.consumes.map((item) => consumeLabel(item)).join("; ") || "-" });
    row.createEl("td", { text: appPackage.resources.join(", ") || "-" });
    row.createEl("td", { text: appPackage.views.join(", ") || "-" });
    row.createEl("td", { text: (appPackage.scripts ?? []).map((script) => `${script.kind}:${script.path}`).join(", ") || "-" });
    row.createEl("td", { text: appPackage.docs.join(", ") || "-" });
  }
}

function renderContractDeliverySurface(containerEl: HTMLElement, plugin: LifeOSPlugin): void {
  const registry = plugin.runtime.applicationContracts;
  const diagnostics = registry.diagnostics();
  const contracts = registry.list();
  const panel = containerEl.createDiv({ cls: "lifeos-panel lifeos-settings-contract-surface" });
  panel.createDiv({ cls: "lifeos-section-title", text: "Contract delivery surface" });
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

function consumeLabel(item: { atomRef?: string; objectRef?: string; extensionRef?: string; resourceRef?: string; relation: string }): string {
  const target = item.atomRef ? `atom:${item.atomRef}`
    : item.objectRef ? `object:${item.objectRef}`
      : item.resourceRef ? `resource:${item.resourceRef}`
        : item.extensionRef ? `extension:${item.extensionRef}`
          : "unknown";
  return `${target}/${item.relation}`;
}

function renderMetric(container: HTMLElement, label: string, value: number): void {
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
