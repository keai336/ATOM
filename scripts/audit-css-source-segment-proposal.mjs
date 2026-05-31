import { readFileSync, writeFileSync } from "node:fs";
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
const target = "styles-src/40-47 app profile finance source segments";
const args = parseArgs(process.argv.slice(2));
const failures = [];
const modules = sortedSourceModules();

const plannedSegments = [
  segment("app-diary-surfaces", 40, "styles-src/40-app-diary-surfaces.css", ["app-surfaces"], "source-segment"),
  segment("uicore-segmented-primitives", 41, "styles-src/41-uicore-segmented-primitives.css", ["uicore-primitives"], "adjacent-primitive"),
  segment("living-status-segmented-override", 42, "styles-src/42-living-status-segmented-override.css", ["app-surfaces", "uicore-primitives"], "retain-scoped-override"),
  segment("app-profile-surfaces", 43, "styles-src/43-app-profile-surfaces.css", ["app-surfaces"], "source-segment"),
  segment("shared-module-shell", 44, "styles-src/44-shared-module-shell.css", ["shared-view-shell"], "adjacent-shared-shell"),
  segment("app-bill-birthday-surfaces", 45, "styles-src/45-app-bill-birthday-surfaces.css", ["app-surfaces"], "source-segment"),
  segment("uicore-distribution-primitives", 46, "styles-src/46-uicore-distribution-primitives.css", ["uicore-primitives"], "adjacent-primitive"),
  segment("app-cost-finance-surfaces", 47, "styles-src/47-app-cost-finance-surfaces.css", ["app-surfaces"], "source-segment")
];

const firstModuleIndex = modules.findIndex((module) => module.id === plannedSegments[0].id);
if (firstModuleIndex < 0) failures.push(`missing first segment module ${plannedSegments[0].id}`);

for (const [index, planned] of plannedSegments.entries()) {
  const module = modules.find((candidate) => candidate.id === planned.id);
  if (!module) {
    failures.push(`missing source module ${planned.id}`);
    continue;
  }
  if (module.order !== planned.order) failures.push(`module ${planned.id} order ${module.order} differs from expected ${planned.order}`);
  if (module.source !== planned.source) failures.push(`module ${planned.id} source ${module.source} differs from expected ${planned.source}`);
  if (firstModuleIndex >= 0 && modules[firstModuleIndex + index]?.id !== planned.id) {
    failures.push(`module ${planned.id} is not adjacent at source-order offset ${index}`);
  }
}

const cssTexts = plannedSegments.map((planned) => readFileSync(path.join(pluginRoot, planned.source), "utf8"));
const cssText = cssTexts.join("\n");
const rules = parseRules(cssText, target);

for (const [index, planned] of plannedSegments.entries()) {
  const segmentText = cssTexts[index];
  const segmentRules = parseRules(segmentText, planned.source);
  const selectors = unique(segmentRules.flatMap((rule) => rule.selectors));
  const owners = ownerGroups(selectors);
  planned.lines = segmentText.trimEnd().split(/\r?\n/).length;
  planned.ruleCount = segmentRules.length;
  planned.atomSelectors = selectors;
  planned.ownerGroups = owners;
  planned.classification = owners.length === 1 ? "owner-pure" : "scoped-cross-owner";

  if (owners.some((owner) => !planned.expectedOwners.includes(owner.id))
    || planned.expectedOwners.some((id) => !owners.some((owner) => owner.id === id))) {
    failures.push(`segment ${planned.id} owner groups ${owners.map((owner) => owner.id).join(",")} differ from expected ${planned.expectedOwners.join(",")}`);
  }
}

const selectors = unique(rules.flatMap((rule) => rule.selectors));
const groups = ownerGroups(selectors);
const result = {
  status: failures.length === 0 ? "pass" : "fail",
  target,
  summary: {
    lines: cssText.trimEnd().split(/\r?\n/).length,
    rules: rules.length,
    atomSelectors: selectors.length,
    segments: plannedSegments.length,
    ownerGroups: groups
  },
  segments: plannedSegments,
  stopRule: "implementation-live: preserve segment adjacency and source order, retain the scoped cross-owner override, and rerun wider affected-surface screenshots before and after any CSS source change",
  failures
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

for (const planned of plannedSegments) {
  const groupsText = planned.ownerGroups.map((owner) => `${owner.id}=${owner.selectors.length}`).join(",");
  console.log(`pass segment:${planned.id}: ${planned.source}, ${planned.lines} lines, ${planned.classification}, ${planned.atomSelectors.length} atom selectors, owner groups ${groupsText}`);
}
for (const failure of failures) console.log(`fail ${failure}`);

if (result.status === "fail") {
  console.error(`CSS source-segment audit failed: ${failures.length} failures`);
  process.exitCode = 1;
} else {
  console.log(`CSS source-segment audit passed: ${result.summary.segments} segments, ${result.summary.rules} rules, ${result.summary.atomSelectors} atom selectors`);
}

function parseRules(text, label) {
  const rules = [];
  const blockPattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of text.matchAll(blockPattern)) {
    const selectorText = match[1].trim();
    const startOffset = match.index + match[1].indexOf(selectorText);
    const startLine = lineNumberAt(text, startOffset);
    const endLine = lineNumberAt(text, match.index + match[0].length - 1);
    const selectors = unique(extractClassSelectors(selectorText).filter((selector) => selector.startsWith(".atom-")));
    if (!selectors.length) failures.push(`${label} rule ${startLine}-${endLine} has no atom selector`);
    for (const selector of selectors) {
      if (!ownershipRuleForSelector(selector)) failures.push(`${label} uncovered selector ${selector} at ${startLine}-${endLine}`);
    }
    rules.push({ startLine, endLine, selectors });
  }
  return rules;
}

function ownerGroups(selectors) {
  const groups = new Map();
  for (const selector of selectors) {
    const owner = ownershipRuleForSelector(selector);
    if (!owner) continue;
    const owned = groups.get(owner.id) ?? [];
    owned.push(selector);
    groups.set(owner.id, owned);
  }
  return [...groups.entries()]
    .map(([id, ownedSelectors]) => ({ id, selectors: unique(ownedSelectors) }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

function lineNumberAt(text, offset) {
  return text.slice(0, offset).split(/\r?\n/).length;
}

function segment(id, order, source, expectedOwners, disposition) {
  return {
    id,
    order,
    source,
    expectedOwners,
    disposition
  };
}

function unique(values) {
  return [...new Set(values)].sort();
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
