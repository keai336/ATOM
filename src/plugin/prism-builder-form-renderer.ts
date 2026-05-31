export interface PrismBuilderTextSuggestion {
  value: string;
  label?: string;
}

export interface PrismBuilderSelectRenderInput {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange(value: string): void;
}

export interface PrismBuilderTextRenderInput {
  label: string;
  value: string;
  placeholder: string;
  onChange(value: string): void;
}

export interface PrismBuilderTextSuggestionsRenderInput extends PrismBuilderTextRenderInput {
  listId: string;
  suggestions: Array<string | PrismBuilderTextSuggestion>;
}

export interface PrismBuilderDropdownControl {
  addOption(value: string, label: string): this;
  setValue(value: string): this;
  onChange(callback: (value: string) => void): this;
}

export interface PrismBuilderTextControl {
  inputEl: {
    setAttr(name: string, value: string): void;
  };
  setPlaceholder(value: string): this;
  setValue(value: string): this;
  onChange(callback: (value: string) => void): this;
}

export interface PrismBuilderSettingControl {
  setName(name: string): this;
  addDropdown(callback: (control: PrismBuilderDropdownControl) => void): this;
  addText(callback: (control: PrismBuilderTextControl) => void): this;
}

export type PrismBuilderSettingFactory = (container: HTMLElement) => PrismBuilderSettingControl;

export function createPrismBuilderFormSection(container: HTMLElement, title: string): HTMLElement {
  const section = container.createDiv({ cls: "atom-prism-builder-section" });
  section.createDiv({ cls: "atom-prism-builder-section-title", text: title });
  return section;
}

export function renderPrismBuilderSelect(
  container: HTMLElement,
  input: PrismBuilderSelectRenderInput,
  createSetting: PrismBuilderSettingFactory
): void {
  createSetting(container).setName(input.label).addDropdown((dropdown) => {
    for (const [optionValue, optionLabel] of input.options) dropdown.addOption(optionValue, optionLabel);
    dropdown.setValue(input.value);
    dropdown.onChange(input.onChange);
  });
}

export function renderPrismBuilderText(
  container: HTMLElement,
  input: PrismBuilderTextRenderInput,
  createSetting: PrismBuilderSettingFactory
): void {
  createSetting(container).setName(input.label).addText((text) => {
    text.setPlaceholder(input.placeholder);
    text.setValue(input.value);
    text.onChange(input.onChange);
  });
}

export function renderPrismBuilderTextWithSuggestions(
  container: HTMLElement,
  input: PrismBuilderTextSuggestionsRenderInput,
  createSetting: PrismBuilderSettingFactory
): void {
  createSetting(container).setName(input.label).addText((text) => {
    text.setPlaceholder(input.placeholder);
    text.setValue(input.value);
    text.inputEl.setAttr("list", input.listId);
    text.onChange(input.onChange);
  });
  const list = container.createEl("datalist", { attr: { id: input.listId } });
  for (const suggestion of input.suggestions) {
    const value = typeof suggestion === "string" ? suggestion : suggestion.value;
    const label = typeof suggestion === "string" ? undefined : suggestion.label;
    list.createEl("option", { attr: { value, ...(label ? { label } : {}) } });
  }
}
