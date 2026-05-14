import type { App, Plugin } from "obsidian";
import type { LifeOSExtensionAPI } from "../../src/api";

export function registerReadingExtension(plugin: Plugin, app: App): void {
  const lifeos = (app as unknown as {
    plugins: { getPlugin(id: string): { getAPI?: () => LifeOSExtensionAPI } | undefined };
  }).plugins.getPlugin("lifeos-indexeddb-runtime")?.getAPI?.();

  if (!lifeos) {
    console.warn("LifeOS IndexedDB Runtime is not enabled.");
    return;
  }

  const unregisterAtom = lifeos.registerAtomType({
    type: "reading",
    matches: (text) => /\bREAD\s*:/i.test(text),
    parseValue: (text) => ({
      pages: Number(text.match(/\bREAD\s*:\s*(\d+)/i)?.[1] ?? 0)
    })
  });

  const unregisterView = lifeos.registerView("reading-summary", async (ctx) => {
    const atoms = await ctx.consumers.activity.all();
    const readings = atoms.items.filter((item) => item.atomType === "reading");
    ctx.ui.renderBoundedList(ctx.container, {
      title: "阅读记录",
      items: readings,
      renderItem: (list, item) => {
        ctx.ui.renderDisplay(list.createDiv(), {
          app: ctx.app,
          text: item.displayText,
          sourcePath: item.sourcePath,
          line: item.line
        });
      }
    });
  }, { description: "Reading atom summary" });

  plugin.register(() => {
    unregisterView();
    unregisterAtom();
  });
}
