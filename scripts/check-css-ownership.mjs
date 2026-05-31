import { writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  extractClassSelectors,
  ownershipRuleForSelector,
  ownershipRules
} from "./css-ownership-rules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");

const args = parseArgs(process.argv.slice(2));
const css = readFileSync(path.join(pluginRoot, "styles.css"), "utf8");
const docs = readFileSync(path.join(pluginRoot, "docs", "ui-css-ownership.md"), "utf8");
const selectors = extractClassSelectors(css);
const atomSelectors = selectors.filter((selector) => selector.startsWith(".atom-"));
const uncovered = [];
const counts = new Map(ownershipRules.map((rule) => [rule.id, 0]));
const docMissing = [];

for (const selector of atomSelectors) {
  const rule = ownershipRuleForSelector(selector);
  if (!rule) {
    uncovered.push(selector);
    continue;
  }
  counts.set(rule.id, (counts.get(rule.id) ?? 0) + 1);
}

for (const rule of ownershipRules) {
  if (!docs.includes(rule.id)) {
    docMissing.push(`rule id ${rule.id}`);
  }
  for (const prefix of rule.prefixes) {
    if (!docs.includes(prefix)) {
      docMissing.push(`prefix ${prefix}`);
    }
  }
}

const result = {
  status: uncovered.length === 0 && docMissing.length === 0 ? "pass" : "fail",
  selectors: {
    total: selectors.length,
    atom: atomSelectors.length,
    uncovered
  },
  ownership: ownershipRules.map((rule) => ({
    id: rule.id,
    owner: rule.owner,
    prefixes: rule.prefixes,
    selectorCount: counts.get(rule.id) ?? 0
  })),
  docs: {
    missing: docMissing
  }
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

if (args.md) {
  writeFileSync(path.resolve(pluginRoot, args.md), renderMarkdown(result));
}

for (const rule of result.ownership) {
  console.log(`pass owner:${rule.id}: ${rule.selectorCount} selectors covered by ${rule.owner}`);
}
for (const missing of docMissing) {
  console.log(`fail docs:${missing}: docs/ui-css-ownership.md is missing ${missing}`);
}
for (const selector of uncovered) {
  console.log(`fail selector:${selector}: selector is not covered by docs/ui-css-ownership.md ownership prefixes`);
}

if (result.status === "fail") {
  console.error(`CSS ownership check failed: ${uncovered.length} uncovered selectors, ${docMissing.length} missing doc entries`);
  process.exitCode = 1;
} else {
  console.log(`CSS ownership check passed: ${atomSelectors.length}/${atomSelectors.length} atom selectors covered`);
}

function parseArgs(values) {
  const parsed = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--json") {
      parsed.json = values[index + 1];
      index += 1;
      continue;
    }
    if (value === "--md") {
      parsed.md = values[index + 1];
      index += 1;
    }
  }
  return parsed;
}

function renderMarkdown(report) {
  const lines = [
    "# CSS Ownership Report",
    "",
    `Status: ${report.status}`,
    "",
    "| Owner | Rule | Selectors |",
    "| --- | --- | ---: |"
  ];
  for (const rule of report.ownership) {
    lines.push(`| ${rule.owner} | \`${rule.id}\` | ${rule.selectorCount} |`);
  }
  lines.push("");
  lines.push(`Atom selectors covered: ${report.selectors.atom - report.selectors.uncovered.length}/${report.selectors.atom}`);
  if (report.selectors.uncovered.length > 0) {
    lines.push("");
    lines.push("## Uncovered Selectors");
    for (const selector of report.selectors.uncovered) {
      lines.push(`- \`${selector}\``);
    }
  }
  if (report.docs.missing.length > 0) {
    lines.push("");
    lines.push("## Missing Documentation Entries");
    for (const entry of report.docs.missing) {
      lines.push(`- ${entry}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
