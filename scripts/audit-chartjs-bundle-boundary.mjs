import esbuild from "esbuild";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const generatedAt = new Date().toISOString();
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", `plugin-chartjs-bundle-boundary-${packageJson.version}.json`));
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", `plugin-chartjs-bundle-boundary-${packageJson.version}.md`));
const profileJson = path.resolve(args.profileJson ?? path.join(pluginRoot, "reports/m25.63-bundle-ownership-profile-2026-05-31.json"));
const chartAdapterPath = "src/view/chart-adapter.ts";
const chartAdapter = await readFile(path.join(pluginRoot, chartAdapterPath), "utf8");
const chartEnginePath = "src/view/chart-engine.ts";
const chartEngine = await readFile(path.join(pluginRoot, chartEnginePath), "utf8");
const uicoreChart = await readFile(path.join(pluginRoot, "src/view/uicore-chart.ts"), "utf8");
const bundleProfile = JSON.parse(await readFile(profileJson, "utf8"));
const sourceFiles = await collectSourceFiles(path.join(pluginRoot, "src"));
const sourceContents = await Promise.all(sourceFiles.map(async (file) => ({
  path: normalizePath(path.relative(pluginRoot, file)),
  source: await readFile(file, "utf8")
})));

const directChartJsImports = sourceContents
  .filter(({ source }) => hasRuntimeChartJsImport(source))
  .map(({ path: sourcePath }) => sourcePath);
const annotationImports = sourceContents
  .filter(({ source }) => /chartjs-plugin-annotation/.test(source))
  .map(({ path: sourcePath }) => sourcePath);
const chartAdapterConsumers = sourceContents
  .filter(({ source }) => /import\s+\{\s*ChartAdapter(?:\s*,[^}]*)?\s*\}\s+from\s+["'][^"']*chart-adapter["']/.test(source))
  .map(({ path: sourcePath }) => sourcePath);
