import type { AppPackageManifest } from "./app-registry";
import {
  builtInApplicationContracts,
  preflightSemanticDefinitions,
  type ContractProtocolTokenKind,
  type ContractSemanticDefinitionsSpec
} from "../contracts/application-contracts";
import { validatePrismPreset } from "../prism/prism-presets";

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
      const schema = validateAppPackageManifest(parsed);
      if (!schema.ok) {
        warnings.push(`${manifestPath}: invalid atom app package manifest: ${schema.warnings.join("; ")}`);
        continue;
      }
      warnings.push(...schema.warnings.map((warning) => `${manifestPath}: ${warning}`));
      warnings.push(...await validatePackageFiles(adapter, manifestPath, schema.manifest));
      const preflight = preflightExternalPackageSemantics(schema.manifest);
      if (!preflight.accepted) {
        warnings.push(`${manifestPath}: semantic preflight failed: ${preflight.issues.map((issue) => issue.message).join("; ")}`);
        continue;
      }
      warnings.push(...preflight.issues.map((issue) => `${manifestPath}: semantic preflight ${issue.severity}: ${issue.conflict.message}`));
      loaded.push(schema.manifest);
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

type AppPackageManifestSchemaResult =
  | { ok: true; manifest: AppPackageManifest; warnings: string[] }
  | { ok: false; warnings: string[] };

function validateAppPackageManifest(value: unknown): AppPackageManifestSchemaResult {
  if (!value || typeof value !== "object") {
    return { ok: false, warnings: ["manifest must be an object"] };
  }
  const record = value as Record<string, unknown>;
  const warnings: string[] = [];
  const requiredStrings = ["id", "title", "version", "description", "relationGraph"] as const;
  for (const key of requiredStrings) {
    if (!isNonEmptyString(record[key])) warnings.push(`${key} must be a non-empty string`);
  }
  if (typeof record.id === "string" && !/^[a-z0-9][a-z0-9-]*$/.test(record.id)) {
    warnings.push("id must use lowercase kebab-case");
  }
  const requiredStringArrays = ["atomRefs", "objectRefs", "contracts", "resources", "views", "templates", "docs"] as const;
  for (const key of requiredStringArrays) {
    if (!isStringArray(record[key])) warnings.push(`${key} must be an array of strings`);
  }
  if (record.actions !== undefined && !isStringArray(record.actions)) warnings.push("actions must be an array of strings when present");
  if (record.prismPresets !== undefined && !Array.isArray(record.prismPresets)) warnings.push("prismPresets must be an array when present");
  if (!Array.isArray(record.consumes)) warnings.push("consumes must be an array");
  if (record.scripts !== undefined && !Array.isArray(record.scripts)) warnings.push("scripts must be an array when present");
  if (warnings.length) return { ok: false, warnings };

  const manifest = {
    ...record,
    scripts: record.scripts ?? []
  } as unknown as AppPackageManifest;
  warnings.push(...duplicateWarnings("atomRefs", manifest.atomRefs));
  warnings.push(...duplicateWarnings("objectRefs", manifest.objectRefs));
  warnings.push(...duplicateWarnings("contracts", manifest.contracts));
  warnings.push(...duplicateWarnings("resources", manifest.resources));
  warnings.push(...duplicateWarnings("views", manifest.views));
  warnings.push(...duplicateWarnings("templates", manifest.templates));
  warnings.push(...duplicateWarnings("actions", manifest.actions ?? []));
  warnings.push(...duplicateWarnings("docs", manifest.docs));
  for (const actionId of manifest.actions ?? []) {
    if (!isStableActionId(actionId)) warnings.push(`actions contains invalid action id ${actionId}`);
  }

  for (const [index, binding] of manifest.consumes.entries()) {
    warnings.push(...validateConsumeBinding(binding, index));
  }
  for (const [index, script] of (manifest.scripts ?? []).entries()) {
    warnings.push(...validateScript(script, index));
  }
  for (const preset of manifest.prismPresets ?? []) {
    warnings.push(...validatePrismPreset(preset, manifest.id));
  }
  warnings.push(...validateSemanticDefinitions(manifest.semanticDefinitions));
  return { ok: true, manifest, warnings };
}

