import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const defaultLegacyRoot = path.join(
  repoRoot,
  "Template-Release",
  "Obsidian-Life-OS-Template",
  "Obsidian-Life-OS-Template",
  "11 scripts"
);

const args = parseArgs(process.argv.slice(2));
const legacyRoot = path.resolve(args.legacyRoot ?? defaultLegacyRoot);
const baselinePath = path.resolve(args.baseline ?? path.join(repoRoot, "reports", `legacy-js-baseline-${today()}.json`));
const outPath = path.resolve(args.out ?? path.join(repoRoot, "reports", `legacy-js-viewcore-baseline-${today()}.json`));
const mdOutPath = path.resolve(args.md ?? outPath.replace(/\.json$/i, ".md"));

const baseline = await readJsonIfExists(baselinePath);
const result = await exportLegacyViewCoreBaseline(legacyRoot, baseline, baselinePath);

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
await writeFile(mdOutPath, renderMarkdown(result, outPath), "utf8");

const failed = result.gates.filter((gate) => !gate.passed);
if (failed.length) {
  console.error(`Legacy ViewCore baseline exported with ${failed.length} failed gates`);
  process.exitCode = 1;
} else {
  console.log(`Legacy ViewCore baseline written: ${toRepoPath(outPath)}`);
}

async function exportLegacyViewCoreBaseline(root, frozenMetricBaseline, frozenMetricBaselinePath) {
  const scriptSpecs = [
    { key: "ViewKit", file: "Core/ViewKit.js", type: "core" },
    { key: "ViewQuery", file: "Core/ViewQuery.js", type: "core" },
    { key: "FinanceCore", file: "Core/FinanceCore.js", type: "core" },
    { key: "WalletProfile", file: "Views/WalletProfile.js", type: "view" },
    { key: "PersonProfile", file: "Views/PersonProfile.js", type: "view" },
    { key: "ProjectProfile", file: "Views/ProjectProfile.js", type: "view" },
    { key: "PersonCollection", file: "Views/PersonCollection.js", type: "view" },
    { key: "ProjectCollection", file: "Views/ProjectCollection.js", type: "view" },
    { key: "ObjectProfile", file: "Views/ObjectProfile.js", type: "view" },
    { key: "DiaryProfile", file: "Views/DiaryProfile.js", type: "view" },
    { key: "CalendarHeatmap", file: "Views/CalendarHeatmap.js", type: "view" },
    { key: "EmotionChart", file: "Views/EmotionChart.js", type: "view" }
  ];

  const scripts = [];
  for (const spec of scriptSpecs) {
    scripts.push(await readScript(root, spec));
  }

  const byKey = new Map(scripts.map((script) => [script.key, script]));
  const viewKit = analyzeViewKit(byKey.get("ViewKit")?.content ?? "");
  const viewQuery = analyzeViewQuery(byKey.get("ViewQuery")?.content ?? "");
  const views = Object.fromEntries(scripts.filter((script) => script.type === "view").map((script) => [
    script.key,
    analyzeView(script)
  ]));

  const metricChecks = Array.isArray(frozenMetricBaseline?.checks) ? frozenMetricBaseline.checks : [];
  const gates = [
    gate("old-js-scripts-present", "旧 JS ViewCore 输入脚本存在", scripts.every((script) => script.exists)),
    gate("frozen-metric-checks-present", "冻结指标 baseline 可读", metricChecks.length > 0),
    gate("viewkit-filterbar-present", "ViewKit.FilterBar 已在旧版基线中定位", viewKit.components.FilterBar),
    gate("viewkit-module-shell-present", "ViewKit 模块 shell 能力已在旧版基线中定位", viewKit.components.renderModuleShell),
    gate("viewquery-dataset-contract-present", "ViewQuery source/consumed/visible/filter 语义已定位", viewQuery.datasetContractComplete),
    gate("wallet-profile-ui-baseline-present", "WalletProfile 旧版 KPI/近期账单/交易筛选基线已定位", views.WalletProfile?.featureComplete ?? false),
    gate("person-profile-ui-baseline-present", "PersonProfile 旧版 timeline/FilterBar/DebugPanel 基线已定位", views.PersonProfile?.featureComplete ?? false),
    gate("project-profile-ui-baseline-present", "ProjectProfile 旧版 timeline/FilterBar/DebugPanel 基线已定位", views.ProjectProfile?.featureComplete ?? false)
  ];

  return {
    name: `Legacy JS ViewCore baseline ${today()}`,
    generatedAt: new Date().toISOString(),
    legacyRoot: toRepoPath(root),
    frozenMetricBaseline: frozenMetricBaseline ? toRepoPath(frozenMetricBaselinePath) : null,
    scripts: scripts.map(({ content, ...script }) => script),
    viewKit,
    viewQuery,
    views,
    checks: metricChecks,
    gates
  };
}

async function readScript(root, spec) {
  const fullPath = path.join(root, spec.file);
  try {
    const content = await readFile(fullPath, "utf8");
    const info = await stat(fullPath);
    return {
      ...spec,
      path: toRepoPath(fullPath),
      exists: true,
      bytes: info.size,
      sha256: sha256(content),
      content
    };
  } catch (error) {
    return {
      ...spec,
      path: toRepoPath(fullPath),
      exists: false,
      bytes: 0,
      sha256: null,
      error: error instanceof Error ? error.message : String(error),
      content: ""
    };
  }
}

