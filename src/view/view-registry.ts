import type { App } from "obsidian";
import type { LifeOSConsumers } from "../consumer/consumers";

export interface ViewContext {
  app: App;
  consumers: LifeOSConsumers;
}

export type ViewRenderer = (container: HTMLElement, context: ViewContext, params: Record<string, string>) => Promise<void> | void;

export class ViewRegistry {
  private readonly renderers = new Map<string, ViewRenderer>();

  register(name: string, renderer: ViewRenderer): void {
    this.renderers.set(name, renderer);
  }

  async render(name: string, container: HTMLElement, context: ViewContext, params: Record<string, string> = {}): Promise<void> {
    const renderer = this.renderers.get(name);
    container.empty();
    if (!renderer) {
      container.createDiv({ text: `Unknown LifeOS view: ${name}` });
      return;
    }
    await renderer(container, context, params);
  }
}

export function parseViewBlock(source: string): { name: string; params: Record<string, string> } {
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let name = "diagnostics";
  const params: Record<string, string> = {};
  for (const line of lines) {
    const [key, ...rest] = line.split(":");
    if (key && rest.length) {
      params[key.trim()] = rest.join(":").trim();
    } else if (line) {
      name = line;
    }
  }
  if (params.type) name = params.type;
  return { name, params };
}
