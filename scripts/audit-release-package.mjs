import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const expectedVersion = args.expectedVersion ?? packageJson.version;
const packageName = packageJson.name ?? "atom";
const zipPath = path.resolve(args.zip ?? path.join(pluginRoot, "dist", `${packageName}-${expectedVersion}.zip`));
const generatedAt = new Date().toISOString();
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", `plugin-release-package-${expectedVersion}.json`));
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", `plugin-release-package-${expectedVersion}.md`));
const requiredFiles = ["manifest.json", "main.js", "styles.css", "package.json"];
const forbiddenPrefixes = ["reports/", "tests/", "docs/", "src/", "scripts/", "node_modules/", ".git/"];
const forbiddenRootFiles = new Set([
  "package-lock.json",
  "tsconfig.json",
  "esbuild.config.mjs",
  "README.md"
]);

const checks = [];
let entries = [];
let files = [];
let hashes = {};
let manifest = null;
let packagedPackageJson = null;
let zipInfo = null;
let tempDir = null;
const workspaceVersions = {
  package: String(packageJson.version ?? ""),
  manifest: null,
  core: null,
  changelog: false
};

try {
  zipInfo = await stat(zipPath);
  record("zip-exists", "pass", `Found ${relative(zipPath)} (${zipInfo.size} bytes).`);
  hashes.zip = await sha256(zipPath);

  tempDir = await mkdtemp(path.join(os.tmpdir(), "atom-release-package-"));
  await extractZip(zipPath, tempDir);
  entries = await listEntries(tempDir);
  files = entries.filter((entry) => entry.kind === "file").map((entry) => entry.path);

  await runContentChecks(tempDir);
} catch (error) {
  record("zip-readable", "fail", error instanceof Error ? error.message : String(error));
} finally {
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
}

