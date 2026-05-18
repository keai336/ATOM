import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const pkg = JSON.parse(await readText(path.join(root, "package.json")));
const distRoot = path.join(root, "dist");
const sourceDir = path.join(distRoot, `${pkg.name}-source`);

const entries = [
  "src",
  "docs",
  "scripts",
  "tests",
  "README.md",
  "CHANGELOG.md",
  "package.json",
  "package-lock.json",
  "manifest.json",
  "tsconfig.json",
  "esbuild.config.mjs",
  "styles.css"
];

await rm(sourceDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });

for (const entry of entries) {
  const source = path.join(root, entry);
  if (!existsSync(source)) continue;
  await cp(source, path.join(sourceDir, entry), {
    recursive: true,
    filter: (candidate) => !shouldSkip(candidate)
  });
}

await writeFile(path.join(sourceDir, "SOURCE_RELEASE.md"), sourceReleaseReadme(pkg), "utf8");

console.log(`Prepared source release package: ${path.relative(root, sourceDir)}`);
console.log(entries.filter((entry) => existsSync(path.join(root, entry))).map((entry) => `- ${entry}`).join("\n"));

async function readText(file) {
  const { readFile } = await import("node:fs/promises");
  return readFile(file, "utf8");
}

function shouldSkip(candidate) {
  const normalized = path.relative(root, candidate).replace(/\\/g, "/");
  return normalized.includes("/node_modules/")
    || normalized.includes("/dist/")
    || normalized.includes("/.git/")
    || normalized.endsWith(".tsbuildinfo");
}

function sourceReleaseReadme(pkg) {
  return `# ${pkg.name} source release

Version: ${pkg.version}

This package contains the source-level release assets for review, rebuild, and test reproduction.

## Contents

- \`src/\`: plugin runtime, app packages, contracts, views, and source adapters.
- \`docs/\`: user, developer, architecture, maintenance, and app documentation.
- \`tests/\`: Node test suite.
- \`scripts/\`: build, release, audit, and export utilities.
- Root package/config files required for rebuild.

## Rebuild

\`\`\`bash
npm install
npm run build
npm test
npm run release:prepare
\`\`\`
`;
}
