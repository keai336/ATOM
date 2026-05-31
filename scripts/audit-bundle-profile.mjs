import esbuild from "esbuild";
import builtins from "builtin-modules";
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
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", `plugin-bundle-profile-${packageJson.version}.json`));
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", `plugin-bundle-profile-${packageJson.version}.md`));
const bundlePath = path.join(pluginRoot, "main.js");
const maxBytes = 850 * 1024;
const warnBytes = 800 * 1024;

const trackedBundle = await stat(bundlePath);
const result = await esbuild.build({
  banner: { js: "/* atom Obsidian runtime */" },
  absWorkingDir: pluginRoot,
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", ...builtins],
  format: "cjs",
  target: "es2022",
  charset: "utf8",
  logLevel: "silent",
  metafile: true,
  minify: true,
  outfile: "main.js",
  treeShaking: true,
  write: false
});

const outputFile = result.outputFiles.find((file) => path.basename(file.path) === "main.js") ?? result.outputFiles[0];
if (!outputFile) throw new Error("esbuild did not produce main.js");
const outputMeta = Object.values(result.metafile.outputs).find((output) => output.entryPoint === "src/main.ts");
if (!outputMeta) throw new Error("esbuild metafile did not include the src/main.ts entrypoint");

const inputs = Object.entries(outputMeta.inputs)
  .map(([inputPath, detail]) => ({
    path: normalizePath(inputPath),
    owner: ownerFor(inputPath),
    bytesInOutput: detail.bytesInOutput
  }))
  .sort((left, right) => right.bytesInOutput - left.bytesInOutput || left.path.localeCompare(right.path));
const attributedInputBytes = inputs.reduce((sum, input) => sum + input.bytesInOutput, 0);
const owners = [...inputs.reduce((groups, input) => {
  const current = groups.get(input.owner) ?? { owner: input.owner, bytesInOutput: 0, inputs: 0 };
  current.bytesInOutput += input.bytesInOutput;
  current.inputs += 1;
  groups.set(input.owner, current);
  return groups;
}, new Map()).values()]
  .map((owner) => ({
    ...owner,
    percentOfBundle: percent(owner.bytesInOutput, outputFile.contents.byteLength)
  }))
  .sort((left, right) => right.bytesInOutput - left.bytesInOutput || left.owner.localeCompare(right.owner));

const failures = [];
const warnings = [];
if (trackedBundle.size !== outputFile.contents.byteLength) {
  failures.push(`tracked main.js is ${trackedBundle.size} bytes but the profile build produced ${outputFile.contents.byteLength} bytes`);
}
if (trackedBundle.size > maxBytes) failures.push(`tracked main.js exceeds the ${maxBytes}-byte hard max`);
else if (trackedBundle.size > warnBytes) warnings.push(`tracked main.js exceeds the ${warnBytes}-byte warning line`);

const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  strict: args.strict === true,
  status: failures.length ? "fail" : warnings.length ? "warn" : "pass",
  bundle: {
    path: "main.js",
    trackedBytes: trackedBundle.size,
    generatedBytes: outputFile.contents.byteLength,
    trackedMatchesGenerated: trackedBundle.size === outputFile.contents.byteLength,
    warnBytes,
    maxBytes,
    percentOfWarn: percent(trackedBundle.size, warnBytes),
    percentOfMax: percent(trackedBundle.size, maxBytes)
  },
  summary: {
    inputs: inputs.length,
    owners: owners.length,
    attributedInputBytes,
    unattributedBytes: outputFile.contents.byteLength - attributedInputBytes,
    warnings: warnings.length,
    failures: failures.length
  },
  warnings,
  failures,
  owners,
  topInputs: inputs.slice(0, 20).map((input) => ({
    ...input,
    percentOfBundle: percent(input.bytesInOutput, outputFile.contents.byteLength)
  }))
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (failures.length && args.strict) {
  console.error(`Bundle profile failed: ${failures.join("; ")}`);
  process.exitCode = 1;
} else {
  const suffix = warnings.length ? `, ${warnings.length} warning` : "";
  console.log(`Bundle profile passed: ${trackedBundle.size} bytes, ${owners.length} owners${suffix}`);
}

function ownerFor(inputPath) {
  const normalized = normalizePath(inputPath);
  if (normalized.startsWith("node_modules/")) return `dependency:${packageNameFor(normalized)}`;
  if (normalized === "src/main.ts") return "entrypoint";
  const sourceMatch = /^src\/([^/]+)\//.exec(normalized);
  if (sourceMatch) return `src/${sourceMatch[1]}`;
  return "other";
}

function packageNameFor(inputPath) {
  const [, first, second] = inputPath.split("/");
  return first.startsWith("@") ? `${first}/${second}` : first;
}

function normalizePath(value) {
  return value.replaceAll("\\", "/");
}

function percent(value, total) {
  return Number(((value / total) * 100).toFixed(2));
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin Bundle Ownership Profile",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Status: ${report.status}`,
    `- Bundle: ${formatBytes(report.bundle.trackedBytes)} tracked / ${formatBytes(report.bundle.generatedBytes)} profile build`,
    `- Tracked bundle matches profile build: ${report.bundle.trackedMatchesGenerated ? "yes" : "no"}`,
    `- Limits: warn ${formatBytes(report.bundle.warnBytes)} / max ${formatBytes(report.bundle.maxBytes)}`,
    `- Attribution: ${formatBytes(report.summary.attributedInputBytes)} inputs / ${formatBytes(report.summary.unattributedBytes)} generated overhead`,
    "",
    "## Owners",
    "",
    "| Owner | Inputs | Bytes in output | Bundle share |",
    "|---|---:|---:|---:|"
  ];
  for (const owner of report.owners) {
    lines.push(`| \`${owner.owner}\` | ${owner.inputs} | ${formatBytes(owner.bytesInOutput)} | ${owner.percentOfBundle}% |`);
  }
  lines.push("", "## Top inputs", "", "| Input | Owner | Bytes in output | Bundle share |", "|---|---|---:|---:|");
  for (const input of report.topInputs) {
    lines.push(`| \`${input.path}\` | \`${input.owner}\` | ${formatBytes(input.bytesInOutput)} | ${input.percentOfBundle}% |`);
  }
  if (report.warnings.length) lines.push("", "## Warnings", "", ...report.warnings.map((warning) => `- ${warning}`));
  if (report.failures.length) lines.push("", "## Failures", "", ...report.failures.map((failure) => `- ${failure}`));
  return `${lines.join("\n")}\n`;
}

function formatBytes(value) {
  return `${value} (${(value / 1024).toFixed(1)} KiB)`;
}

function parseArgs(argv) {
  const parsed = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") parsed.json = argv[++index];
    else if (arg === "--md") parsed.md = argv[++index];
    else if (arg === "--strict") parsed.strict = true;
  }
  return parsed;
}