await runWorkspaceChecks();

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
  zipBytes: zipInfo?.size ?? null,
  hashes,
  workspaceVersions,
  summary,
  checks,
  files
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0 && args.strict) {
  console.error(`Release package audit failed: ${summary.failed}/${summary.total} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`Release package audit passed: ${summary.passed}/${summary.total} checks passed`);
}

async function runContentChecks(root) {
  const fileSet = new Set(files);
  const missing = requiredFiles.filter((file) => !fileSet.has(file));
  record(
    "required-files",
    missing.length === 0 ? "pass" : "fail",
    missing.length === 0 ? `Required files present: ${requiredFiles.join(", ")}.` : `Missing required files: ${missing.join(", ")}.`
  );

  for (const file of requiredFiles) {
    if (!fileSet.has(file)) continue;
    const fullPath = path.join(root, file);
    const info = await stat(fullPath);
    record(`${file}:non-empty`, info.size > 0 ? "pass" : "fail", `${file} size is ${info.size} bytes.`);
    hashes[file] = await sha256(fullPath);
  }

  manifest = fileSet.has("manifest.json")
    ? JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"))
    : null;
  packagedPackageJson = fileSet.has("package.json")
    ? JSON.parse(await readFile(path.join(root, "package.json"), "utf8"))
    : null;

  const manifestVersion = manifest?.version;
  const packageVersion = packagedPackageJson?.version;
  const versionPass = manifestVersion === expectedVersion && packageVersion === expectedVersion;
  record(
    "version-match",
    versionPass ? "pass" : "fail",
    `manifest=${String(manifestVersion)}, package=${String(packageVersion)}, expected=${expectedVersion}.`
  );

  if (fileSet.has("main.js")) {
    const mainSource = await readFile(path.join(root, "main.js"), "utf8");
    record(
      "main-bundle-version",
      mainSource.includes(expectedVersion) ? "pass" : "fail",
      mainSource.includes(expectedVersion)
        ? `main.js contains ${expectedVersion}.`
        : `main.js does not contain expected runtime version ${expectedVersion}.`
    );
  }

  const manifestId = manifest?.id;
  record(
    "manifest-id",
    manifestId === packageName ? "pass" : "fail",
    `manifest.id=${String(manifestId)}, expected=${packageName}.`
  );

  const forbidden = files.filter((file) => isForbidden(file));
  record(
    "no-dev-materials",
    forbidden.length === 0 ? "pass" : "fail",
    forbidden.length === 0
      ? "No top-level reports/tests/docs/src/scripts/node_modules or root build config files found."
      : `Forbidden release entries: ${forbidden.join(", ")}.`
  );

  const appFiles = files.filter((file) => file.startsWith("apps/"));
  record(
    "app-package-assets",
    appFiles.length > 0 ? "pass" : "fail",
    appFiles.length > 0
      ? `Found ${appFiles.length} app package files under apps/.`
      : "No app package assets found under apps/."
  );
}

async function runWorkspaceChecks() {
  try {
    const workspaceManifest = JSON.parse(await readFile(path.join(pluginRoot, "manifest.json"), "utf8"));
    workspaceVersions.manifest = String(workspaceManifest.version ?? "");
  } catch (error) {
    workspaceVersions.manifest = null;
  }

  try {
    const versionSource = await readFile(path.join(pluginRoot, "src", "core", "version.ts"), "utf8");
    workspaceVersions.core = versionSource.match(/PLUGIN_VERSION\s*=\s*["']([^"']+)["']/)?.[1] ?? null;
  } catch (error) {
    workspaceVersions.core = null;
  }

  try {
    const changelog = await readFile(path.join(pluginRoot, "CHANGELOG.md"), "utf8");
    workspaceVersions.changelog = new RegExp(`^##\\s+${escapeRegExp(expectedVersion)}(?:\\s|$)`, "m").test(changelog);
  } catch (error) {
    workspaceVersions.changelog = false;
  }

  const workspaceVersionPass = workspaceVersions.package === expectedVersion
    && workspaceVersions.manifest === expectedVersion
    && workspaceVersions.core === expectedVersion;
  record(
    "workspace-version-match",
    workspaceVersionPass ? "pass" : "fail",
    `package=${workspaceVersions.package}, manifest=${String(workspaceVersions.manifest)}, core=${String(workspaceVersions.core)}, expected=${expectedVersion}.`
  );
  record(
    "changelog-entry",
    workspaceVersions.changelog ? "pass" : "fail",
    workspaceVersions.changelog
      ? `CHANGELOG.md contains a ${expectedVersion} entry.`
      : `CHANGELOG.md is missing a ${expectedVersion} entry.`
  );
}

function isForbidden(file) {
  const normalized = normalizePath(file);
  if (forbiddenRootFiles.has(normalized)) return true;
  return forbiddenPrefixes.some((prefix) => normalized.startsWith(prefix));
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

async function listEntries(root, base = root) {
  const entries = [];
  for (const dirent of await readdir(root, { withFileTypes: true })) {
    const absolutePath = path.join(root, dirent.name);
    const relativePath = normalizePath(path.relative(base, absolutePath));
    if (dirent.isDirectory()) {
      entries.push({ path: `${relativePath}/`, kind: "directory" });
      entries.push(...await listEntries(absolutePath, base));
    } else if (dirent.isFile()) {
      entries.push({ path: relativePath, kind: "file" });
    }
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path));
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
    "# Plugin Release Package Audit",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Zip: \`${report.zipPath}\``,
    `- Zip size: ${formatBytes(report.zipBytes)}`,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.failed} fail`,
    "",
    "| Status | Check | Detail |",
    "|---|---|---|"
  ];
  for (const check of report.checks) {
    lines.push(`| ${check.status} | ${check.id} | ${check.detail} |`);
  }
  lines.push("", "## File Count", "", `- Files: ${report.files.length}`, "");
  return `${lines.join("\n")}\n`;
}

function formatBytes(value) {
  if (value === null || value === undefined) return "missing";
  return `${value} (${(value / 1024).toFixed(1)} KiB)`;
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

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
