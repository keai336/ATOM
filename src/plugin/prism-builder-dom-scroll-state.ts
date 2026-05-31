export interface PrismBuilderScrollState {
  contentTop: number;
  configTop: number;
  previewTop: number;
}

export function capturePrismBuilderScrollState(contentEl: HTMLElement): PrismBuilderScrollState {
  return {
    contentTop: contentEl.scrollTop,
    configTop: contentEl.querySelector<HTMLElement>(".atom-prism-builder-config")?.scrollTop ?? 0,
    previewTop: contentEl.querySelector<HTMLElement>(".atom-prism-builder-preview")?.scrollTop ?? 0
  };
}

export function restorePrismBuilderScrollState(contentEl: HTMLElement, scroll: PrismBuilderScrollState): void {
  contentEl.scrollTop = scroll.contentTop;
  const config = contentEl.querySelector<HTMLElement>(".atom-prism-builder-config");
  const preview = contentEl.querySelector<HTMLElement>(".atom-prism-builder-preview");
  if (config) config.scrollTop = scroll.configTop;
  if (preview) preview.scrollTop = scroll.previewTop;
}