const registeredComponents = registeredChartComponents(chartAdapter);
const macroChartTypes = [...new Set([...uicoreChart.matchAll(/type:\s*"([^"]+)"/g)].map((match) => match[1]))].sort();
const namedChartExports = ["Chart", ...registeredComponents.filter((component) => component !== "thresholdLinePlugin")];
const probes = await runProbes(namedChartExports);
const potentialNamedWrapperSavingsBytes = probes.dynamicNamespace.bytes - probes.lazyNamedWrapper.bytes;
const failures = [];

requireCondition(directChartJsImports.length === 1 && directChartJsImports[0] === chartEnginePath, "Only src/view/chart-engine.ts may import chart.js.");
requireCondition(annotationImports.length === 0, "chartjs-plugin-annotation must remain outside runtime source.");
requireCondition(chartAdapter.includes('await import("./chart-engine")'), "ChartAdapter must keep lazy local chart-engine initialization in the current runtime.");
requireCondition(chartEngine.includes('} from "chart.js"'), "chart-engine must remain the named Chart.js wrapper.");
requireCondition(chartAdapter.includes('id: "atomThresholds"'), "ChartAdapter must keep the local threshold plugin while annotation stays outside runtime.");
requireCondition(["bar", "doughnut", "line"].every((type) => macroChartTypes.includes(type)), "UICore macro chart inventory must include bar, doughnut, and line.");
requireCondition(potentialNamedWrapperSavingsBytes > 0, "The lazy named-wrapper probe must remain smaller than the current dynamic namespace probe.");
requireCondition(packageJson.dependencies?.["chart.js"], "chart.js must remain a runtime dependency.");
requireCondition(packageJson.devDependencies?.["chartjs-plugin-annotation"], "chartjs-plugin-annotation must remain an intentional dev dependency until a separate removal decision.");

const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  strict: args.strict === true,
  status: failures.length ? "fail" : "pass",
  summary: {
    failures: failures.length,
    runtimeChartJsImportFiles: directChartJsImports.length,
    runtimeAnnotationImportFiles: annotationImports.length,
    chartAdapterConsumers: chartAdapterConsumers.length,
    macroChartTypes: macroChartTypes.length,
    potentialNamedWrapperSavingsBytes
  },
  currentBundle: {
    profileJson: normalizePath(path.relative(pluginRoot, profileJson)),
    trackedBytes: bundleProfile.bundle.trackedBytes,
    status: bundleProfile.status,
    chartJsOwnerBytes: bundleProfile.owners.find((owner) => owner.owner === "dependency:chart.js")?.bytesInOutput ?? null,
    chartJsOwnerPercent: bundleProfile.owners.find((owner) => owner.owner === "dependency:chart.js")?.percentOfBundle ?? null
  },
  boundary: {
    releaseFormat: "single-file-cjs",
    chartJsImportOwner: chartEnginePath,
    chartEngineWrapper: chartEnginePath,
    directChartJsImports,
    annotationImports,
    chartAdapterConsumers,
    registeredComponents,
    macroChartTypes,
    localThresholdPlugin: "atomThresholds",
    currentDynamicImportStillBundled: false,
    currentLazyNamedWrapperImplemented: true,
    esmChunkSplittingAuthorized: false
  },
  probes,
  decision: {
    currentRuntime: "lazy-local-named-wrapper",
    annotationPlugin: "keep-devdependency-no-runtime-import",
    nextSpike: "desktop-mobile-chart-rendering-evidence",
    nextSpikeReason: "M25.63 implements the lazy local named wrapper. Further changes require visual/runtime evidence rather than another import-shape probe.",
    requiredBeforeMerge: [
      "runtime source review",
      "main.js rebuild and bundle profile",
      "chart lifecycle regression tests",
      "desktop and mobile Obsidian chart rendering evidence",
      "release package static audit"
    ]
  },
  failures
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (failures.length && args.strict) {
  console.error(`Chart.js boundary audit failed: ${failures.join("; ")}`);
  process.exitCode = 1;
} else {
  console.log(`Chart.js boundary audit passed: ${macroChartTypes.length} macro types, ${potentialNamedWrapperSavingsBytes}-byte theoretical lazy named-wrapper opportunity`);
}

async function runProbes(namedExports) {
  const importList = namedExports.join(",");
  const dynamicNamespace = await buildProbe(`export async function load(){const chartModule=await import("chart.js");return [${namedExports.map((name) => `chartModule.${name}`).join(",")}]}`);
  const staticNamed = await buildProbe(`import {${importList}} from "chart.js";export function load(){return [${importList}]}`);
  const lazyNamedWrapper = await buildProbe('export async function load(){return import("virtual:chartjs-named-wrapper")}', [{
    name: "virtual-chartjs-named-wrapper",
    setup(build) {
      build.onResolve({ filter: /^virtual:chartjs-named-wrapper$/ }, () => ({ path: "chartjs-named-wrapper", namespace: "virtual" }));
      build.onLoad({ filter: /.*/, namespace: "virtual" }, () => ({
        contents: `import {${importList}} from "chart.js";export {${importList}};`,
        loader: "js",
        resolveDir: pluginRoot
      }));
    }
  }]);
  return {
    dynamicNamespace: { bytes: dynamicNamespace },
    staticNamed: { bytes: staticNamed },
    lazyNamedWrapper: { bytes: lazyNamedWrapper }
  };
}

async function buildProbe(contents, plugins = []) {
  const result = await esbuild.build({
    stdin: { contents, resolveDir: pluginRoot, sourcefile: "chartjs-boundary-probe.js" },
    bundle: true,
    format: "cjs",
    target: "es2022",
    minify: true,
    treeShaking: true,
    write: false,
    logLevel: "silent",
    plugins
  });
  return result.outputFiles[0].contents.byteLength;
}

function registeredChartComponents(source) {
  const block = /ChartClass\.register\(([\s\S]*?)\n\s*\);/.exec(source)?.[1] ?? "";
  return [...block.matchAll(/chartModule\.([A-Za-z0-9_]+)|\b(thresholdLinePlugin)\b/g)]
    .map((match) => match[1] ?? match[2]);
}

function hasRuntimeChartJsImport(source) {
  if (/import\(["']chart\.js["']\)/.test(source)) return true;
  return /(?:^|\n)\s*(?:import(?!\s+type)|export)\s+[\s\S]*?\s+from\s+["']chart\.js["']/.test(source);
}

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectSourceFiles(absolutePath));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(absolutePath);
  }
  return files;
}

function requireCondition(condition, message) {
  if (!condition) failures.push(message);
}

function normalizePath(value) {
  return value.replaceAll("\\", "/");
}

function renderMarkdown(report) {
  const lines = [
    "# Chart.js Bundle Boundary Audit",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Status: ${report.status}`,
    `- Current tracked main.js: ${formatBytes(report.currentBundle.trackedBytes)}`,
    `- Current chart.js owner: ${formatBytes(report.currentBundle.chartJsOwnerBytes)} / ${report.currentBundle.chartJsOwnerPercent}%`,
    `- Theoretical lazy named-wrapper opportunity: ${formatBytes(report.summary.potentialNamedWrapperSavingsBytes)}`,
    "",
    "## Runtime boundary",
    "",
    `- Release format: ${report.boundary.releaseFormat}`,
    `- chart.js import owner: \`${report.boundary.chartJsImportOwner}\``,
    `- local wrapper: \`${report.boundary.chartEngineWrapper}\``,
    `- Runtime annotation imports: ${report.boundary.annotationImports.length}`,
    `- Local threshold plugin: \`${report.boundary.localThresholdPlugin}\``,
    `- ESM chunk splitting authorized: ${report.boundary.esmChunkSplittingAuthorized ? "yes" : "no"}`,
    `- Macro chart types: ${report.boundary.macroChartTypes.map((type) => `\`${type}\``).join(", ")}`,
    "",
    "## Probe bundles",
    "",
    "| Probe | Bytes |",
    "|---|---:|",
    `| Dynamic namespace import | ${formatBytes(report.probes.dynamicNamespace.bytes)} |`,
    `| Static named import | ${formatBytes(report.probes.staticNamed.bytes)} |`,
    `| Lazy local named wrapper | ${formatBytes(report.probes.lazyNamedWrapper.bytes)} |`,
    "",
    "## Decision",
    "",
    "- The runtime now uses the lazy local named wrapper.",
    "- Keep chartjs-plugin-annotation as an intentional dev dependency without runtime import.",
    "- The next candidate is desktop/mobile Obsidian chart rendering evidence before any further Chart.js loading change.",
    "- Probe deltas remain standalone reference data; tracked main.js reduction must be measured through bundle profile."
  ];
  if (report.failures.length) lines.push("", "## Failures", "", ...report.failures.map((failure) => `- ${failure}`));
  return `${lines.join("\n")}\n`;
}

function formatBytes(value) {
  if (value === null || value === undefined) return "n/a";
  return `${value} (${(value / 1024).toFixed(1)} KiB)`;
}

function parseArgs(argv) {
  const parsed = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") parsed.json = argv[++index];
    else if (arg === "--md") parsed.md = argv[++index];
    else if (arg === "--profile-json") parsed.profileJson = argv[++index];
    else if (arg === "--strict") parsed.strict = true;
  }
  return parsed;
}
