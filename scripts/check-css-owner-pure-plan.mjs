import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  extractClassSelectors,
  ownershipRuleForSelector
} from "./css-ownership-rules.mjs";
import { sortedSourceModules } from "./css-source-modules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const args = parseArgs(process.argv.slice(2));
const docsPath = path.join(pluginRoot, "docs", "ui-css-owner-pure-plan.md");
const docs = existsSync(docsPath) ? readFileSync(docsPath, "utf8") : "";
const failures = [];
const selectorLocations = new Map();

const modules = sortedSourceModules().map((module) => inspectModule(module));
const sourceAtomSelectors = [...selectorLocations.keys()].sort();
const rootAtomSelectors = extractAtomSelectors(readFileSync(path.join(pluginRoot, "styles.css"), "utf8"));
const sourceOnlySelectors = sourceAtomSelectors.filter((selector) => !rootAtomSelectors.includes(selector));
const rootOnlySelectors = rootAtomSelectors.filter((selector) => !sourceAtomSelectors.includes(selector));
const repeatedSelectors = sourceAtomSelectors.filter((selector) => (selectorLocations.get(selector)?.length ?? 0) > 1);

if (!docs) failures.push("docs/ui-css-owner-pure-plan.md is missing");
requireText(docs, "npm run check:css-owner-pure-plan", "document check command");
requireText(docs, "evidence-first", "document evidence-first boundary");
requireText(docs, "selector order", "document selector-order boundary");
for (const module of modules) requireText(docs, renderModuleRow(module), `document module row ${module.id}`);
for (const selector of sourceOnlySelectors) failures.push(`source-only selector ${selector}`);
for (const selector of rootOnlySelectors) failures.push(`root-only selector ${selector}`);

const result = {
  status: failures.length === 0 ? "pass" : "fail",
  selectors: {
    rootAtom: rootAtomSelectors.length,
    sourceAtom: sourceAtomSelectors.length,
    repeatedAcrossModules: repeatedSelectors.length,
    uncovered: modules.flatMap((module) => module.uncovered),
    sourceOnly: sourceOnlySelectors,
    rootOnly: rootOnlySelectors
  },
  modules,
  failures
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

for (const module of modules) {
  console.log(`pass module:${module.id}: ${module.classification}, ${module.atomSelectorCount} atom selectors, owners ${module.ownerIds.join(",") || "none"}`);
}
for (const failure of failures) console.log(`fail ${failure}`);

if (result.status === "fail") {
  console.error(`CSS owner-pure planning check failed: ${failures.length} failures`);
  process.exitCode = 1;
} else {
  const mixed = modules.filter((module) => module.classification === "mixed").length;
  const pure = modules.filter((module) => module.classification === "owner-pure").length;
  console.log(`CSS owner-pure planning check passed: ${modules.length} modules, ${mixed} mixed, ${pure} owner-pure, ${rootAtomSelectors.length}/${rootAtomSelectors.length} atom selectors classified`);
}

function inspectModule(module) {
  const sourcePath = path.join(pluginRoot, module.source);
  if (!existsSync(sourcePath)) {
    failures.push(`missing source module ${module.source}`);
    return {
      ...module,
      classification: "missing",
      atomSelectorCount: 0,
      ownerIds: [],
      uncovered: []
    };
  }
  const selectors = extractAtomSelectors(readFileSync(sourcePath, "utf8"));
  const ownerIds = new Set();
  const uncovered = [];
  for (const selector of selectors) {
    const locations = selectorLocations.get(selector) ?? [];
    locations.push(module.id);
    selectorLocations.set(selector, locations);
    const rule = ownershipRuleForSelector(selector);
    if (rule) ownerIds.add(rule.id);
    else uncovered.push(selector);
  }
  for (const selector of uncovered) failures.push(`uncovered selector ${selector} in ${module.source}`);
  const sortedOwnerIds = [...ownerIds].sort();
  return {
    ...module,
    classification: selectors.length === 0 ? "token-only" : sortedOwnerIds.length === 1 ? "owner-pure" : "mixed",
    atomSelectorCount: selectors.length,
    ownerIds: sortedOwnerIds,
    uncovered
  };
}

function extractAtomSelectors(cssText) {
  return extractClassSelectors(cssText).filter((selector) => selector.startsWith(".atom-"));
}

function renderModuleRow(module) {
  return `| \`${module.id}\` | \`${module.classification}\` | ${module.atomSelectorCount} | ${module.ownerIds.map((owner) => `\`${owner}\``).join(", ") || "-"} |`;
}

function requireText(source, token, label) {
  if (!source.includes(token)) failures.push(`${label} is missing ${token}`);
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
