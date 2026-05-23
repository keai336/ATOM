import { PLUGIN_DIR_TOKEN } from "../settings/defaults";

export function pluginRootPath(manifest: { dir?: string; id: string }): string {
  return String(manifest.dir ?? `.obsidian/plugins/${manifest.id}`).replace(/\\/g, "/").replace(/\/+$/g, "");
}

export function resolvePluginAssetPath(path: string, manifest: { dir?: string; id: string }): string {
  return path.replace(PLUGIN_DIR_TOKEN, pluginRootPath(manifest)).replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
}
