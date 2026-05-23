import type { App, Plugin } from "obsidian";
import type { AtomExtensionAPI } from "../../src/api";

export function registerReadingExtension(plugin: Plugin, app: App): void {
  const atom = (app as unknown as {
    plugins: { getPlugin(id: string): { getAPI?: () => AtomExtensionAPI } | undefined };
  }).plugins.getPlugin("atom")?.getAPI?.();

  if (!atom) {
    console.warn("atom is not enabled.");
    return;
  }

  const unregisterAtom = atom.registerAtomType({
    type: "reading",
    matches: (text) => /\bREAD\s*:/i.test(text),
    parseValue: (text) => ({
      pages: Number(text.match(/\bREAD\s*:\s*(\d+)/i)?.[1] ?? 0)
    })
  });

  const unregisterView = atom.registerView("reading-summary", async (ctx) => {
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
