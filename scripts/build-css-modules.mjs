import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { outputStylesheet, sortedSourceModules } from "./css-source-modules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const args = new Set(process.argv.slice(2));
const outputPath = path.join(pluginRoot, outputStylesheet);
const modules = sortedSourceModules();
const failures = [];

const content = modules.map((module) => {
  const sourcePath = path.join(pluginRoot, module.source);
  if (!existsSync(sourcePath)) {
    failures.push(`missing source module ${module.source}`);
    return "";
  }
  return readFileSync(sourcePath, "utf8");
}).join("\n");

if (failures.length) {
  for (const failure of failures) console.log(`fail ${failure}`);
  console.error(`CSS module build failed: ${failures.length} failures`);
  process.exit(1);
}

if (args.has("--check")) {
  const current = existsSync(outputPath) ? readFileSync(outputPath, "utf8") : "";
  if (current !== content) {
    console.error(`${outputStylesheet} is out of sync with styles-src modules`);
    process.exit(1);
  }
  console.log(`CSS module parity check passed: ${modules.length} modules -> ${outputStylesheet}`);
} else {
  writeFileSync(outputPath, content);
  console.log(`Built ${outputStylesheet} from ${modules.length} CSS source modules`);
}
