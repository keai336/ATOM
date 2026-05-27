import { parseViewBlock } from "../view/view-registry";
import { executeQuery } from "../query/query-executor";
import { parseQueryBlock } from "../query/query-parser";
import { renderQueryError, renderQueryResult } from "../query/query-renderer";
import { createScriptContext } from "../script/script-context";
import { ScriptBlockRunner } from "../script/script-runner";
import type AtomPlugin from "../main";

export function registerCodeBlockProcessors(plugin: AtomPlugin): void {
  plugin.registerMarkdownCodeBlockProcessor("atom-view", async (source, el, context) => {
    if (!plugin.runtime.status().started) await plugin.runtime.start();
    el.addClass("atom-view");
    const block = parseViewBlock(source);
    await plugin.runtime.views.render(block.name, el, {
      app: plugin.app,
      consumers: plugin.runtime.consumers,
      store: plugin.runtime.store,
      refreshCurrentFile: () => plugin.runtime.ensureFresh("view"),
      editPrism: block.name === "prism"
        ? (params) => {
          void import("./prism-builder-modal").then(({ PrismBuilderModal }) => {
            new PrismBuilderModal(plugin, params, async (markdown) => {
              const workspace = plugin.app.workspace as unknown as {
                activeEditor?: {
                  file?: { path?: string } | null;
                  editor?: {
                    getLine(line: number): string;
                    replaceRange(text: string, from: { line: number; ch: number }, to: { line: number; ch: number }): void;
                  };
                };
              };
              const activeEditor = workspace.activeEditor;
              const section = context.getSectionInfo(el);
              if (!activeEditor?.editor || !section || activeEditor.file?.path !== context.sourcePath) {
                throw new Error("请在当前 Markdown 文件中打开该视图后再更新。");
              }
              const endText = activeEditor.editor.getLine(section.lineEnd);
              activeEditor.editor.replaceRange(
                markdown.trimEnd(),
                { line: section.lineStart, ch: 0 },
                { line: section.lineEnd, ch: endText.length }
              );
            }).open();
          });
        }
        : undefined
    }, block.params);
  });

  plugin.registerMarkdownCodeBlockProcessor("atom-query", async (source, el) => {
    if (!plugin.runtime.status().started) await plugin.runtime.start();
    await plugin.runtime.ensureFresh("query");
    try {
      const spec = parseQueryBlock(source);
      const result = await executeQuery(plugin.runtime.store, spec);
      renderQueryResult(el, result, { app: plugin.app, display: spec.display });
    } catch (error) {
      renderQueryError(el, error);
    }
  });

  plugin.registerMarkdownCodeBlockProcessor("atom-script", async (source, el) => {
    if (!plugin.runtime.status().started) await plugin.runtime.start();
    await plugin.runtime.ensureFresh("script");
    const context = createScriptContext({
      app: plugin.app,
      store: plugin.runtime.store,
      consumers: plugin.runtime.consumers,
      container: el,
      applicationContracts: plugin.runtime.applicationContracts,
      projectionFields: (namespace) => plugin.runtime.projectionFields(namespace)
    });
    await new ScriptBlockRunner().execute(source, context);
  });
}
