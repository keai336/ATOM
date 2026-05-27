import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const expectedVersion = args.expectedVersion ?? packageJson.version;
const packageName = packageJson.name ?? "atom";
const zipPath = path.resolve(args.zip ?? path.join(pluginRoot, "dist", `${packageName}-${expectedVersion}.zip`));
const jsonOut = path.resolve(args.json ?? path.join(pluginRoot, "reports", `plugin-install-simulation-${expectedVersion}.json`));
const mdOut = path.resolve(args.md ?? path.join(pluginRoot, "reports", `plugin-install-simulation-${expectedVersion}.md`));
const generatedAt = new Date().toISOString();
const requiredFiles = ["manifest.json", "main.js", "styles.css", "package.json"];

const checks = [];
const hashes = {};
let tempRoot = null;

try {
  const zipInfo = await stat(zipPath);
  record("zip-exists", "pass", `Found ${relative(zipPath)} (${zipInfo.size} bytes).`);
  hashes.zip = await sha256(zipPath);
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "atom-install-simulation-"));

  const extractedZip = path.join(tempRoot, "zip");
  await mkdir(extractedZip, { recursive: true });
  await extractZip(zipPath, extractedZip);
  hashes.packageMain = await sha256(path.join(extractedZip, "main.js"));

  await simulateFreshInstall(tempRoot, extractedZip);
  await simulateUpgradeInstall(tempRoot, extractedZip);
} catch (error) {
  record("install-simulation", "fail", error instanceof Error ? error.message : String(error));
} finally {
  if (tempRoot) await rm(tempRoot, { recursive: true, force: true });
}

