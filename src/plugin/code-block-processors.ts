import { parseViewBlock } from "../view/view-registry";
import { executeQuery } from "../query/query-executor";
import { parseQueryBlock } from "../query/query-parser";
import { renderQueryError, renderQueryResult } from "../query/query-renderer";
import { createScriptContext } from "../script/script-context";
import { ScriptBlockRunner } from "../script/script-runner";
import type AtomPlugin from "../main";

export function registerCodeBlockProcessors(plugin: AtomPlugin): void {
  plugin.registerMarkdownCodeBlockProcessor("lifeos-view", async (source, el) => {
    if (!plugin.runtime.status().started) await plugin.runtime.start();
    el.addClass("lifeos-view");
    el.addClass("atom-view");
    const block = parseViewBlock(source);
    await plugin.runtime.views.render(block.name, el, {
      app: plugin.app,
      consumers: plugin.runtime.consumers,
      refreshCurrentFile: () => plugin.runtime.ensureFresh("view")
    }, block.params);
  });
  plugin.registerMarkdownCodeBlockProcessor("atom-view", async (source, el) => {
    if (!plugin.runtime.status().started) await plugin.runtime.start();
    el.addClass("atom-view");
    const block = parseViewBlock(source);
    await plugin.runtime.views.render(block.name, el, {
      app: plugin.app,
      consumers: plugin.runtime.consumers,
      refreshCurrentFile: () => plugin.runtime.ensureFresh("view")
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

  plugin.registerMarkdownCodeBlockProcessor("lifeos-script", async (source, el) => {
    if (!plugin.runtime.status().started) await plugin.runtime.start();
    await plugin.runtime.ensureFresh("script");
    const context = createScriptContext({
      app: plugin.app,
      store: plugin.runtime.store,
      consumers: plugin.runtime.consumers,
      container: el
    });
    await new ScriptBlockRunner().execute(source, context);
  });
}
