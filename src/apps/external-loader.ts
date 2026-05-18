import type { AppPackageManifest } from "./app-registry";

export interface ExternalAppAdapter {
  list(path: string): Promise<{ files: string[]; folders: string[] }>;
  read(path: string): Promise<string>;
}

export interface ExternalAppLoadResult {
  loaded: AppPackageManifest[];
  warnings: string[];
}

export async function loadExternalAppPackages(adapter: ExternalAppAdapter, rootPath: string): Promise<ExternalAppLoadResult> {
  const normalizedRoot = normalizePath(rootPath);
  if (!normalizedRoot) return { loaded: [], warnings: ["External app package path is empty."] };
  let manifestPaths: string[];
  try {
    manifestPaths = await collectManifestPaths(adapter, normalizedRoot);
  } catch (error) {
    return { loaded: [], warnings: [`External app package folder not found: ${normalizedRoot} (${messageOf(error)})`] };
  }

  const loaded: AppPackageManifest[] = [];
  const warnings: string[] = [];
  for (const manifestPath of unique(manifestPaths)) {
    try {
      const parsed = JSON.parse(await adapter.read(manifestPath)) as unknown;
      if (!isAppPackageManifest(parsed)) {
        warnings.push(`${manifestPath}: invalid LifeOS app package manifest.`);
        continue;
      }
      warnings.push(...await validatePackageFiles(adapter, manifestPath, parsed));
      loaded.push(parsed);
    } catch (error) {
      warnings.push(`${manifestPath}: ${messageOf(error)}`);
    }
  }
  return { loaded, warnings };
}

async function collectManifestPaths(adapter: ExternalAppAdapter, rootPath: string): Promise<string[]> {
  const queue = [normalizePath(rootPath)];
  const visited = new Set<string>();
  const manifestPaths: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const listing = await adapter.list(current);
    const directManifest = listing.files.find((file) => normalizePath(file).endsWith("/manifest.json"));
    if (directManifest) {
      manifestPaths.push(normalizePath(directManifest));
      continue;
    }
    for (const folder of listing.folders) {
      const normalizedFolder = normalizePath(folder);
      queue.push(normalizedFolder);
    }
  }
  return manifestPaths;
}

function isAppPackageManifest(value: unknown): value is AppPackageManifest {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string"
    && typeof record.title === "string"
    && typeof record.version === "string"
    && typeof record.description === "string"
    && Array.isArray(record.atomRefs)
    && Array.isArray(record.objectRefs)
    && Array.isArray(record.contracts)
    && Array.isArray(record.consumes)
    && Array.isArray(record.resources)
    && Array.isArray(record.views)
    && Array.isArray(record.templates)
    && (record.scripts === undefined || Array.isArray(record.scripts))
    && Array.isArray(record.docs)
    && typeof record.relationGraph === "string";
}

async function validatePackageFiles(adapter: ExternalAppAdapter, manifestPath: string, manifest: AppPackageManifest): Promise<string[]> {
  const warnings: string[] = [];
  const packageRoot = manifestPath.replace(/\/manifest\.json$/, "");
  for (const script of manifest.scripts ?? []) {
    if (!script?.path) continue;
    const scriptPath = resolvePackagePath(packageRoot, script.path);
    if (!scriptPath) {
      warnings.push(`${manifestPath}: invalid script path ${script.path}.`);
      continue;
    }
    try {
      await adapter.read(scriptPath);
    } catch (error) {
      warnings.push(`${manifestPath}: missing script ${script.path} (${messageOf(error)})`);
    }
  }
  for (const doc of manifest.docs ?? []) {
    const docPath = resolvePackagePath(packageRoot, doc);
    if (!docPath) {
      warnings.push(`${manifestPath}: invalid doc path ${doc}.`);
      continue;
    }
    try {
      await adapter.read(docPath);
    } catch (error) {
      warnings.push(`${manifestPath}: missing doc ${doc} (${messageOf(error)})`);
    }
  }
  return warnings;
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").trim();
}

function resolvePackagePath(packageRoot: string, relativePath: string): string | null {
  const normalizedRelative = normalizePath(relativePath);
  if (!normalizedRelative) return null;
  const segments = normalizedRelative.split("/");
  if (segments.some((segment) => segment === "." || segment === ".." || !segment)) return null;
  return `${normalizePath(packageRoot)}/${normalizedRelative}`;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