const summary = {
  total: checks.length,
  passed: checks.filter((check) => check.status === "pass").length,
  failed: checks.filter((check) => check.status === "fail").length
};
const report = {
  generatedAt,
  pluginVersion: expectedVersion,
  strict: args.strict === true,
  zipPath: relative(zipPath),
  hashes,
  summary,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0 && args.strict) {
  console.error(`Install simulation failed: ${summary.failed}/${summary.total} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`Install simulation passed: ${summary.passed}/${summary.total} checks passed`);
}

async function simulateFreshInstall(root, extractedZip) {
  const vaultRoot = path.join(root, "fresh-vault");
  const pluginDir = path.join(vaultRoot, ".obsidian", "plugins", packageName);
  await mkdir(pluginDir, { recursive: true });
  await extractZip(zipPath, pluginDir);
  await validateInstall(pluginDir, "fresh");

  const installedMainHash = await sha256(path.join(pluginDir, "main.js"));
  record(
    "fresh-main-hash",
    installedMainHash === hashes.packageMain ? "pass" : "fail",
    `installed=${installedMainHash}, package=${hashes.packageMain}.`
  );

  const devFiles = await findForbiddenInstallFiles(pluginDir);
  record(
    "fresh-no-dev-materials",
    devFiles.length === 0 ? "pass" : "fail",
    devFiles.length === 0 ? "No dev materials found in installed plugin." : `Forbidden entries: ${devFiles.join(", ")}.`
  );

  const extractedFiles = await listFiles(extractedZip);
  record(
    "fresh-file-count",
    extractedFiles.length > 0 ? "pass" : "fail",
    `Package exposes ${extractedFiles.length} install files.`
  );
}

async function simulateUpgradeInstall(root) {
  const vaultRoot = path.join(root, "upgrade-vault");
  const pluginDir = path.join(vaultRoot, ".obsidian", "plugins", packageName);
  const privateData = path.join(pluginDir, ".atom", "index-snapshots", "atom-index-manifest.json");
  await mkdir(path.dirname(privateData), { recursive: true });
  await writeFile(path.join(pluginDir, "manifest.json"), JSON.stringify({ id: packageName, name: packageName, version: "0.0.0-old" }), "utf8");
  await writeFile(path.join(pluginDir, "package.json"), JSON.stringify({ name: packageName, version: "0.0.0-old" }), "utf8");
  await writeFile(path.join(pluginDir, "main.js"), "console.log('old atom');\n", "utf8");
  await writeFile(path.join(pluginDir, "styles.css"), ".old { display: block; }\n", "utf8");
  await writeFile(privateData, JSON.stringify({ pluginVersion: "0.0.0-old", files: [] }), "utf8");

  await extractZip(zipPath, pluginDir);
  await validateInstall(pluginDir, "upgrade");

  const preserved = JSON.parse(await readFile(privateData, "utf8"));
  record(
    "upgrade-private-data-preserved",
    preserved.pluginVersion === "0.0.0-old" ? "pass" : "fail",
    `private snapshot pluginVersion=${String(preserved.pluginVersion)}.`
  );
}

async function validateInstall(pluginDir, mode) {
  for (const file of requiredFiles) {
    const fullPath = path.join(pluginDir, file);
    try {
      const info = await stat(fullPath);
      record(`${mode}-${file}:present`, info.isFile() && info.size > 0 ? "pass" : "fail", `${file} size is ${info.size} bytes.`);
    } catch (error) {
      record(`${mode}-${file}:present`, "fail", `${file} is missing.`);
    }
  }

  const manifest = JSON.parse(await readFile(path.join(pluginDir, "manifest.json"), "utf8"));
  const installedPackage = JSON.parse(await readFile(path.join(pluginDir, "package.json"), "utf8"));
  const versionPass = manifest.version === expectedVersion && installedPackage.version === expectedVersion;
  record(
    `${mode}-version-match`,
    versionPass ? "pass" : "fail",
    `manifest=${String(manifest.version)}, package=${String(installedPackage.version)}, expected=${expectedVersion}.`
  );
  record(
    `${mode}-manifest-id`,
    manifest.id === packageName ? "pass" : "fail",
    `manifest.id=${String(manifest.id)}, expected=${packageName}.`
  );

  const mainSource = await readFile(path.join(pluginDir, "main.js"), "utf8");
  record(
    `${mode}-main-bundle-version`,
    mainSource.includes(expectedVersion) ? "pass" : "fail",
    mainSource.includes(expectedVersion)
      ? `main.js contains ${expectedVersion}.`
      : `main.js does not contain expected runtime version ${expectedVersion}.`
  );
}

async function findForbiddenInstallFiles(pluginDir) {
  const forbidden = [];
  for (const file of await listFiles(pluginDir)) {
    const normalized = normalizePath(file);
    if (
      normalized.startsWith("src/")
      || normalized.startsWith("tests/")
      || normalized.startsWith("scripts/")
      || normalized.startsWith("docs/")
      || normalized.startsWith("reports/")
      || normalized.startsWith("node_modules/")
      || normalized === "package-lock.json"
      || normalized === "tsconfig.json"
      || normalized === "esbuild.config.mjs"
    ) {
      forbidden.push(normalized);
    }
  }
  return forbidden;
}

async function listFiles(root, base = root) {
  const { readdir } = await import("node:fs/promises");
  const entries = [];
  for (const dirent of await readdir(root, { withFileTypes: true })) {
    const absolutePath = path.join(root, dirent.name);
    const relativePath = normalizePath(path.relative(base, absolutePath));
    if (dirent.isDirectory()) entries.push(...await listFiles(absolutePath, base));
    else if (dirent.isFile()) entries.push(relativePath);
  }
  return entries.sort((a, b) => a.localeCompare(b));
}

async function extractZip(source, destination) {
  if (process.platform === "win32") {
    execFileSync("C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", [
      "-NoProfile",
      "-Command",
      `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Expand-Archive -LiteralPath ${psQuote(source)} -DestinationPath ${psQuote(destination)} -Force`
    ], { stdio: "pipe" });
    return;
  }
  execFileSync("unzip", ["-q", source, "-d", destination], { stdio: "pipe" });
}

async function sha256(file) {
  const bytes = await readFile(file);
  return createHash("sha256").update(bytes).digest("hex").toUpperCase();
}

function record(id, status, detail) {
  checks.push({ id, status, detail });
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin Install Simulation Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Zip: \`${report.zipPath}\``,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.failed} fail`,
    "",
    "| Status | Check | Detail |",
    "|---|---|---|"
  ];
  for (const check of report.checks) lines.push(`| ${check.status} | ${check.id} | ${check.detail} |`);
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function parseArgs(argv) {
  const result = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--zip") result.zip = argv[++index];
    else if (arg === "--expected-version") result.expectedVersion = argv[++index];
    else if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--strict") result.strict = true;
  }
  return result;
}

function normalizePath(value) {
  return value.replace(/\\/g, "/");
}

function relative(value) {
  return normalizePath(path.relative(pluginRoot, value));
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}
