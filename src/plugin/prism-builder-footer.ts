export type PrismBuilderFooterActionKey = "saveAs" | "updateOrSave" | "delete" | "submit";

export interface PrismBuilderFooterState {
  activeUserPresetId?: string;
  hasExistingBlock?: boolean;
}

export interface PrismBuilderFooterActionHandlers {
  onSaveAs(): void;
  onUpdateOrSave(): void;
  onDelete(): void;
  onSubmit(): void;
}

export interface PrismBuilderFooterButtonSpec {
  key: PrismBuilderFooterActionKey;
  text: string;
  className: string;
}

export function prismBuilderFooterButtonSpecs(state: PrismBuilderFooterState): PrismBuilderFooterButtonSpec[] {
  return [
    {
      key: "saveAs",
      text: "另存为我的预设",
      className: "atom-prism-builder-secondary"
    },
    {
      key: "updateOrSave",
      text: state.activeUserPresetId ? "更新我的预设" : "保存为我的预设",
      className: "atom-prism-builder-secondary"
    },
    ...(state.activeUserPresetId ? [{
      key: "delete" as const,
      text: "删除预设",
      className: "atom-prism-builder-secondary"
    }] : []),
    {
      key: "submit",
      text: state.hasExistingBlock ? "更新视图" : "插入视图",
      className: "mod-cta atom-prism-builder-submit"
    }
  ];
}

export function renderPrismBuilderFooter(
  container: HTMLElement,
  state: PrismBuilderFooterState,
  handlers: PrismBuilderFooterActionHandlers
): void {
  const footer = container.createDiv({ cls: "atom-prism-builder-footer" });
  for (const spec of prismBuilderFooterButtonSpecs(state)) {
    const button = footer.createEl("button", {
      cls: spec.className,
      text: spec.text,
      attr: { type: "button" }
    });
    button.addEventListener("click", () => handlerFor(spec.key, handlers)());
  }
}

function handlerFor(
  key: PrismBuilderFooterActionKey,
  handlers: PrismBuilderFooterActionHandlers
): () => void {
  switch (key) {
    case "saveAs":
      return handlers.onSaveAs;
    case "updateOrSave":
      return handlers.onUpdateOrSave;
    case "delete":
      return handlers.onDelete;
    case "submit":
      return handlers.onSubmit;
  }
}
