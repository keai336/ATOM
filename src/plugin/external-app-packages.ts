import { loadExternalAppPackages } from "../apps/external-loader";
import type AtomPlugin from "../main";
import { resolvePluginAssetPath } from "./plugin-paths";

export async function loadConfiguredExternalAppPackages(plugin: AtomPlugin): Promise<void> {
  if (!plugin.settings.enableExternalAppPackages) return;
  const result = await loadExternalAppPackages(
    plugin.app.vault.adapter,
    resolvePluginAssetPath(plugin.settings.externalAppPackagesPath, plugin.manifest)
  );
  for (const warning of result.warnings) {
    console.warn("atom external app package warning", warning);
  }
  for (const manifest of result.loaded) {
    plugin.runtime.appPackages.registerPackage(manifest);
  }
}
