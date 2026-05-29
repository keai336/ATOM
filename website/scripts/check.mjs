import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { currentArtifact, currentPluginVersion, gates, pages, requiredSlugs, screenshots } from "../src/site-content.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const websiteRoot = path.resolve(scriptDir, "..");
const pluginRoot = path.resolve(websiteRoot, "..");
const failures = [];

const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const manifestJson = JSON.parse(await readFile(path.join(pluginRoot, "manifest.json"), "utf8"));
const packageLock = JSON.parse(await readFile(path.join(pluginRoot, "package-lock.json"), "utf8"));
const versionSource = await readFile(path.join(pluginRoot, "src", "core", "version.ts"), "utf8");
const version = packageJson.version;
const coreVersion = versionSource.match(/PLUGIN_VERSION\s*=\s*"([^"]+)"/)?.[1];
const currentLine = await readFile(path.join(pluginRoot, "reports", "current-line-evidence-index-2026-05-26.zh.md"), "utf8");

check(/^1\.3\.0-rc\.\d+$/.test(version), `website must point at the active 1.3 RC line; got ${version}`);
check(currentPluginVersion === version, `website content version must match package version; content=${currentPluginVersion}, package=${version}`);
check(currentArtifact === `dist/atom-${version}.zip`, `website artifact path must derive from active plugin version; got ${currentArtifact}`);
check(manifestJson.version === version, "manifest version must match package version");
check(packageLock.version === version, "package-lock root version must match package version");
check(packageLock.packages?.[""]?.version === version, "package-lock package version must match package version");
check(coreVersion === version, "src/core/version.ts must match package version");
check(currentLine.includes(`atom@${version}`), "current-line evidence must mention the active plugin version");
check(/\|\s*Source\/artifact status\s*\|[^|]*plugin runtime source = artifact/i.test(currentLine), "current-line evidence must keep plugin runtime source/artifact status explicit");
check(/\|\s*Source\/artifact status\s*\|[^|]*website docs\/site source ahead/i.test(currentLine), "current-line evidence must distinguish website source from the plugin artifact");

const slugs = new Set(pages.map((page) => page.slug));
for (const slug of requiredSlugs) {
  check(slugs.has(slug), `missing required website page: ${slug}`);
}
check(slugs.size === pages.length, "page slugs must be unique");

const atomStoryPages = pages.filter((page) => page.sections?.some((section) => section.type === "atom-story"));
check(atomStoryPages.length >= 2, "home and story pages must include the interactive atom story");
check(existsSync(path.join(websiteRoot, "public", "assets", "atom-story.js")), "missing atom story interaction script");
check(existsSync(path.join(websiteRoot, "scripts", "render-sanitized-screenshots.mjs")), "missing sanitized screenshot renderer");
const homePage = pages.find((page) => page.slug === "home");
const conceptsPage = pages.find((page) => page.slug === "concepts");
const architecturePage = pages.find((page) => page.slug === "architecture");
const installPage = pages.find((page) => page.slug === "install");
const trustPage = pages.find((page) => page.slug === "trust");
const docsPage = pages.find((page) => page.slug === "docs");
const developersPage = pages.find((page) => page.slug === "developers");
const workflowsPage = pages.find((page) => page.slug === "workflows");
const prismPage = pages.find((page) => page.slug === "prism");
const roadmapPage = pages.find((page) => page.slug === "roadmap");
check(installPage?.sections?.some((section) => section.type === "download-card"), "install page must expose the release download card");
check(homePage?.sections?.some((section) => section.type === "learning-paths"), "home page must expose the three primary learning paths");
check(homePage?.sections?.some((section) => section.type === "story-flow" && section.title === "从记录到证据"), "home page must expose the human architecture flow");
check(conceptsPage?.sections?.some((section) => section.title === "和 Obsidian 生态的关系"), "concepts page must explain the Obsidian ecosystem positioning");
check(architecturePage?.sections?.some((section) => section.title === "人话版架构"), "architecture page must include the human-readable architecture");
check(architecturePage?.sections?.some((section) => section.title === "技术版运行链路"), "architecture page must include the technical architecture");
check(trustPage?.sections?.some((section) => section.type === "trust-dashboard"), "trust page must expose a trust dashboard");
check(trustPage?.sections?.some((section) => section.type === "download-card"), "trust page must expose artifact verification details");
check(trustPage?.sections?.some((section) => section.title === "Warning 意味着什么"), "trust page must explain warnings in plain language");
check(trustPage?.sections?.some((section) => section.title === "回滚路径"), "trust page must explain rollback path");
check(docsPage?.sections?.some((section) => section.type === "learning-paths"), "docs page must expose role-based learning paths");
check(developersPage?.sections?.some((section) => section.type === "steps"), "developers page must expose an extension authoring path");
check(workflowsPage?.sections?.some((section) => section.type === "recipe-grid"), "workflows page must expose copyable recipes");
check(prismPage?.sections?.some((section) => section.type === "recipe-grid"), "prism page must expose copyable Prism block recipes");
check(roadmapPage?.sections?.some((section) => section.title === "Final 前条件"), "roadmap page must expose final readiness conditions");

