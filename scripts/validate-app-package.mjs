import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const schema = JSON.parse(await readFile(path.join(pluginRoot, "schemas", "atom-app-package.schema.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));

if (args.help || !args.target) {
  printUsage();
  process.exitCode = args.help ? 0 : 2;
} else {
  const report = await validateTarget(args.target);
  if (args.json) {
    const out = path.resolve(args.json);
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }
  if (report.summary.failed > 0) {
    console.error(`Atom app package validation failed: ${report.summary.failed} error(s)`);
    for (const error of report.errors) console.error(`- ${error}`);
    process.exitCode = 1;
  } else {
    console.log(`Atom app package validation passed: ${report.manifestPath}`);
    if (report.warnings.length) {
      for (const warning of report.warnings) console.warn(`- ${warning}`);
    }
  }
}

async function validateTarget(target) {
  const resolvedTarget = path.resolve(target);
  const targetStat = await stat(resolvedTarget).catch((error) => {
    throw new Error(`target not found: ${resolvedTarget} (${messageOf(error)})`);
  });
  const manifestPath = targetStat.isDirectory()
    ? await resolveManifestInDirectory(resolvedTarget)
    : resolvedTarget;
  const packageRoot = path.dirname(manifestPath);
  const errors = [];
  const warnings = [];
  let manifest = {};

  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch (error) {
    errors.push(`manifest JSON parse failed: ${messageOf(error)}`);
  }
  if (!errors.length) {
    errors.push(...validateManifestShape(manifest));
    if (!errors.length) {
      errors.push(...await validateDeclaredFiles(packageRoot, manifest));
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    schema: schema.$id,
    manifestPath,
    summary: {
      failed: errors.length,
      warnings: warnings.length
    },
    errors,
    warnings
  };
}

async function resolveManifestInDirectory(directory) {
  for (const name of ["manifest.json", "atom-app.json"]) {
    const candidate = path.join(directory, name);
    try {
      const candidateStat = await stat(candidate);
      if (candidateStat.isFile()) return candidate;
    } catch {
      // Try the next conventional manifest filename.
    }
  }
  throw new Error(`no manifest.json or atom-app.json found in ${directory}`);
}

function validateManifestShape(value) {
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) return ["manifest must be an object"];
  const record = value;

  for (const key of schema.required) {
    if (record[key] === undefined) errors.push(`${key} is required`);
  }

  for (const key of ["id", "title", "version", "description", "relationGraph"]) {
    if (record[key] !== undefined && !isNonEmptyString(record[key])) errors.push(`${key} must be a non-empty string`);
  }
  if (typeof record.id === "string" && !new RegExp(schema.properties.id.pattern).test(record.id)) {
    errors.push("id must use lowercase kebab-case");
  }

  for (const key of ["atomRefs", "objectRefs", "contracts", "resources", "views", "templates", "docs"]) {
    if (record[key] !== undefined && !isStringArray(record[key])) errors.push(`${key} must be an array of strings`);
    else if (Array.isArray(record[key])) errors.push(...duplicateErrors(key, record[key]));
  }
  if (record.actions !== undefined) {
    if (!isStringArray(record.actions)) errors.push("actions must be an array of strings when present");
    else {
      errors.push(...duplicateErrors("actions", record.actions));
      const actionPattern = new RegExp(schema.properties.actions.items.pattern);
      record.actions.forEach((actionId, index) => {
        if (!actionPattern.test(actionId)) errors.push(`actions[${index}] must use lowercase dot notation`);
      });
    }
  }

  validateConsumes(errors, record.consumes);
  validateScripts(errors, record.scripts);
  validatePrismPresets(errors, record.prismPresets);
  validateSemanticDefinitions(errors, record.semanticDefinitions);
  validatePathArray(errors, "docs", record.docs);
  return errors;
}

function validateConsumes(errors, consumes) {
  if (!Array.isArray(consumes)) {
    if (consumes !== undefined) errors.push("consumes must be an array");
    return;
  }
  const relationEnum = schema.$defs.consumeBinding.properties.relation.enum;
  consumes.forEach((binding, index) => {
    if (!binding || typeof binding !== "object" || Array.isArray(binding)) {
      errors.push(`consumes[${index}] must be an object`);
      return;
    }
    const refs = ["atomRef", "objectRef", "extensionRef", "resourceRef"].filter((key) => isNonEmptyString(binding[key]));
    if (refs.length !== 1) errors.push(`consumes[${index}] must declare exactly one ref`);
    if (!relationEnum.includes(String(binding.relation ?? ""))) errors.push(`consumes[${index}].relation is invalid`);
    if (!isNonEmptyString(binding.description)) errors.push(`consumes[${index}].description is required`);
  });
}

function validateScripts(errors, scripts) {
  if (scripts === undefined) return;
  if (!Array.isArray(scripts)) {
    errors.push("scripts must be an array when present");
    return;
  }
  const kindEnum = schema.$defs.script.properties.kind.enum;
  scripts.forEach((script, index) => {
    if (!script || typeof script !== "object" || Array.isArray(script)) {
      errors.push(`scripts[${index}] must be an object`);
      return;
    }
    if (!isNonEmptyString(script.id)) errors.push(`scripts[${index}].id is required`);
    if (!isSafeRelativePath(script.path)) errors.push(`scripts[${index}].path must be a safe relative path`);
    if (!kindEnum.includes(String(script.kind ?? ""))) errors.push(`scripts[${index}].kind is invalid`);
    if (!isNonEmptyString(script.description)) errors.push(`scripts[${index}].description is required`);
  });
}

function validatePrismPresets(errors, presets) {
  if (presets === undefined) return;
  if (!Array.isArray(presets)) {
    errors.push("prismPresets must be an array when present");
    return;
  }
  const overrideEnum = schema.$defs.prismPresetV1.properties.allowedOverrides.items.enum;
  presets.forEach((preset, index) => {
    if (!preset || typeof preset !== "object" || Array.isArray(preset)) {
      errors.push(`prismPresets[${index}] must be an object`);
      return;
    }
    for (const key of ["schema", "id", "appId", "label", "description"]) {
      if (!isNonEmptyString(preset[key])) errors.push(`prismPresets[${index}].${key} is required`);
    }
    if (preset.schema !== "prism-preset@1") errors.push(`prismPresets[${index}].schema must be prism-preset@1`);
    if (!preset.spec || typeof preset.spec !== "object" || Array.isArray(preset.spec)) errors.push(`prismPresets[${index}].spec is required`);
    if (preset.allowedOverrides !== undefined) {
      if (!Array.isArray(preset.allowedOverrides)) errors.push(`prismPresets[${index}].allowedOverrides must be an array`);
      else {
        for (const override of preset.allowedOverrides) {
          if (!overrideEnum.includes(String(override))) errors.push(`prismPresets[${index}].allowedOverrides contains invalid value ${override}`);
        }
      }
    }
  });
}

function validateSemanticDefinitions(errors, semanticDefinitions) {
  if (semanticDefinitions === undefined) return;
  if (!semanticDefinitions || typeof semanticDefinitions !== "object" || Array.isArray(semanticDefinitions)) {
    errors.push("semanticDefinitions must be an object when present");
    return;
  }
  if (semanticDefinitions.objectDefinitions !== undefined) {
    if (!Array.isArray(semanticDefinitions.objectDefinitions)) errors.push("semanticDefinitions.objectDefinitions must be an array");
    else {
      semanticDefinitions.objectDefinitions.forEach((definition, index) => {
        if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
          errors.push(`semanticDefinitions.objectDefinitions[${index}] must be an object`);
          return;
        }
        if (!isNonEmptyString(definition.objectType)) errors.push(`semanticDefinitions.objectDefinitions[${index}].objectType is required`);
        if (!Array.isArray(definition.supertags) || !definition.supertags.length || definition.supertags.some((tag) => !isNonEmptyString(tag))) {
          errors.push(`semanticDefinitions.objectDefinitions[${index}].supertags must be a non-empty string array`);
        }
        if (!isNonEmptyString(definition.description)) errors.push(`semanticDefinitions.objectDefinitions[${index}].description is required`);
      });
    }
  }
  if (semanticDefinitions.protocolTokens !== undefined) {
    if (!Array.isArray(semanticDefinitions.protocolTokens)) errors.push("semanticDefinitions.protocolTokens must be an array");
    else {
      const tokenKinds = ["tag", "directive", "link-role", "protocol-line"];
      semanticDefinitions.protocolTokens.forEach((definition, index) => {
        if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
          errors.push(`semanticDefinitions.protocolTokens[${index}] must be an object`);
          return;
        }
        if (!isNonEmptyString(definition.token)) errors.push(`semanticDefinitions.protocolTokens[${index}].token is required`);
        if (!Array.isArray(definition.aliases) || !definition.aliases.length || definition.aliases.some((alias) => !isNonEmptyString(alias))) {
          errors.push(`semanticDefinitions.protocolTokens[${index}].aliases must be a non-empty string array`);
        }
        if (!tokenKinds.includes(String(definition.kind ?? ""))) errors.push(`semanticDefinitions.protocolTokens[${index}].kind is invalid`);
        if (!isNonEmptyString(definition.description)) errors.push(`semanticDefinitions.protocolTokens[${index}].description is required`);
      });
    }
  }
}

function validatePathArray(errors, key, values) {
  if (!Array.isArray(values)) return;
  values.forEach((value, index) => {
    if (!isSafeRelativePath(value)) errors.push(`${key}[${index}] must be a safe relative path`);
  });
}

async function validateDeclaredFiles(packageRoot, manifest) {
  const errors = [];
  for (const doc of manifest.docs ?? []) {
    if (!isSafeRelativePath(doc)) continue;
    await assertPackageFile(errors, packageRoot, doc, `docs entry ${doc}`);
  }
  for (const script of manifest.scripts ?? []) {
    if (!isSafeRelativePath(script?.path)) continue;
    await assertPackageFile(errors, packageRoot, script.path, `script ${script.path}`);
  }
  return errors;
}

async function assertPackageFile(errors, packageRoot, relativePath, label) {
  const resolved = path.resolve(packageRoot, relativePath);
  if (!resolved.startsWith(`${path.resolve(packageRoot)}${path.sep}`)) {
    errors.push(`${label} escapes package root`);
    return;
  }
  try {
    const fileStat = await stat(resolved);
    if (!fileStat.isFile()) errors.push(`${label} is not a file`);
  } catch (error) {
    errors.push(`${label} is missing (${messageOf(error)})`);
  }
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isSafeRelativePath(value) {
  if (!isNonEmptyString(value)) return false;
  const normalized = value.replace(/\\/g, "/");
  if (path.isAbsolute(normalized)) return false;
  return normalized.split("/").every((segment) => segment && segment !== "." && segment !== "..");
}

function duplicateErrors(field, values) {
  const errors = [];
  const seen = new Set();
  for (const value of values.map((item) => item.trim()).filter(Boolean)) {
    const normalized = value.toLowerCase();
    if (seen.has(normalized)) errors.push(`${field} contains duplicate value ${value}`);
    seen.add(normalized);
  }
  return errors;
}

function parseArgs(argv) {
  const result = { help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") result.help = true;
    else if (arg === "--json") result.json = argv[++index];
    else if (!result.target) result.target = arg;
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  return result;
}

function printUsage() {
  console.log("Usage: npm run validate:app-package -- <manifest-or-package-folder> [--json report.json]");
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}
