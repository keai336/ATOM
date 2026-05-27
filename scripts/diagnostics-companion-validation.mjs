import { readFile } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

export async function validateDiagnosticsCompanion({
  filePath,
  pluginVersion,
  repoRoot,
  pluginRoot,
  appOutputPath
}) {
  const checks = [];
  let companion;
  try {
    companion = JSON.parse(await readFile(filePath, "utf8"));
    record(checks, "json-readable", true, "Diagnostics companion is valid JSON.");
  } catch (error) {
    record(checks, "json-readable", false, `Diagnostics companion JSON cannot be read: ${message(error)}.`);
    return result(checks);
  }

  record(
    checks,
    "plugin-version",
    companion.pluginVersion === pluginVersion,
    `companion=${stringValue(companion.pluginVersion)}, expected=${pluginVersion}.`
  );
  record(
    checks,
    "source-declaration",
    typeof companion.source === "string" && companion.source.includes("export-app-output"),
    "Companion source must identify export-app-output evidence."
  );

  const referencedOutputPath = resolveAppOutputPath(companion.appOutput, repoRoot, appOutputPath);
  record(
    checks,
    "app-output-reference",
    referencedOutputPath !== null && (!appOutputPath || companion.appOutput === toRepoPath(repoRoot, path.resolve(appOutputPath))),
    referencedOutputPath
      ? `Companion references ${toRepoPath(repoRoot, referencedOutputPath)}.`
      : `Invalid appOutput reference: ${stringValue(companion.appOutput)}.`
  );

  let appOutput = null;
  if (referencedOutputPath) {
    try {
      appOutput = JSON.parse(await readFile(referencedOutputPath, "utf8"));
      record(checks, "app-output-readable", true, `Found ${toRepoPath(repoRoot, referencedOutputPath)}.`);
    } catch (error) {
      record(checks, "app-output-readable", false, `Referenced app output cannot be read: ${message(error)}.`);
    }
  } else {
    record(checks, "app-output-readable", false, "No safe referenced app output path is available.");
  }

  if (appOutput) {
    record(
      checks,
      "capture-source-time",
      companion.capturedAt === appOutput.generatedAt && companion.diagnostics?.generatedAt === appOutput.generatedAt,
      `capturedAt=${stringValue(companion.capturedAt)}, diagnostics.generatedAt=${stringValue(companion.diagnostics?.generatedAt)}, appOutput.generatedAt=${stringValue(appOutput.generatedAt)}.`
    );
    record(
      checks,
      "capture-vault",
      companion.diagnostics?.vaultPath === appOutput.vaultPath,
      `diagnostics.vaultPath=${stringValue(companion.diagnostics?.vaultPath)}, appOutput.vaultPath=${stringValue(appOutput.vaultPath)}.`
    );
    record(
      checks,
      "capture-index",
      isDeepStrictEqual(companion.diagnostics?.index, appOutput.index),
      "Diagnostics index must exactly match the referenced app output index."
    );
  }

  const release = companion.diagnostics?.releasePackaging;
  record(
    checks,
    "release-runtime-version",
    release?.runtimeVersion === pluginVersion,
    `releasePackaging.runtimeVersion=${stringValue(release?.runtimeVersion)}, expected=${pluginVersion}.`
  );

  const builtins = await readText(path.join(pluginRoot, "src", "projection", "builtin-projections.ts"));
  const writesV2 = builtins.includes("createProjectionPayloadV2");
  if (writesV2) {
    const payload = companion.diagnostics?.projectionPayloadCompatibility;
    const expectedVersions = parseProjectionVersions(
      await readText(path.join(pluginRoot, "src", "constants.ts"))
    );
    record(checks, "projection-payload-schema", payload?.schema === "projection-payload@2", `schema=${stringValue(payload?.schema)}, expected=projection-payload@2.`);
    record(checks, "projection-payload-persisted-change", payload?.persistedPayloadChanged === true && release?.persistedProjectionPayloadChanged === true, "V2 writers require persisted payload change flags in payload and release evidence.");
    record(
      checks,
      "projection-payload-versions",
      Object.keys(expectedVersions).length > 0 && isDeepStrictEqual(payload?.projectionVersions, expectedVersions),
      `companion=${JSON.stringify(payload?.projectionVersions ?? null)}, expected=${JSON.stringify(expectedVersions)}.`
    );
  }

  return result(checks);
}

function resolveAppOutputPath(reference, repoRoot, overridePath) {
  if (overridePath) return path.resolve(overridePath);
  if (typeof reference !== "string" || !reference.trim()) return null;
  const resolved = path.resolve(repoRoot, reference);
  const reportsDir = path.resolve(repoRoot, "reports");
  const relative = path.relative(reportsDir, resolved);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? resolved : null;
}

function parseProjectionVersions(source) {
  const body = source.match(/export const PROJECTION_VERSIONS\s*=\s*\{([\s\S]*?)\}\s*as const/)?.[1] ?? "";
  return Object.fromEntries(
    Array.from(body.matchAll(/([A-Za-z0-9_]+)\s*:\s*"([^"]+)"/g), (match) => [match[1], match[2]])
  );
}

async function readText(filePath) {
  return readFile(filePath, "utf8");
}

function record(checks, id, passed, detail) {
  checks.push({ id, status: passed ? "pass" : "fail", detail });
}

function result(checks) {
  return {
    status: checks.every((check) => check.status === "pass") ? "pass" : "fail",
    checks
  };
}

function toRepoPath(repoRoot, value) {
  return path.relative(repoRoot, value).replace(/\\/g, "/");
}

function stringValue(value) {
  return value === undefined ? "missing" : String(value);
}

function message(error) {
  return error instanceof Error ? error.message : String(error);
}