const rootPackageScripts = packageJson.scripts ?? {};
for (const script of ["website:build", "website:check", "website:smoke"]) {
  check(typeof rootPackageScripts[script] === "string", `missing root script ${script}`);
}

for (const shot of screenshots) {
  check(Boolean(shot.alt && shot.title && shot.caption), `screenshot ${shot.id} needs alt/title/caption`);
  check(existsSync(path.join(websiteRoot, "public", shot.src)), `missing screenshot asset ${shot.src}`);
}

const totalAssetBytes = screenshots
  .map((shot) => path.join(websiteRoot, "public", shot.src))
  .filter((file) => existsSync(file))
  .map((file) => requireSize(file))
  .reduce((sum, size) => sum + size, 0);
check(totalAssetBytes <= 900 * 1024, `homepage screenshot budget exceeded: ${totalAssetBytes} bytes`);

const joinedContent = JSON.stringify({ pages, gates, screenshots });
check(!/google-analytics|gtag|plausible|segment/i.test(joinedContent), "website must not add analytics copy or code");
check(!/v1\.0\.0 final[^，。]*已/.test(joinedContent), "website must not claim v1.0.0 final is shipped");
check(joinedContent.includes(version) && /release candidate/i.test(joinedContent), "website content must disclose the active RC status");
check(joinedContent.includes("[[样例钱包]]") && joinedContent.includes("BILL:2026-05-20"), "website story must use the sanitized parseable bill example");
check(joinedContent.includes("LIFE:30") && joinedContent.includes("30, 5"), "workflow recipes must include valid living-cost and event examples");
check(joinedContent.includes("type: prism") && joinedContent.includes("visual: heatmap") && joinedContent.includes("includeTags: 样例分类"), "Prism page must include a copyable heatmap block");
check(joinedContent.includes("三条路径") && joinedContent.includes("我想先用起来") && joinedContent.includes("我想开发扩展"), "home page must route users into the three M24 learning paths");
check(joinedContent.includes("写下记录") && joinedContent.includes("识别事实") && joinedContent.includes("证据解释"), "home page must explain the human architecture flow");
check(joinedContent.includes("Dataview") && joinedContent.includes("Tasks") && joinedContent.includes("手写 JS") && joinedContent.includes("普通 dashboard 插件"), "website must explain how atom relates to the Obsidian ecosystem");
check(joinedContent.includes("plugin runtime source = artifact") && joinedContent.includes("website source ahead"), "website content must distinguish plugin runtime source from website source");
check(joinedContent.includes("Bundle warning") && joinedContent.includes("Semantic boundary warning") && joinedContent.includes("不代表本次回归"), "trust content must explain warning meaning");
check(joinedContent.includes("回滚路径") && joinedContent.includes("停用当前插件") && joinedContent.includes("恢复旧目录"), "trust content must explain rollback steps");
check(joinedContent.includes("Final 前条件") && joinedContent.includes("真实 vault 长周期证据") && joinedContent.includes("Warning 口径收敛"), "roadmap content must explain final readiness conditions");
check(!/中国银行|华鼎|#装修 BILL|BILL 2026-05-20|- 120\s*\[\[/i.test(joinedContent), "website must not keep the old unsanitized or unparsable bill example");
check(joinedContent.includes("atom-script 是 trusted-local"), "website must disclose atom-script trusted-local boundary");
check(joinedContent.includes("IndexedDB 不是源数据"), "website must explain IndexedDB is not the source of truth");
check(joinedContent.includes("脱敏演示数据"), "website screenshot captions must disclose sanitized demo data");
const screenshotRenderer = await readFile(path.join(websiteRoot, "scripts", "render-sanitized-screenshots.mjs"), "utf8");
check(!/中国银行|华鼎|京东|支付宝|微信|邮政银行|抖音|美团|0991/i.test(screenshotRenderer), "sanitized screenshot renderer must not include real institution/platform/account labels");
const artifactPath = path.join(pluginRoot, "dist", `atom-${version}.zip`);
check(existsSync(artifactPath), `release artifact must exist for install page: ${artifactPath}`);
for (const docPath of collectDocumentPaths()) {
  check(existsSync(path.resolve(pluginRoot, docPath)), `website document source must exist: ${docPath}`);
}

if (failures.length) {
  console.error("Website check failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Website check passed: ${pages.length} pages, ${screenshots.length} screenshots, plugin ${version}`);
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

function requireSize(filePath) {
  return existsSync(filePath) ? Number.parseInt(String(statSync(filePath).size), 10) : 0;
}

function collectDocumentPaths() {
  const paths = [];
  for (const page of pages) {
    for (const section of page.sections ?? []) {
      if (section.type !== "document-list") continue;
      for (const item of section.items ?? []) {
        const clean = String(item).replace(/`/g, "");
        if (/^(docs|schemas|examples|reports|\.\.\/reports)\//.test(clean)) paths.push(clean);
      }
    }
  }
  return paths;
}