function analyzeViewKit(source) {
  const components = {
    FilterBar: /\bFilterBar\b/.test(source),
    renderSegmentedControl: /\brenderSegmentedControl\b/.test(source),
    renderModuleShell: /\brenderModuleShell\b/.test(source),
    renderRankList: /\brenderRankList\b/.test(source),
    renderProgressiveList: /\brenderProgressiveList\b/.test(source),
    renderTimeline: /\brenderTimeline\b/.test(source),
    renderTransactionList: /\brenderTransactionList\b/.test(source),
    renderSourceButton: /\brenderSourceButton\b|\brenderSourceRef\b/.test(source),
    renderDisplayParts: /\brenderDisplayParts\b/.test(source),
    renderDebugPanel: /\brenderDebugPanel\b/.test(source)
  };
  return {
    components,
    missingComponents: Object.entries(components).filter(([, present]) => !present).map(([name]) => name),
    styleAnchors: countMatches(source, /\.vk-|\.pp-|\.fin-/g)
  };
}

function analyzeViewQuery(source) {
  const semantics = {
    sourceEntries: /\bsourceEntries\b/.test(source),
    consumedEntries: /\bconsumedEntries\b/.test(source),
    visibleEntries: /\bvisibleEntries\b/.test(source),
    filterItems: /\bfilterItems\b/.test(source),
    warnings: /\bwarnings\b/.test(source),
    queryMetrics: /\bqueryMetrics\b|\bmetrics\b/.test(source),
    linkedTo: /\blinkedTo\b/.test(source),
    aliases: /\baliases\b|\balias\b/.test(source)
  };
  return {
    semantics,
    datasetContractComplete: ["sourceEntries", "consumedEntries", "visibleEntries", "filterItems"].every((key) => semantics[key]),
    missingSemantics: Object.entries(semantics).filter(([, present]) => !present).map(([name]) => name)
  };
}

function analyzeView(script) {
  const source = script.content;
  const features = {
    kpiCards: /\bkpi\b|KPI|仪表盘|dashboard/i.test(source),
    filterBar: /new\s+ViewKit\.FilterBar|renderFilterBar|FilterBar/.test(source),
    segmentedControl: /renderSegmentedControl|segmented|方向筛选|事件\/交易|交易方向/.test(source),
    timeline: /renderTimeline|timeline|时光轴|时间线/.test(source),
    transactionList: /renderTransactionList|交易明细|wallet-table|pp-table/.test(source),
    sourceEvidence: /renderSourceButton|sourceLinks|sourcePath|来源|renderTransactionList|renderTimeline/.test(source),
    progressiveList: /renderProgressiveList|加载更多|IntersectionObserver|scroll/.test(source),
    debugPanel: /renderDebugPanel|Debug/i.test(source),
    emptyState: /暂无|无记录|empty/i.test(source)
  };
  const expected = expectedFeatures(script.key);
  return {
    path: script.path,
    exists: script.exists,
    sha256: script.sha256,
    features,
    expected,
    missing: expected.filter((name) => !features[name]),
    featureComplete: script.exists && expected.every((name) => features[name])
  };
}

function expectedFeatures(viewName) {
  if (viewName === "WalletProfile") {
    return ["kpiCards", "filterBar", "segmentedControl", "timeline", "transactionList", "sourceEvidence", "progressiveList", "debugPanel", "emptyState"];
  }
  if (viewName === "PersonProfile" || viewName === "ProjectProfile") {
    return ["kpiCards", "filterBar", "timeline", "transactionList", "sourceEvidence", "progressiveList", "debugPanel", "emptyState"];
  }
  if (viewName === "PersonCollection" || viewName === "ProjectCollection") {
    return ["kpiCards", "filterBar", "sourceEvidence", "emptyState"];
  }
  return ["sourceEvidence", "emptyState"];
}

function renderMarkdown(result, jsonPath) {
  const lines = [
    "# 旧 JS ViewCore 自动 Baseline",
    "",
    `- 生成时间：${result.generatedAt}`,
    `- 旧 JS 根目录：${result.legacyRoot}`,
    `- JSON：${toRepoPath(jsonPath)}`,
    `- 冻结指标：${result.frozenMetricBaseline ?? "未提供"}`,
    "",
    "## Gates",
    "",
    "| 状态 | Gate | 说明 |",
    "|---|---|---|"
  ];
  for (const gate of result.gates) {
    lines.push(`| ${gate.passed ? "PASS" : "FAIL"} | ${gate.id} | ${gate.label} |`);
  }

  lines.push("", "## ViewKit 组件", "", "| 组件 | 状态 |", "|---|---|");
  for (const [name, present] of Object.entries(result.viewKit.components)) {
    lines.push(`| ${name} | ${present ? "present" : "missing"} |`);
  }

  lines.push("", "## ViewQuery Dataset 语义", "", "| 语义 | 状态 |", "|---|---|");
  for (const [name, present] of Object.entries(result.viewQuery.semantics)) {
    lines.push(`| ${name} | ${present ? "present" : "missing"} |`);
  }

  lines.push("", "## 页面基线", "", "| 页面 | 状态 | 缺失特征 |", "|---|---|---|");
  for (const [name, view] of Object.entries(result.views)) {
    lines.push(`| ${name} | ${view.featureComplete ? "complete" : "partial"} | ${view.missing.join(", ") || "-"} |`);
  }

  lines.push("", "## 机器指标检查", "", `- 检查项：${result.checks.length}`, "");
  return `${lines.join("\n")}\n`;
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return null;
  }
}

function gate(id, label, passed) {
  return { id, label, passed: Boolean(passed) };
}

function countMatches(source, pattern) {
  return [...source.matchAll(pattern)].length;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex").toUpperCase();
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function toRepoPath(value) {
  return path.relative(repoRoot, value).replace(/\\/g, "/");
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--legacy-root") result.legacyRoot = argv[++index];
    else if (arg === "--baseline") result.baseline = argv[++index];
    else if (arg === "--out") result.out = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
  }
  return result;
}
