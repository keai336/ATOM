import { Setting } from "obsidian";
import {
  type AppActionTemplate,
  type AppActionField,
  defaultAppActionValue,
  isAppActionFieldVisible
} from "./app-actions";
import {
  type TemplateInsertSpec,
  currentDateString,
  defaultModalFieldValue
} from "./template-constants";
import type { IWizardModal } from "./template-wizard-renderer";

export function renderActionFields(modal: IWizardModal, contentEl: HTMLElement, action: AppActionTemplate): void {
  const currentDate = currentDateString();
  for (const field of action.fields) {
    if (modal.params[field.key] === undefined) {
      modal.params[field.key] = defaultAppActionValue(field, currentDate);
    }
  }
  if (modal.params.preset === "yearly" && (modal.params.days === "" || modal.params.days === 30)) {
    modal.params.days = 365;
  }
  if (modal.params.preset === "monthly" && (modal.params.days === "" || modal.params.days === 365)) {
    modal.params.days = 30;
  }
  for (const field of action.fields) {
    if (!isAppActionFieldVisible(field, modal.params)) continue;
    renderActionField(modal, contentEl, action, field);
  }
}

export function renderActionField(modal: IWizardModal, contentEl: HTMLElement, action: AppActionTemplate, field: AppActionField): void {
  const current = modal.params[field.key] ?? "";
  const setting = new Setting(contentEl).setName(field.label).setDesc(field.help ?? "");
  if (field.type === "select" && (field.options?.length ?? 0) > 0) {
    setting.addDropdown((dropdown) => {
      for (const option of field.options ?? []) dropdown.addOption(option.value, option.label);
      dropdown.setValue(String(current ?? field.options?.[0]?.value ?? ""));
      dropdown.onChange((value) => {
        modal.params[field.key] = value;
        modal.renderPreservingScroll();
      });
    });
    return;
  }
  if (field.type === "checkbox") {
    setting.addToggle((toggle) => {
      toggle.setValue(Boolean(current));
      toggle.onChange((value) => {
        modal.params[field.key] = value;
        modal.renderPreservingScroll();
      });
    });
    return;
  }
  setting.addText((text) => {
    text.setValue(String(current ?? ""));
    text.inputEl.type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
    text.onChange((value) => {
      modal.params[field.key] = field.type === "number" ? Number(value) : value;
      if (action.fields.some((item) => item.visibleWhen?.[field.key] !== undefined)) {
        modal.renderPreservingScroll();
      } else {
        // 调用 modal 暴露的 updateActionPreview 方法进行增量更新
        const updater = modal as unknown as { updateActionPreview(act: AppActionTemplate): void };
        if (typeof updater.updateActionPreview === "function") {
          updater.updateActionPreview(action);
        }
      }
    });
  });
}

export function renderTemplateFields(modal: IWizardModal, contentEl: HTMLElement, template: TemplateInsertSpec, templateId: string): void {
  for (const field of template.fields ?? []) {
    const current = modal.params[field.name] ?? defaultModalFieldValue(field.default);
    modal.params[field.name] = current;
    const setting = new Setting(contentEl).setName(field.label).setDesc(field.description ?? "");
    if (field.type === "select" && (field.options?.length ?? 0) > 0) {
      setting.addDropdown((dropdown) => {
        for (const option of field.options ?? []) dropdown.addOption(option, option);
        const initial = String(current ?? field.default ?? field.options?.[0] ?? "");
        dropdown.setValue(initial);
        modal.params[field.name] = initial;
        dropdown.onChange((value) => {
          modal.params[field.name] = value;
          // 调用 modal 暴露的 updatePreview 方法进行增量更新
          const updater = modal as unknown as { updatePreview(tId: string): Promise<void> };
          if (typeof updater.updatePreview === "function") {
            void updater.updatePreview(templateId);
          }
        });
      });
      continue;
    }
    if (field.type === "boolean") {
      setting.addToggle((toggle) => {
        const initial = Boolean(current);
        toggle.setValue(initial);
        modal.params[field.name] = initial;
        toggle.onChange((value) => {
          modal.params[field.name] = value;
          const updater = modal as unknown as { updatePreview(tId: string): Promise<void> };
          if (typeof updater.updatePreview === "function") {
            void updater.updatePreview(templateId);
          }
        });
      });
      continue;
    }
    setting.addText((text) => {
      text.setValue(String(current ?? ""));
      text.inputEl.type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
      text.onChange((value) => {
        modal.params[field.name] = field.type === "number" ? Number(value) : value;
        const updater = modal as unknown as { updatePreview(tId: string): Promise<void> };
        if (typeof updater.updatePreview === "function") {
          void updater.updatePreview(templateId);
        }
      });
    });
  }
}
