import { copyFile, cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const packageName = readPackageName();
const distDir = path.join(root, "dist", packageName);
const zipPath = path.join(root, "dist", `${packageName}-${readPackageVersion()}.zip`);
const requiredFiles = ["manifest.json", "main.js", "styles.css"];
const optionalFiles = ["package.json"];
const appsSourceDir = path.join(root, "src", "apps");
const appsDistDir = path.join(distDir, "apps");

for (const file of requiredFiles) {
  const fullPath = path.join(root, file);
  if (!existsSync(fullPath)) throw new Error(`Missing release file: ${file}`);
  const info = await stat(fullPath);
  if (!info.isFile() || info.size <= 0) throw new Error(`Invalid release file: ${file}`);
}

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

for (const file of requiredFiles) {
  await copyFile(path.join(root, file), path.join(distDir, file));
}

for (const file of optionalFiles) {
  const fullPath = path.join(root, file);
  if (existsSync(fullPath)) await copyFile(fullPath, path.join(distDir, file));
}

const copiedAppDirs = [];
if (existsSync(appsSourceDir)) {
  await mkdir(appsDistDir, { recursive: true });
  const entries = await readdir(appsSourceDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const source = path.join(appsSourceDir, entry.name);
    const target = path.join(appsDistDir, entry.name);
    await cp(source, target, {
      recursive: true,
      filter: (candidate) => !shouldSkipAppFile(candidate)
    });
    copiedAppDirs.push(`apps/${entry.name}`);
  }
}

if (existsSync(zipPath)) {
  await rm(zipPath, { force: true });
}
await createZip(distDir, zipPath);

console.log(`Prepared release package: ${path.relative(root, distDir)}`);
console.log([...requiredFiles, ...optionalFiles.filter((file) => existsSync(path.join(root, file))), ...copiedAppDirs].map((file) => `- ${file}`).join("\n"));
console.log(`- ${path.relative(root, zipPath)}`);

function shouldSkipAppFile(candidate) {
  const normalized = path.relative(root, candidate).replace(/\\/g, "/");
  return normalized.includes("/node_modules/")
    || normalized.includes("/dist/")
    || normalized.includes("/.git/")
    || normalized.endsWith(".tsbuildinfo");
}

function readPackageVersion() {
  const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  return String(packageJson.version ?? "0.0.0").trim();
}

function readPackageName() {
  const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  return String(packageJson.name ?? "package").trim() || "package";
}

async function createZip(sourceDir, destinationPath) {
  if (process.platform === "win32") {
    execFileSync("C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", [
      "-NoProfile",
      "-Command",
      `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Compress-Archive -Path "${sourceDir}\\*" -DestinationPath "${destinationPath}" -Force`
    ], {
      cwd: root,
      stdio: "inherit"
    });
    return;
  }
  execFileSync("zip", ["-r", destinationPath, "."], {
    cwd: sourceDir,
    stdio: "inherit"
  });
}
