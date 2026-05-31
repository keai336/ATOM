import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  extractClassSelectors,
  ownershipRuleForSelector
} from "./css-ownership-rules.mjs";
import { outputStylesheet, sortedSourceModules } from "./css-source-modules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const args = parseArgs(process.argv.slice(2));
const failures = [];
const sourceSelectors = new Set();

const modules = sortedSourceModules().map((module) => inspectModule(module));
const rootSelectors = extractAtomSelectors(readFileSync(path.join(pluginRoot, outputStylesheet), "utf8"));
const sourceOnly = [...sourceSelectors].filter((selector) => !rootSelectors.includes(selector)).sort();
const rootOnly = rootSelectors.filter((selector) => !sourceSelectors.has(selector)).sort();
for (const selector of sourceOnly) failures.push(`source-only selector ${selector}`);
for (const selector of rootOnly) failures.push(`root-only selector ${selector}`);

const result = {
  status: failures.length === 0 ? "pass" : "fail",
  summary: {
    modules: modules.length,
    mixed: modules.filter((module) => module.classification === "mixed").length,
    ownerPure: modules.filter((module) => module.classification === "owner-pure").length,
    tokenOnly: modules.filter((module) => module.classification === "token-only").length,
    sourceSelectors: sourceSelectors.size,
    rootSelectors: rootSelectors.length
  },
  modules,
  mixedModules: modules.filter((module) => module.classification === "mixed"),
  failures
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

for (const module of modules) {
  const groups = module.ownerGroups.map((group) => `${group.id}=${group.selectors.length}`).join(",");
  console.log(`pass module:${module.id}: ${module.classification}, ${module.atomSelectorCount} atom selectors, owner groups ${groups || "none"}`);
}
for (const failure of failures) console.log(`fail ${failure}`);

if (result.status === "fail") {
  console.error(`CSS mixed-module bridge audit failed: ${failures.length} failures`);
  process.exitCode = 1;
} else {
  console.log(`CSS mixed-module bridge audit passed: ${result.summary.modules} modules, ${result.summary.mixed} mixed, ${result.summary.ownerPure} owner-pure, ${result.summary.rootSelectors}/${result.summary.rootSelectors} atom selectors classified`);
}

function inspectModule(module) {
  const sourcePath = path.join(pluginRoot, module.source);
  if (!existsSync(sourcePath)) {
    failures.push(`missing source module ${module.source}`);
    return {
      ...module,
      classification: "missing",
      atomSelectorCount: 0,
      ownerGroups: []
    };
  }
  const selectors = extractAtomSelectors(readFileSync(sourcePath, "utf8"));
  const groups = new Map();
  for (const selector of selectors) {
    sourceSelectors.add(selector);
    const rule = ownershipRuleForSelector(selector);
    if (!rule) {
      failures.push(`uncovered selector ${selector} in ${module.source}`);
      continue;
    }
    const owned = groups.get(rule.id) ?? [];
    owned.push(selector);
    groups.set(rule.id, owned);
  }
  const ownerGroups = [...groups.entries()]
    .map(([id, ownedSelectors]) => ({ id, selectors: ownedSelectors.sort() }))
    .sort((left, right) => left.selectors.length - right.selectors.length || left.id.localeCompare(right.id));
  return {
    ...module,
    classification: selectors.length === 0 ? "token-only" : ownerGroups.length === 1 ? "owner-pure" : "mixed",
    atomSelectorCount: selectors.length,
    ownerGroups
  };
}

function extractAtomSelectors(cssText) {
  return extractClassSelectors(cssText).filter((selector) => selector.startsWith(".atom-"));
}

function parseArgs(values) {
  const parsed = {};
  for (let index = 0; index < values.length; index += 1) {
    if (values[index] === "--json") {
      parsed.json = values[index + 1];
      index += 1;
    }
  }
  return parsed;
}
