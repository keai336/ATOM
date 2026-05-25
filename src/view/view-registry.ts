import type { App } from "obsidian";
import type { LifeOSConsumers } from "../consumer/consumers";
import type { IndexStore } from "../index/index-store";
import { LifeOSUICore, type ViewExtensionContext } from "./uicore";

export interface ViewContext {
  app: App;
  consumers: LifeOSConsumers;
  store?: IndexStore;
  refreshCurrentFile?: () => Promise<void>;
  focusAppId?: string;
  editPrism?: (params: Record<string, string>) => void;
}

export type ViewRenderer = (container: HTMLElement, context: ViewContext, params: Record<string, string>) => Promise<void> | void;
export type AtomViewExtension = (context: ViewExtensionContext) => Promise<void> | void;

export interface AtomViewExtensionRegistration {
  id: string;
  description?: string;
  source: "extension";
}

export interface AtomViewExtensionOptions {
  description?: string;
}

export class ViewRegistry {
  private readonly renderers = new Map<string, ViewRenderer>();

  register(name: string, renderer: ViewRenderer): void {
    this.renderers.set(name, renderer);
  }

  unregister(name: string): void {
    this.renderers.delete(name);
  }

  has(name: string): boolean {
    return this.renderers.has(name);
  }

  async render(name: string, container: HTMLElement, context: ViewContext, params: Record<string, string> = {}): Promise<void> {
    const renderer = this.renderers.get(name);
    container.empty();
    if (!renderer) {
      container.createDiv({ text: `Unknown atom view: ${name}` });
      return;
    }
    try {
      await context.refreshCurrentFile?.();
      await renderer(container, context, params);
    } catch (error) {
      console.error(`atom view render failed: ${name}`, error);
      container.createDiv({
        text: `atom view failed: ${error instanceof Error ? error.message : String(error)}`
      });
    }
  }
}

export class AtomViewExtensionRegistry {
  private readonly registrations = new Map<string, AtomViewExtensionRegistration>();

  constructor(private readonly registry: ViewRegistry) {}

  register(name: string, renderer: AtomViewExtension, options: AtomViewExtensionOptions = {}): () => void {
    const id = normalizeViewName(name);
    if (!id) throw new Error("atom view extension id is required.");
    registerAtomView(this.registry, id, renderer);
    this.registrations.set(id, {
      id,
      description: options.description,
      source: "extension"
    });
    return () => this.unregister(id);
  }

  unregister(name: string): void {
    const id = normalizeViewName(name);
    this.registrations.delete(id);
    this.registry.unregister(id);
  }

  list(): AtomViewExtensionRegistration[] {
    return [...this.registrations.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  has(name: string): boolean {
    return this.registrations.has(normalizeViewName(name));
  }
}

export function registerAtomView(registry: ViewRegistry, name: string, renderer: AtomViewExtension): void {
  registry.register(name, async (container, context, params) => {
    await renderer({
      app: context.app,
      consumers: context.consumers,
      refreshCurrentFile: context.refreshCurrentFile,
      ui: LifeOSUICore,
      container,
      params,
      openSource: (path, line) => openSource(context.app, path, line)
    });
  });
}

function normalizeViewName(name: string): string {
  return String(name || "").trim().toLowerCase();
}

async function openSource(app: App, path: string, line?: number): Promise<void> {
  await app.workspace.openLinkText(path, path, false, line === undefined ? undefined : { eState: { line } });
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
