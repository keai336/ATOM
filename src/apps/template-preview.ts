import { Setting } from "obsidian";
import type { AppActionTemplate } from "./app-actions";
import {
  type TemplateInsertSpec,
  getGradientForTemplate,
  translateFieldKey,
  currentDateString
} from "./template-constants";
import type { IWizardModal } from "./template-wizard-renderer";

export function renderPreviewAndAction(modal: IWizardModal, contentEl: HTMLElement, template: TemplateInsertSpec): void {
  const cardContainer = contentEl.createDiv({ cls: "atom-card-simulator-container" });
  const card = cardContainer.createDiv({ cls: "atom-card-simulator" });

  const colors = getGradientForTemplate(template.id);
  card.style.background = `linear-gradient(135deg, ${colors.from}, ${colors.to})`;

  const cardHeader = card.createDiv({ cls: "atom-card-simulator-header" });
  cardHeader.createDiv({ cls: "atom-card-simulator-brand", text: "atom capability" });
  cardHeader.createDiv({ cls: "atom-card-simulator-type", text: template.kind.toUpperCase() });

  card.createDiv({ cls: "atom-card-simulator-title", text: template.label });

  card.createDiv({ cls: "atom-card-simulator-body" });

  const details = contentEl.createEl("details", { cls: "atom-preview-source-details" });
  details.createEl("summary", { text: "查看原始 Markdown" });
  const preview = details.createEl("pre", { cls: "atom-contract-template-preview" });
  preview.setAttribute("data-preview", "1");

  void updatePreview(modal, template.id);

  const actionSetting = new Setting(contentEl);
  actionSetting.settingEl.addClass("atom-workflow-shell-cta");
  actionSetting.addButton((button) => button
      .setButtonText(template.target === "new-note" || modal.target === "new-note" ? "创建页面" : "插入到当前光标")
      .setCta()
      .onClick(async () => {
        await modal.plugin.insertRenderedContractTemplate(template.id, modal.params, modal.target);
        modal.close();
      }));
}

export function renderActionPreviewAndButton(modal: IWizardModal, contentEl: HTMLElement, action: AppActionTemplate): void {
  const details = contentEl.createEl("details", { cls: "atom-preview-source-details atom-action-preview-details" });
  details.setAttribute("open", "true");
  details.createEl("summary", { text: "预览将写入的 Markdown" });
  const preview = details.createEl("pre", { cls: "atom-contract-template-preview" });
  preview.setAttribute("data-action-preview", action.id);
  updateActionPreview(modal, action);
  const actionSetting = new Setting(contentEl);
  actionSetting.settingEl.addClass("atom-workflow-shell-cta");
  actionSetting.addButton((button) => button
      .setButtonText(action.target === "new-note" ? "创建页面" : "插入到当前光标")
      .setCta()
      .onClick(async () => {
        await modal.plugin.insertRenderedAppAction(action.id, modal.params);
        modal.close();
      }));
}

export async function updatePreview(modal: IWizardModal, templateId: string): Promise<void> {
  const preview = modal.contentEl.querySelector("[data-preview='1']");
  if (!preview) return;
  try {
    const markdown = await modal.plugin.runtime.applicationContracts.renderTemplate(templateId, modal.params, {
      currentPath: modal.plugin.app.workspace.getActiveFile()?.path
    });
    preview.textContent = markdown;

    const cardBody = modal.contentEl.querySelector(".atom-card-simulator-body");
    if (cardBody) {
      cardBody.empty();

      const fields = Object.entries(modal.params);
      if (fields.length > 0) {
        const statsGrid = cardBody.createDiv({ cls: "atom-card-simulator-stats" });
        for (const [k, v] of fields) {
          if (k === "preset" || k === "target" || !v) continue;
          const stat = statsGrid.createDiv({ cls: "atom-card-simulator-stat" });
          stat.createDiv({ cls: "atom-card-simulator-stat-label", text: translateFieldKey(k) });
          stat.createDiv({ cls: "atom-card-simulator-stat-value", text: String(v) });
        }
      } else {
        cardBody.createDiv({ cls: "atom-card-simulator-fallback", text: "无参数配置" });
      }
    }
  } catch (error) {
    preview.textContent = error instanceof Error ? error.message : String(error);
  }
}

export function updateActionPreview(modal: IWizardModal, action: AppActionTemplate): void {
  const preview = modal.contentEl.querySelector(`[data-action-preview='${action.id}']`);
  if (!preview) return;
  try {
    const today = currentDateString();
    preview.textContent = action.render(modal.params, {
      currentDate: today,
      currentPath: modal.plugin.app.workspace.getActiveFile()?.path
    });
  } catch (error) {
    preview.textContent = error instanceof Error ? error.message : String(error);
  }
}
