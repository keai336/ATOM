import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  extractClassSelectors,
  ownershipRuleForSelector
} from "./css-ownership-rules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const target = "styles-src/40-app-profile-finance-surfaces.css";
const cssText = readFileSync(path.join(pluginRoot, target), "utf8");
const args = parseArgs(process.argv.slice(2));
const failures = [];

const plannedSegments = [
  segment("app-diary-surfaces", 1, 95, ["app-surfaces"], "candidate"),
  segment("uicore-segmented-primitives", 97, 132, ["uicore-primitives"], "candidate"),
  segment("living-status-segmented-override", 134, 142, ["app-surfaces", "uicore-primitives"], "retain-scoped-override"),
  segment("app-profile-surfaces", 144, 313, ["app-surfaces"], "candidate"),
  segment("shared-module-shell", 315, 348, ["shared-view-shell"], "candidate"),
  segment("app-bill-birthday-surfaces", 350, 498, ["app-surfaces"], "candidate"),
  segment("uicore-distribution-primitives", 500, 515, ["uicore-primitives"], "candidate"),
  segment("app-cost-finance-surfaces", 517, 795, ["app-surfaces"], "candidate")
];

const rules = parseRules(cssText);
const assignedRules = new Set();
for (const rule of rules) {
  const matchingSegments = plannedSegments.filter((planned) => rule.startLine >= planned.startLine && rule.endLine <= planned.endLine);
  if (matchingSegments.length !== 1) {
    failures.push(`rule ${rule.startLine}-${rule.endLine} belongs to ${matchingSegments.length} segments`);
    continue;
  }
  const [planned] = matchingSegments;
  planned.rules.push(rule);
  assignedRules.add(rule);
}

for (const planned of plannedSegments) {
  const selectors = unique(planned.rules.flatMap((rule) => rule.selectors));
  const owners = ownerGroups(selectors);
  planned.ruleCount = planned.rules.length;
  planned.atomSelectors = selectors;
  planned.ownerGroups = owners;
  planned.classification = owners.length === 1 ? "owner-pure" : "scoped-cross-owner";
  delete planned.rules;

  if (owners.some((owner) => !planned.expectedOwners.includes(owner.id))
    || planned.expectedOwners.some((id) => !owners.some((owner) => owner.id === id))) {
    failures.push(`segment ${planned.id} owner groups ${owners.map((owner) => owner.id).join(",")} differ from expected ${planned.expectedOwners.join(",")}`);
  }
}

if (assignedRules.size !== rules.length) failures.push(`assigned ${assignedRules.size}/${rules.length} rules`);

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
  stopRule: "planning-only: preserve source order, retain scoped cross-owner overrides, and capture wider affected-surface screenshots before any selector move",
  failures
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

for (const planned of plannedSegments) {
  const groupsText = planned.ownerGroups.map((owner) => `${owner.id}=${owner.selectors.length}`).join(",");
  console.log(`pass segment:${planned.id}: lines ${planned.startLine}-${planned.endLine}, ${planned.classification}, ${planned.atomSelectors.length} atom selectors, owner groups ${groupsText}`);
}
for (const failure of failures) console.log(`fail ${failure}`);

if (result.status === "fail") {
  console.error(`CSS source-segment proposal audit failed: ${failures.length} failures`);
  process.exitCode = 1;
} else {
  console.log(`CSS source-segment proposal audit passed: ${result.summary.segments} segments, ${result.summary.rules} rules, ${result.summary.atomSelectors} atom selectors`);
}

function parseRules(text) {
  const rules = [];
  const blockPattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of text.matchAll(blockPattern)) {
    const selectorText = match[1].trim();
    const startOffset = match.index + match[1].indexOf(selectorText);
    const startLine = lineNumberAt(text, startOffset);
    const endLine = lineNumberAt(text, match.index + match[0].length - 1);
    const selectors = unique(extractClassSelectors(selectorText).filter((selector) => selector.startsWith(".atom-")));
    if (!selectors.length) failures.push(`rule ${startLine}-${endLine} has no atom selector`);
    for (const selector of selectors) {
      if (!ownershipRuleForSelector(selector)) failures.push(`uncovered selector ${selector} at ${startLine}-${endLine}`);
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

function segment(id, startLine, endLine, expectedOwners, disposition) {
  return {
    id,
    startLine,
    endLine,
    expectedOwners,
    disposition,
    rules: []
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
