import { App, PluginSettingTab, Setting } from "obsidian";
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
    new Setting(containerEl)
      .setName("Max index batch size")
      .addText((text) => text
        .setValue(String(this.plugin.settings.maxIndexBatchSize))
        .onChange(async (value) => {
          this.plugin.settings.maxIndexBatchSize = Math.max(1, Number(value) || DEFAULT_SETTINGS.maxIndexBatchSize);
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName("Enable background index")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.enableBackgroundIndex)
        .onChange(async (value) => {
          this.plugin.settings.enableBackgroundIndex = value;
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName("Debug mode")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.debugMode)
        .onChange(async (value) => {
          this.plugin.settings.debugMode = value;
          await this.plugin.saveSettings();
        }));
  }
}