function preflightExternalPackageSemantics(manifest: AppPackageManifest) {
  return preflightSemanticDefinitions(builtInApplicationContracts(), {
    id: manifest.id,
    label: manifest.title,
    namespace: manifest.id,
    semanticDefinitions: manifest.semanticDefinitions
  });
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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function duplicateWarnings(field: string, values: string[]): string[] {
  const seen = new Set<string>();
  const warnings: string[] = [];
  for (const value of values.map((item) => item.trim()).filter(Boolean)) {
    const normalized = value.toLowerCase();
    if (seen.has(normalized)) warnings.push(`${field} contains duplicate value ${value}`);
    seen.add(normalized);
  }
  return warnings;
}

function validateConsumeBinding(value: unknown, index: number): string[] {
  const warnings: string[] = [];
  if (!value || typeof value !== "object") return [`consumes[${index}] must be an object`];
  const record = value as Record<string, unknown>;
  const refs = ["atomRef", "objectRef", "extensionRef", "resourceRef"].filter((key) => isNonEmptyString(record[key]));
  if (refs.length !== 1) warnings.push(`consumes[${index}] must declare exactly one ref`);
  if (!["any", "linkedToSelf", "resourceOfObject", "extensionOfAtom"].includes(String(record.relation ?? ""))) {
    warnings.push(`consumes[${index}].relation is invalid`);
  }
  if (!isNonEmptyString(record.description)) warnings.push(`consumes[${index}].description is required`);
  return warnings;
}

function validateScript(value: unknown, index: number): string[] {
  const warnings: string[] = [];
  if (!value || typeof value !== "object") return [`scripts[${index}] must be an object`];
  const record = value as Record<string, unknown>;
  if (!isNonEmptyString(record.id)) warnings.push(`scripts[${index}].id is required`);
  if (!isNonEmptyString(record.path)) warnings.push(`scripts[${index}].path is required`);
  if (!["register", "runtime-contract", "application-contract", "view", "projection", "template", "utility"].includes(String(record.kind ?? ""))) {
    warnings.push(`scripts[${index}].kind is invalid`);
  }
  if (!isNonEmptyString(record.description)) warnings.push(`scripts[${index}].description is required`);
  return warnings;
}

function validateSemanticDefinitions(value: unknown): string[] {
  const warnings: string[] = [];
  if (value === undefined) return warnings;
  if (!value || typeof value !== "object" || Array.isArray(value)) return ["semanticDefinitions must be an object when present"];
  const record = value as ContractSemanticDefinitionsSpec;
  if (record.objectDefinitions !== undefined) {
    if (!Array.isArray(record.objectDefinitions)) warnings.push("semanticDefinitions.objectDefinitions must be an array");
    else {
      record.objectDefinitions.forEach((definition, index) => {
        if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
          warnings.push(`semanticDefinitions.objectDefinitions[${index}] must be an object`);
          return;
        }
        if (!isNonEmptyString(definition.objectType)) warnings.push(`semanticDefinitions.objectDefinitions[${index}].objectType is required`);
        if (!isStringArray(definition.supertags) || definition.supertags.length === 0) warnings.push(`semanticDefinitions.objectDefinitions[${index}].supertags must be a non-empty string array`);
        if (!isNonEmptyString(definition.description)) warnings.push(`semanticDefinitions.objectDefinitions[${index}].description is required`);
      });
    }
  }
  if (record.protocolTokens !== undefined) {
    if (!Array.isArray(record.protocolTokens)) warnings.push("semanticDefinitions.protocolTokens must be an array");
    else {
      record.protocolTokens.forEach((definition, index) => {
        if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
          warnings.push(`semanticDefinitions.protocolTokens[${index}] must be an object`);
          return;
        }
        if (!isNonEmptyString(definition.token)) warnings.push(`semanticDefinitions.protocolTokens[${index}].token is required`);
        if (!isStringArray(definition.aliases) || definition.aliases.length === 0) warnings.push(`semanticDefinitions.protocolTokens[${index}].aliases must be a non-empty string array`);
        if (!isProtocolTokenKind(definition.kind)) warnings.push(`semanticDefinitions.protocolTokens[${index}].kind is invalid`);
        if (!isNonEmptyString(definition.description)) warnings.push(`semanticDefinitions.protocolTokens[${index}].description is required`);
      });
    }
  }
  return warnings;
}

function isProtocolTokenKind(value: unknown): value is ContractProtocolTokenKind {
  return ["tag", "directive", "link-role", "protocol-line"].includes(String(value ?? ""));
}

function isStableActionId(id: string): boolean {
  const value = String(id ?? "").trim();
  return value === value.toLowerCase() && /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/.test(value);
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
