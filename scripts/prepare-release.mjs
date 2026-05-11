import { copyFile, mkdir, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const distDir = path.join(root, "dist", "lifeos-indexeddb-runtime");
const requiredFiles = ["manifest.json", "main.js", "styles.css"];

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

console.log(`Prepared release package: ${path.relative(root, distDir)}`);
console.log(requiredFiles.map((file) => `- ${file}`).join("\n"));

