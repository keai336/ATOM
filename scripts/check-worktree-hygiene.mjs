import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");

const requiredIgnoreEntries = [
  "node_modules/",
  "dist/",
  "coverage/",
  ".codegraph/",
  "*.log",
  ".DS_Store"
];

const forbiddenTrackedRules = [
  { id: "node_modules", test: (file) => file === "node_modules" || file.startsWith("node_modules/") },
  { id: "dist", test: (file) => file === "dist" || file.startsWith("dist/") },
  { id: "website-dist", test: (file) => file === "website/dist" || file.startsWith("website/dist/") },
  { id: "coverage", test: (file) => file === "coverage" || file.startsWith("coverage/") },
  { id: "codegraph", test: (file) => file === ".codegraph" || file.startsWith(".codegraph/") },
  { id: "logs", test: (file) => file.endsWith(".log") },
  { id: "ds-store", test: (file) => file === ".DS_Store" || file.endsWith("/.DS_Store") },
  { id: "root-release-zip", test: (file) => /^[^/]+\.zip$/i.test(file) }
];

const requiredAttributeEntries = [
  "* text=auto eol=lf",
  "*.ps1 text eol=crlf",
  "*.cmd text eol=crlf",
  "*.zip binary",
  "*.png binary"
];

const checks = [];

const trackedFiles = listTrackedFiles();
const gitignore = readConfigLines(".gitignore");
const gitattributes = readConfigLines(".gitattributes");

for (const entry of requiredIgnoreEntries) {
  record(
    `ignore:${entry}`,
    gitignore.includes(entry),
    gitignore.includes(entry) ? `.gitignore contains ${entry}` : `.gitignore is missing ${entry}`
  );
}

for (const rule of forbiddenTrackedRules) {
  const matches = trackedFiles.filter(rule.test);
  record(
    `tracked:${rule.id}`,
    matches.length === 0,
    matches.length === 0 ? `No tracked ${rule.id} artifacts.` : `Tracked ${rule.id} artifacts: ${matches.join(", ")}`
  );
}

for (const entry of requiredAttributeEntries) {
  record(
    `attributes:${entry}`,
    gitattributes.includes(entry),
    gitattributes.includes(entry) ? `.gitattributes contains ${entry}` : `.gitattributes is missing ${entry}`
  );
}

const failed = checks.filter((check) => check.status === "fail");

for (const check of checks) {
  const prefix = check.status === "pass" ? "pass" : "fail";
  console.log(`${prefix} ${check.id}: ${check.detail}`);
}

if (failed.length > 0) {
  console.error(`Worktree hygiene check failed: ${failed.length}/${checks.length} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`Worktree hygiene check passed: ${checks.length}/${checks.length} checks passed`);
}

function listTrackedFiles() {
  const output = execFileSync("git", ["ls-files", "-z"], {
    cwd: pluginRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });
  return output.split("\0").filter(Boolean).map((file) => file.replace(/\\/g, "/"));
}

function readConfigLines(fileName) {
  const filePath = path.join(pluginRoot, fileName);
  if (!existsSync(filePath)) return [];
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

function record(id, passed, detail) {
  checks.push({ id, status: passed ? "pass" : "fail", detail });
}
