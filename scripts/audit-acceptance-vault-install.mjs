import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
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
const acceptanceVault = path.resolve(args.vault ?? path.join(pluginRoot, "..", "Plugin-Acceptance-Vault"));
const pluginDir = path.join(acceptanceVault, ".obsidian", "plugins", packageName);
const zipPath = path.resolve(args.zip ?? path.join(pluginRoot, "dist", `${packageName}-${expectedVersion}.zip`));
const jsonOut = path.resolve(args.json ?? path.join(pluginRoot, "reports", `plugin-acceptance-vault-install-${expectedVersion}.json`));
const mdOut = path.resolve(args.md ?? path.join(pluginRoot, "reports", `plugin-acceptance-vault-install-${expectedVersion}.md`));
const generatedAt = new Date().toISOString();
const requiredFiles = ["manifest.json", "main.js", "styles.css", "package.json"];

const checks = [];
const hashes = {};
let tempRoot = null;
let previousVersion = null;
let packageFiles = [];
let installedFiles = [];

try {
  assertTargetInsideVault();
  const zipInfo = await stat(zipPath);
  record("zip-exists", "pass", `Found ${relativeToPlugin(zipPath)} (${zipInfo.size} bytes).`);
  hashes.zip = await sha256(zipPath);

  tempRoot = await mkdtemp(path.join(os.tmpdir(), "atom-acceptance-install-"));
  const extractedZip = path.join(tempRoot, "zip");
  await mkdir(extractedZip, { recursive: true });
  await extractZip(zipPath, extractedZip);
  packageFiles = await listFiles(extractedZip);
  hashes.packageMain = await sha256(path.join(extractedZip, "main.js"));

  previousVersion = await readInstalledVersion(pluginDir);
  record("previous-version", "pass", `Previous installed version: ${previousVersion ?? "none"}.`);

  await mkdir(pluginDir, { recursive: true });
  await extractZip(zipPath, pluginDir);
  installedFiles = await listFiles(pluginDir, pluginDir, { ignorePrivateData: true });
  await validateInstalledPlugin();
} catch (error) {
  record("acceptance-install", "fail", error instanceof Error ? error.message : String(error));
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
  acceptanceVault,
  pluginDir,
  zipPath: relativeToPlugin(zipPath),
  previousVersion,
  hashes,
  summary,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0 && args.strict) {
  console.error(`Acceptance vault install failed: ${summary.failed}/${summary.total} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`Acceptance vault install passed: ${summary.passed}/${summary.total} checks passed`);
}

async function validateInstalledPlugin() {
  for (const file of requiredFiles) {
    const fullPath = path.join(pluginDir, file);
    try {
      const info = await stat(fullPath);
      record(`${file}:present`, info.isFile() && info.size > 0 ? "pass" : "fail", `${file} size is ${info.size} bytes.`);
    } catch (error) {
      record(`${file}:present`, "fail", `${file} is missing.`);
    }
  }

  const manifest = JSON.parse(await readFile(path.join(pluginDir, "manifest.json"), "utf8"));
  const installedPackage = JSON.parse(await readFile(path.join(pluginDir, "package.json"), "utf8"));
  record(
    "version-match",
    manifest.version === expectedVersion && installedPackage.version === expectedVersion ? "pass" : "fail",
    `manifest=${String(manifest.version)}, package=${String(installedPackage.version)}, expected=${expectedVersion}.`
  );
  record(
    "manifest-id",
    manifest.id === packageName ? "pass" : "fail",
    `manifest.id=${String(manifest.id)}, expected=${packageName}.`
  );

  const mainSource = await readFile(path.join(pluginDir, "main.js"), "utf8");
  record(
    "main-bundle-version",
    mainSource.includes(expectedVersion) ? "pass" : "fail",
    mainSource.includes(expectedVersion)
      ? `main.js contains ${expectedVersion}.`
      : `main.js does not contain expected runtime version ${expectedVersion}.`
  );

  const installedMainHash = await sha256(path.join(pluginDir, "main.js"));
  record(
    "main-hash-match",
    installedMainHash === hashes.packageMain ? "pass" : "fail",
    `installed=${installedMainHash}, package=${hashes.packageMain}.`
  );

  const packageSet = new Set(packageFiles);
  const missing = packageFiles.filter((file) => !installedFiles.includes(file));
  const extra = installedFiles.filter((file) => !packageSet.has(file));
  record(
    "package-files-present",
    missing.length === 0 ? "pass" : "fail",
    missing.length === 0 ? `All ${packageFiles.length} package files are present.` : `Missing package files: ${missing.join(", ")}.`
  );
  record(
    "no-extra-install-files",
    extra.length === 0 ? "pass" : "fail",
    extra.length === 0
      ? "No zip-external install files found outside private .atom data."
      : `Zip-external install files: ${extra.slice(0, 20).join(", ")}${extra.length > 20 ? `, ... +${extra.length - 20}` : ""}.`
  );
}

async function readInstalledVersion(targetDir) {
  try {
    const manifest = JSON.parse(await readFile(path.join(targetDir, "manifest.json"), "utf8"));
    return String(manifest.version ?? "");
  } catch (error) {
    return null;
  }
}

function assertTargetInsideVault() {
  const relative = normalizePath(path.relative(acceptanceVault, pluginDir));
  if (relative.startsWith("..") || path.isAbsolute(relative) || relative !== `.obsidian/plugins/${packageName}`) {
    throw new Error(`Refusing to install outside the expected acceptance vault plugin directory: ${pluginDir}`);
  }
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

async function listFiles(root, base = root, options = {}) {
  const entries = [];
  for (const dirent of await readdir(root, { withFileTypes: true })) {
    if (options.ignorePrivateData && dirent.name === ".atom") continue;
    const absolutePath = path.join(root, dirent.name);
    const relativePath = normalizePath(path.relative(base, absolutePath));
    if (dirent.isDirectory()) entries.push(...await listFiles(absolutePath, base, options));
    else if (dirent.isFile()) entries.push(relativePath);
  }
  return entries.sort((a, b) => a.localeCompare(b));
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
    "# Plugin Acceptance Vault Install Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Acceptance vault: \`${normalizePath(report.acceptanceVault)}\``,
    `- Plugin directory: \`${normalizePath(report.pluginDir)}\``,
    `- Zip: \`${report.zipPath}\``,
    `- Previous version: ${report.previousVersion ?? "none"}`,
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
    else if (arg === "--vault") result.vault = argv[++index];
    else if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--strict") result.strict = true;
  }
  return result;
}

function normalizePath(value) {
  return value.replace(/\\/g, "/");
}

function relativeToPlugin(value) {
  return normalizePath(path.relative(pluginRoot, value));
}

function psQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}
