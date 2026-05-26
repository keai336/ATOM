import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const generatedAt = new Date().toISOString();
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", `plugin-bundle-budget-${packageJson.version}.json`));
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", `plugin-bundle-budget-${packageJson.version}.md`));

const budgets = [
  {
    id: "runtime-bundle",
    label: "Runtime bundle",
    path: "main.js",
    maxBytes: 850 * 1024,
    warnBytes: 800 * 1024,
    required: true
  },
  {
    id: "stylesheet",
    label: "Stylesheet",
    path: "styles.css",
    maxBytes: 130 * 1024,
    warnBytes: 120 * 1024,
    required: true
  },
  {
    id: "release-zip",
    label: "Release zip",
    path: `dist/atom-${packageJson.version}.zip`,
    maxBytes: 450 * 1024,
    warnBytes: 420 * 1024,
    required: false
  }
];

const checks = await Promise.all(budgets.map(checkBudget));
const summary = {
  total: checks.length,
  passed: checks.filter((check) => check.status === "pass").length,
  warned: checks.filter((check) => check.status === "warn").length,
  failed: checks.filter((check) => check.status === "fail").length,
  missingOptional: checks.filter((check) => check.status === "missing-optional").length
};
const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  strict: args.strict === true,
  summary,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

const overBudget = summary.failed > 0;
if (overBudget && args.strict) {
  console.error(`Bundle budget failed: ${summary.failed} over budget`);
  process.exitCode = 1;
} else {
  const suffix = summary.warned ? `, ${summary.warned} warning` : "";
  console.log(`Bundle budget passed: ${summary.passed}/${summary.total} within budget${suffix}`);
}

async function checkBudget(budget) {
  const absolutePath = path.join(pluginRoot, budget.path);
  try {
    const info = await stat(absolutePath);
    const ratio = info.size / budget.maxBytes;
    return {
      ...budget,
      bytes: info.size,
      maxBytes: budget.maxBytes,
      warnBytes: budget.warnBytes,
      percentOfBudget: Number((ratio * 100).toFixed(2)),
      status: info.size > budget.maxBytes ? "fail" : info.size > budget.warnBytes ? "warn" : "pass"
    };
  } catch (error) {
    return {
      ...budget,
      bytes: null,
      maxBytes: budget.maxBytes,
      warnBytes: budget.warnBytes,
      percentOfBudget: null,
      status: budget.required ? "fail" : "missing-optional",
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin Bundle Budget Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.warned} warn, ${report.summary.failed} fail, ${report.summary.missingOptional} optional missing`,
    "",
    "| Status | Item | Path | Size | Warn | Max | Budget |",
    "|---|---|---|---:|---:|---:|---:|"
  ];
  for (const check of report.checks) {
    lines.push([
      check.status,
      check.label,
      `\`${check.path}\``,
      formatBytes(check.bytes),
      formatBytes(check.warnBytes),
      formatBytes(check.maxBytes),
      check.percentOfBudget === null ? "n/a" : `${check.percentOfBudget}%`
    ].join(" | ").replace(/^/, "| ").replace(/$/, " |"));
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function formatBytes(value) {
  if (value === null || value === undefined) return "missing";
  const kib = value / 1024;
  return `${value} (${kib.toFixed(1)} KiB)`;
}

function parseArgs(argv) {
  const result = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--strict") result.strict = true;
  }
  return result;
}
