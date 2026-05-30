import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");

const sourceModules = [
  {
    order: 0,
    id: "theme-tokens",
    source: "styles-src/00-theme-tokens.css",
    owner: "shared theme tokens",
    prefixes: [":root", "--atom-*"]
  },
  {
    order: 10,
    id: "shared-view-shell",
    source: "styles-src/10-shared-view-shell.css",
    owner: "shared view shell",
    prefixes: [".atom-view", ".atom-section", ".atom-panel", ".atom-module", ".atom-card-grid", ".atom-metrics", ".atom-empty", ".atom-warning", ".atom-source", ".atom-debug"]
  },
  {
    order: 20,
    id: "plugin-shell",
    source: "styles-src/20-plugin-shell.css",
    owner: "plugin shell",
    prefixes: [".atom-status-bar", ".atom-settings", ".atom-template", ".atom-workflow", ".atom-action", ".atom-contract", ".atom-app-graph", ".atom-diagnostics"]
  },
  {
    order: 30,
    id: "uicore-primitives",
    source: "styles-src/30-uicore-primitives.css",
    owner: "UICore / ViewKit primitives",
    prefixes: [".atom-uicore", ".atom-calendar", ".atom-heatmap", ".atom-rank", ".atom-timeline", ".atom-table", ".atom-progressive", ".atom-filterbar", ".atom-segment", ".atom-roster", ".atom-chart-grid", ".atom-doughnut", ".atom-distribution", ".atom-dual-axis", ".atom-horizontal-bar", ".atom-microbar"]
  },
  {
    order: 40,
    id: "query-script-prism",
    source: "styles-src/40-query-script-prism.css",
    owner: "query, script, and Prism renderers",
    prefixes: [".atom-query", ".atom-script", ".atom-prism"]
  },
  {
    order: 50,
    id: "app-surfaces",
    source: "styles-src/50-app-surfaces.css",
    owner: "built-in app surfaces",
    prefixes: [".atom-wallet", ".atom-finance", ".atom-living", ".atom-cost", ".atom-bill", ".atom-transaction", ".atom-card-simulator", ".atom-object", ".atom-person", ".atom-project", ".atom-profile", ".atom-birthday", ".atom-diary", ".atom-emotion", ".atom-activity", ".atom-aggregate", ".atom-suite", ".atom-quick-action"]
  },
  {
    order: 90,
    id: "responsive-compat",
    source: "styles-src/90-responsive-compat.css",
    owner: "cross-surface responsive and compatibility rules",
    prefixes: ["@media", "compatibility glue", "source-order overrides"]
  }
];

const args = parseArgs(process.argv.slice(2));
const packageJson = JSON.parse(readFileSync(path.join(pluginRoot, "package.json"), "utf8"));
const docs = readFileSync(path.join(pluginRoot, "docs", "ui-css-source-modules.md"), "utf8");
const failures = [];
const sourceDir = path.join(pluginRoot, "styles-src");
const hasSourceDir = existsSync(sourceDir);

requireText(packageJson.scripts?.["check:css-source-modules"], "node scripts/check-css-source-modules.mjs", "package script check:css-source-modules");
requireText(docs, "styles.css", "document output rule");
requireText(docs, "styles-src/", "document source directory");
requireText(docs, "npm run check:css-source-modules", "document check command");

if (!existsSync(path.join(pluginRoot, "styles.css"))) {
  failures.push("root styles.css is missing");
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

if (hasSourceDir) {
  requireText(packageJson.scripts?.["build:css-modules"], "node scripts/build-css-modules.mjs", "package script build:css-modules");
  if (!existsSync(path.join(pluginRoot, "scripts", "build-css-modules.mjs"))) {
    failures.push("styles-src exists but scripts/build-css-modules.mjs is missing");
  }
}

const result = {
  status: failures.length === 0 ? "pass" : "fail",
  mode: hasSourceDir ? "source-modules" : "planned-only",
  output: "styles.css",
  modules: sourceModules,
  failures
};

if (args.json) {
  writeFileSync(path.resolve(pluginRoot, args.json), `${JSON.stringify(result, null, 2)}\n`);
}

for (const module of sourceModules) {
  console.log(`pass module:${module.id}: ${module.source} planned for ${module.owner}`);
}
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
