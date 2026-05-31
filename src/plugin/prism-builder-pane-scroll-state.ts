export type PrismBuilderPane = "config" | "preview";

export interface PrismBuilderPaneScrollTops {
  config: number;
  preview: number;
}

export interface PrismBuilderPaneScrollTransition {
  contentTopByPane: PrismBuilderPaneScrollTops;
  restoreContentTop: number;
}

export function createPrismBuilderPaneScrollTops(): PrismBuilderPaneScrollTops {
  return {
    config: 0,
    preview: 0
  };
}

export function switchPrismBuilderPaneScrollTops(
  contentTopByPane: PrismBuilderPaneScrollTops,
  currentPane: PrismBuilderPane,
  currentContentTop: number,
  nextPane: PrismBuilderPane
): PrismBuilderPaneScrollTransition {
  const nextContentTopByPane = {
    ...contentTopByPane,
    [currentPane]: currentContentTop
  };
  return {
    contentTopByPane: nextContentTopByPane,
    restoreContentTop: nextContentTopByPane[nextPane]
  };
}
