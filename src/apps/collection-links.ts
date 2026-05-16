import type { App } from "obsidian";
import { ViewKit, currentFilePath, pathBaseName } from "../view/views/shared";

export interface AppCollectionLink {
  label: string;
  sourcePath: string;
}

export const APP_COLLECTION_LINKS: AppCollectionLink[] = [
  // Vault note paths for the shared aggregate entry pages.
  { label: "钱包集合", sourcePath: "聚合/钱包集合.md" },
  { label: "财务分析", sourcePath: "聚合/财务分析.md" },
  { label: "生活成本", sourcePath: "聚合/生活成本.md" },
  { label: "财务应用集", sourcePath: "聚合/财务应用集.md" }
];

export function renderAppCollectionBar(
  container: HTMLElement,
  context: { app: App },
  barClassName: string,
  chipClassName: string
): void {
  const activePath = currentFilePath({ app: context.app }) ?? "";
  const bar = container.createDiv({ cls: barClassName });
  for (const link of APP_COLLECTION_LINKS) {
    const button = bar.createEl("button", {
      cls: `${chipClassName}${pathBaseName(activePath) === pathBaseName(link.sourcePath) ? " is-active" : ""}`,
      text: link.label,
      attr: { type: "button" }
    });
    ViewKit.bindSourceOpen(context.app, button, { sourcePath: link.sourcePath });
  }
}
