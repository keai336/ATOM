import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { outputStylesheet, sortedSourceModules } from "./css-source-modules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const sourceModules = sortedSourceModules();

const args = parseArgs(process.argv.slice(2));
const packageJson = JSON.parse(readFileSync(path.join(pluginRoot, "package.json"), "utf8"));
const docs = readFileSync(path.join(pluginRoot, "docs", "ui-css-source-modules.md"), "utf8");
const failures = [];
const sourceDir = path.join(pluginRoot, "styles-src");
const hasSourceDir = existsSync(sourceDir);

requireText(packageJson.scripts?.["check:css-source-modules"], "node scripts/check-css-source-modules.mjs", "package script check:css-source-modules");
requireText(packageJson.scripts?.["build:css-modules"], "node scripts/build-css-modules.mjs", "package script build:css-modules");
requireText(docs, outputStylesheet, "document output rule");
requireText(docs, "styles-src/", "document source directory");
requireText(docs, "npm run check:css-source-modules", "document check command");
requireText(docs, "npm run build:css-modules", "document build command");

if (!existsSync(path.join(pluginRoot, outputStylesheet))) {
  failures.push(`root ${outputStylesheet} is missing`);
}

const orders = new Set();
for (const module of sourceModules) {
  if (orders.has(module.order)) failures.push(`duplicate module order ${module.order}`);
  orders.add(module.order);
  requireText(docs, module.id, `document module id ${module.id}`);
  requireText(docs, module.source, `document module source ${module.source}`);
  requireText(docs, module.owner, `document module owner ${module.owner}`);
  for (const prefix of module.prefixes) {
    requireText(docs, prefix, `document module prefix ${prefix}`);
  }
  if (hasSourceDir && !existsSync(path.join(pluginRoot, module.source))) {
    failures.push(`missing source module ${module.source}`);
  }
}

requireText(packageJson.scripts?.["build:css-modules"], "node scripts/build-css-modules.mjs", "package script build:css-modules");
if (!existsSync(path.join(pluginRoot, "scripts", "build-css-modules.mjs"))) {
  failures.push("scripts/build-css-modules.mjs is missing");
}

if (!hasSourceDir) {
  failures.push("styles-src/ is missing");
} else {
  const builtCss = sourceModules.map((module) => readFileSync(path.join(pluginRoot, module.source), "utf8")).join("\n");
  const rootCss = readFileSync(path.join(pluginRoot, outputStylesheet), "utf8");
  if (builtCss !== rootCss) failures.push(`${outputStylesheet} is out of sync with styles-src modules`);
}

const result = {
  status: failures.length === 0 ? "pass" : "fail",
  mode: "source-modules",
  output: outputStylesheet,
  modules: sourceModules,
  failures
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

for (const module of sourceModules) console.log(`pass module:${module.id}: ${module.source} builds ${module.owner}`);
for (const failure of failures) {
  console.log(`fail ${failure}`);
}

if (result.status === "fail") {
  console.error(`CSS source modules check failed: ${failures.length} failures`);
  process.exitCode = 1;
} else {
  console.log(`CSS source modules check passed: ${sourceModules.length} modules in ${result.mode} mode -> ${result.output}`);
}

function requireText(source, token, label) {
  if (typeof source !== "string" || !source.includes(token)) {
    failures.push(`${label} is missing ${token}`);
  }
}

function parseArgs(values) {
  const parsed = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--json") {
      parsed.json = values[index + 1];
      index += 1;
    }
  }
  return parsed;
}
