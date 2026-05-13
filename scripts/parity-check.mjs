import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const args = parseArgs(process.argv.slice(2));
const baselinePath = path.resolve(args.baseline ?? path.join(repoRoot, "reports", "legacy-js-baseline-2026-05-12.json"));
const actualPath = path.resolve(args.actual ?? path.join(repoRoot, "reports", "plugin-app-output-2026-05-12.json"));
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", "plugin-js-parity-2026-05-12.json"));
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", "plugin-js-parity-2026-05-12.md"));

const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
const actual = JSON.parse(await readFile(actualPath, "utf8"));
const scope = evaluateScope(baseline, actual);
const report = buildReport(baseline, actual, scope);

await mkdir(path.dirname(jsonOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report, baselinePath, actualPath), "utf8");

if (report.summary.failed > 0) {
  if (report.scope?.status === "mismatch") {
    console.error(`Parity scope mismatch: baseline expects ${report.scope.expectedSourceFiles} source files, actual has ${report.scope.actualSourceFiles}. Use a matching legacy baseline for this vault scope.`);
  }
  console.error(`Parity failed: ${report.summary.failed} failed, ${report.summary.passed} passed`);
  process.exitCode = 1;
} else {
  console.log(`Parity passed: ${report.summary.passed} checks`);
}

function buildReport(baseline, actual, scope) {
  const checks = [];
  for (const check of baseline.checks) {
    const actualValue = getPath(actual, check.path);
    const passed = compare(actualValue, check.expected, check.tolerance ?? 0);
    checks.push({
      id: check.id,
      priority: check.priority ?? "P0",
      label: check.label,
      path: check.path,
      expected: check.expected,
      actual: actualValue,
      tolerance: check.tolerance ?? 0,
      passed
    });
  }
  return {
    generatedAt: new Date().toISOString(),
    baseline: baseline.name,
    actual: actual.generatedAt,
    scope,
    summary: {
      total: checks.length,
      passed: checks.filter((check) => check.passed).length,
      failed: checks.filter((check) => !check.passed).length
    },
    checks
  };
}

function evaluateScope(baseline, actual) {
  const sourceFileCheck = Array.isArray(baseline.checks)
    ? baseline.checks.find((check) => check.path === "index.sourceFiles")
    : null;
  const expectedSourceFiles = sourceFileCheck?.expected;
  const actualSourceFiles = actual?.index?.sourceFiles;
  if (typeof expectedSourceFiles !== "number" || typeof actualSourceFiles !== "number") {
    return {
      status: "unknown",
      expectedSourceFiles,
      actualSourceFiles,
      note: "source file scope could not be evaluated"
    };
  }
  return {
    status: expectedSourceFiles === actualSourceFiles ? "exact" : "mismatch",
    expectedSourceFiles,
    actualSourceFiles,
    note: expectedSourceFiles === actualSourceFiles
      ? "baseline and actual use the same source file count"
      : "baseline and actual use different vault scopes; failed metric checks may be scope artifacts"
  };
}

function compare(actual, expected, tolerance) {
  if (typeof expected === "number" && typeof actual === "number") {
    return Math.abs(actual - expected) <= tolerance;
  }
  return JSON.stringify(actual) === JSON.stringify(expected);
}

function getPath(source, pathExpression) {
  return pathExpression.split(".").reduce((value, part) => {
    if (value === undefined || value === null) return undefined;
    if (/^\d+$/.test(part)) return value[Number(part)];
    return value[part];
  }, source);
}

function renderMarkdown(report, baselinePath, actualPath) {
  const failed = report.checks.filter((check) => !check.passed);
  const lines = [
    "# 插件版与旧 JS 版 Parity 报告",
    "",
    `- 生成时间：${report.generatedAt}`,
    `- Baseline：${toRepoPath(baselinePath)}`,
    `- 插件输出：${toRepoPath(actualPath)}`,
    `- 结果：${report.summary.passed}/${report.summary.total} 通过`,
    "",
    "## 失败项",
    ""
  ];
  if (!failed.length) {
    lines.push("无。");
  } else {
    lines.push("| 优先级 | 检查项 | 期望 | 实际 |");
    lines.push("|---|---|---:|---:|");
    for (const check of failed) {
      lines.push(`| ${check.priority} | ${check.label} | ${formatValue(check.expected)} | ${formatValue(check.actual)} |`);
    }
  }
  lines.push("", "## 全部检查", "", "| 状态 | 优先级 | 检查项 | 路径 |", "|---|---|---|---|");
  for (const check of report.checks) {
    lines.push(`| ${check.passed ? "PASS" : "FAIL"} | ${check.priority} | ${check.label} | \`${check.path}\` |`);
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function formatValue(value) {
  if (value === undefined) return "undefined";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return `\`${JSON.stringify(value)}\``;
}

function toRepoPath(value) {
  return path.relative(repoRoot, value).replace(/\\/g, "/");
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--baseline") result.baseline = argv[++index];
    else if (arg === "--actual") result.actual = argv[++index];
    else if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
  }
  return result;
}
