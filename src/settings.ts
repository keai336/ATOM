import { App, PluginSettingTab, Setting } from "obsidian";
import type LifeOSPlugin from "./main";

export interface LifeOSSettings {
  diaryScope: string[];
  eventScope: string[];
  personScope: string[];
  projectScope: string[];
  walletScope: string[];
  taskScope: string[];
  maxIndexBatchSize: number;
  enableBackgroundIndex: boolean;
  debugMode: boolean;
}

export const DEFAULT_SETTINGS: LifeOSSettings = {
  diaryScope: ["01 日记"],
  eventScope: ["02 事件"],
  personScope: ["03 人物"],
  projectScope: ["04 项目"],
  walletScope: ["钱包合集.md", "账本.md"],
  taskScope: ["04 项目"],
  maxIndexBatchSize: 25,
  enableBackgroundIndex: true,
  debugMode: false
};

export class LifeOSSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: LifeOSPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "LifeOS IndexedDB Runtime" });
    scopeSetting(containerEl, "Diary scope", this.plugin.settings.diaryScope, async (value) => {
      this.plugin.settings.diaryScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Event scope", this.plugin.settings.eventScope, async (value) => {
      this.plugin.settings.eventScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Person scope", this.plugin.settings.personScope, async (value) => {
      this.plugin.settings.personScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Project scope", this.plugin.settings.projectScope, async (value) => {
      this.plugin.settings.projectScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Wallet scope", this.plugin.settings.walletScope, async (value) => {
      this.plugin.settings.walletScope = splitScope(value);
      await this.plugin.saveSettings();
    });
    scopeSetting(containerEl, "Task scope", this.plugin.settings.taskScope, async (value) => {
      this.plugin.settings.taskScope = splitScope(value);
      await this.plugin.saveSettings();
    });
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

function scopeSetting(containerEl: HTMLElement, name: string, value: string[], onChange: (value: string) => Promise<void>): void {
  new Setting(containerEl)
    .setName(name)
    .addText((text) => text
      .setValue(value.join(", "))
      .onChange(onChange));
}

function splitScope(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

