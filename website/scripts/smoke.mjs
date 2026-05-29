import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pages } from "../src/site-content.mjs";

const { chromium } = await import("playwright-core");
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const websiteRoot = path.resolve(scriptDir, "..");
const pluginRoot = path.resolve(websiteRoot, "..");
const outDir = path.join(websiteRoot, "dist");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const pluginVersion = packageJson.version;
const releaseArtifact = `dist/atom-${pluginVersion}.zip`;
const date = localDateKey();
const reportJson = path.join(pluginRoot, "reports", `website-official-smoke-${date}.json`);
const reportMd = path.join(pluginRoot, "reports", `website-official-smoke-${date}.md`);
const desktopPng = path.join(pluginRoot, "reports", `website-official-home-desktop-${date}.png`);
const mobilePng = path.join(pluginRoot, "reports", `website-official-home-mobile-${date}.png`);
const checks = [];

await staticChecks();
await browserChecks();
await writeReport();

const failed = checks.filter((check) => check.status === "fail");
if (failed.length) {
  console.error(`Website smoke failed: ${failed.length}/${checks.length} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`Website smoke passed: ${checks.length}/${checks.length} checks passed`);
  console.log(`Screenshots: ${toRepoPath(desktopPng)}, ${toRepoPath(mobilePng)}`);
}

async function staticChecks() {
  record("dist-present", existsSync(path.join(outDir, "index.html")), "website/dist/index.html exists");
  for (const page of pages) {
    const filePath = page.slug === "home" ? path.join(outDir, "index.html") : path.join(outDir, page.slug, "index.html");
    record(`page-${page.slug}`, existsSync(filePath), `${toRepoPath(filePath)} exists`);
    if (existsSync(filePath)) {
      const html = await readFile(filePath, "utf8");
      record(`page-${page.slug}-no-undefined`, !html.includes("undefined"), `${page.slug} has no undefined placeholders`);
      record(`page-${page.slug}-viewport`, html.includes('name="viewport"'), `${page.slug} declares viewport`);
      record(`page-${page.slug}-canonical`, html.includes('rel="canonical"'), `${page.slug} declares canonical`);
    }
  }
  const index = existsSync(path.join(outDir, "index.html")) ? await readFile(path.join(outDir, "index.html"), "utf8") : "";
  for (const href of ["./story/index.html", "./start/index.html", "./install/index.html", "./trust/index.html"]) {
    record(`home-link-${href}`, index.includes(`href="${href}"`), `home links to ${href}`);
  }
  for (const asset of [
    "assets/site.css",
    "assets/atom-story.js",
    "assets/site-data.json",
    "assets/screenshots/wallet-collection.png",
    "assets/screenshots/prism-builder.jpg",
    "assets/screenshots/prism-heatmap.jpg"
  ]) {
    record(`asset-${asset}`, existsSync(path.join(outDir, asset)), `${asset} exists`);
  }
}

async function browserChecks() {
  const executablePath = findBrowserExecutable();
  record("browser-executable", Boolean(executablePath), executablePath ? `using ${executablePath}` : "no Chromium-compatible browser found");
  if (!executablePath) return;

  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(pathToFileURL(path.join(outDir, "index.html")).href);
    await desktop.waitForLoadState("domcontentloaded");
    record("desktop-title", (await desktop.title()).includes("atom"), "desktop page title includes atom");
    record("desktop-hero", await desktop.locator("h1").first().textContent() === "atom", "desktop hero renders atom");
    const desktopText = await desktop.locator("body").innerText();
    record("desktop-version", desktopText.includes(pluginVersion), "desktop body includes current plugin version");
    record("desktop-three-paths", desktopText.includes("三条路径") && desktopText.includes("我想先用起来") && desktopText.includes("我想开发扩展"), "desktop home exposes the three M24 learning paths");
    record("desktop-human-architecture", desktopText.includes("从记录到证据") && desktopText.includes("写下记录") && desktopText.includes("证据解释"), "desktop home exposes the human architecture flow");
    record("desktop-no-horizontal-overflow", await noHorizontalOverflow(desktop), "desktop has no horizontal overflow");
    record("desktop-atom-story-present", await desktop.locator("[data-atom-story]").count() >= 1, "desktop home renders interactive atom story");
    record("desktop-atom-story-controls", await desktop.locator("[data-story-toggle]").count() >= 1 && desktopText.includes("跳过动画，直接看步骤"), "desktop atom story exposes pause and skip controls");
    await desktop.locator('[data-story-stage="bonds"]').first().click();
    record("desktop-atom-story-stage", await desktop.locator("[data-atom-story]").first().getAttribute("data-stage") === "bonds", "desktop atom story switches stages");
    record("desktop-atom-story-panel", (await desktop.locator("[data-story-panel='bonds']").first().innerText()).includes("钱包链接"), "desktop atom story shows selected stage explanation");
    record("desktop-atom-story-pauses-on-manual", await desktop.locator("[data-story-toggle]").first().getAttribute("aria-pressed") === "true", "desktop atom story pauses after manual stage selection");
    await desktop.locator("[data-story-toggle]").first().click();
    record("desktop-atom-story-resume", await desktop.locator("[data-story-toggle]").first().getAttribute("aria-pressed") === "false", "desktop atom story can resume after pausing");
    await loadLazyMedia(desktop);
    await desktop.screenshot({ path: desktopPng, fullPage: true });
    await desktop.close();

    const install = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await install.goto(pathToFileURL(path.join(outDir, "install", "index.html")).href);
    await install.waitForLoadState("domcontentloaded");
    const installText = await install.locator("body").innerText();
    record("install-download-card", installText.includes(releaseArtifact), "install page shows current release artifact");
    record("install-sha256", installText.includes("SHA-256") && /[a-f0-9]{64}/i.test(installText), "install page shows artifact SHA-256");
    record("install-target", installText.includes(".obsidian/plugins/atom"), "install page shows Obsidian plugin install target");
    await install.close();

    const trust = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await trust.goto(pathToFileURL(path.join(outDir, "trust", "index.html")).href);
    await trust.waitForLoadState("domcontentloaded");
    const trustText = await trust.locator("body").innerText();
    const normalizedTrustText = trustText.toLowerCase();
    record("trust-dashboard", trustText.includes("Trust Dashboard") && trustText.includes("Plugin runtime source") && trustText.includes("Website source"), "trust page exposes source-aware dashboard");
    record("trust-source-boundary", trustText.includes("Plugin runtime source = artifact") && trustText.includes("Website source ahead of artifact, no runtime bump"), "trust page distinguishes runtime artifact from website source");
    record("trust-warnings-visible", normalizedTrustText.includes("warnings") && normalizedTrustText.includes("warning") && normalizedTrustText.includes("not final"), "trust page keeps warnings and RC status visible");
    record("trust-warning-meaning", trustText.includes("Warning 意味着什么") && trustText.includes("Bundle warning") && trustText.includes("Semantic boundary warning"), "trust page explains warning meaning");
    record("trust-rollback-path", trustText.includes("回滚路径") && trustText.includes("停用当前插件") && trustText.includes("恢复旧目录"), "trust page explains rollback steps");
    record("trust-no-horizontal-overflow", await noHorizontalOverflow(trust), "trust desktop has no horizontal overflow");
    await trust.close();

    const docs = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await docs.goto(pathToFileURL(path.join(outDir, "docs", "index.html")).href);
    await docs.waitForLoadState("domcontentloaded");
    const docsText = await docs.locator("body").innerText();
    record("docs-learning-paths", docsText.includes("新用户") && docsText.includes("应用开发者") && docsText.includes("维护者"), "docs page exposes role-based learning paths");
    await docs.close();

    const concepts = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await concepts.goto(pathToFileURL(path.join(outDir, "concepts", "index.html")).href);
    await concepts.waitForLoadState("domcontentloaded");
    const conceptsText = await concepts.locator("body").innerText();
    record("concepts-ecosystem-positioning", conceptsText.includes("和 Obsidian 生态的关系") && conceptsText.includes("Dataview") && conceptsText.includes("Tasks") && conceptsText.includes("手写 JS"), "concepts page explains ecosystem positioning");
    await concepts.close();

    const architecture = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await architecture.goto(pathToFileURL(path.join(outDir, "architecture", "index.html")).href);
    await architecture.waitForLoadState("domcontentloaded");
    const architectureText = await architecture.locator("body").innerText();
    const normalizedArchitectureText = architectureText.toLowerCase();
    record("architecture-human-and-technical", architectureText.includes("人话版架构") && architectureText.includes("技术版运行链路"), "architecture page exposes human and technical architecture layers");
    record("architecture-glossary-flow", normalizedArchitectureText.includes("parser") && normalizedArchitectureText.includes("projection") && normalizedArchitectureText.includes("debug trace"), "architecture page explains first-use technical terms");
    await architecture.close();

    const workflows = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await workflows.goto(pathToFileURL(path.join(outDir, "workflows", "index.html")).href);
    await workflows.waitForLoadState("domcontentloaded");
    const workflowText = await workflows.locator("body").innerText();
    record("workflows-recipes", workflowText.includes("可复制场景样例") && workflowText.includes("示例订阅") && workflowText.includes("沟通复盘"), "workflows page exposes copyable scenario recipes");
    record("workflows-parseable-examples", workflowText.includes("BILL:2026-05-20; LIFE:30") && workflowText.includes("30, 5"), "workflows page uses parseable living-cost and event examples");
    record("workflows-no-horizontal-overflow", await noHorizontalOverflow(workflows), "workflows desktop has no horizontal overflow");
    await workflows.close();

    const prism = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await prism.goto(pathToFileURL(path.join(outDir, "prism", "index.html")).href);
    await prism.waitForLoadState("domcontentloaded");
    const prismText = await prism.locator("body").innerText();
    record("prism-recipes", prismText.includes("Prism block 配方") && prismText.includes("type: prism"), "prism page exposes copyable atom-view prism blocks");
    record("prism-heatmap-recipe", prismText.includes("includeTags: 样例分类") && prismText.includes("visual: heatmap") && prismText.includes("evidence: panel"), "prism page exposes a heatmap recipe with evidence");
    record("prism-no-horizontal-overflow", await noHorizontalOverflow(prism), "prism desktop has no horizontal overflow");
    await prism.close();

    const developers = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await developers.goto(pathToFileURL(path.join(outDir, "developers", "index.html")).href);
    await developers.waitForLoadState("domcontentloaded");
    const developerText = await developers.locator("body").innerText();
    record("developers-authoring-path", developerText.includes("推荐扩展阶梯") && developerText.includes("sample-dashboard"), "developers page exposes app package authoring path");
    record("developers-stability-tiers", developerText.includes("Stable readonly") && developerText.includes("Experimental registry"), "developers page explains API stability tiers");
    await developers.close();

    const roadmap = await browser.newPage({ viewport: { width: 1280, height: 760 } });
    await roadmap.goto(pathToFileURL(path.join(outDir, "roadmap", "index.html")).href);
    await roadmap.waitForLoadState("domcontentloaded");
    const roadmapText = await roadmap.locator("body").innerText();
    record("roadmap-final-conditions", roadmapText.includes("Final 前条件") && roadmapText.includes("真实 vault 长周期证据") && roadmapText.includes("Warning 口径收敛"), "roadmap page exposes final readiness conditions");
    record("roadmap-no-horizontal-overflow", await noHorizontalOverflow(roadmap), "roadmap desktop has no horizontal overflow");
    await roadmap.close();

    const mobile = await browser.newPage({ viewport: { width: 430, height: 860 }, isMobile: true });
    await mobile.goto(pathToFileURL(path.join(outDir, "index.html")).href);
    await mobile.waitForLoadState("domcontentloaded");
    record("mobile-no-horizontal-overflow", await noHorizontalOverflow(mobile), "mobile has no horizontal overflow");
    record("mobile-actions-visible", await mobile.locator(".actions .button").count() >= 3, "mobile home exposes primary actions");
    record("mobile-atom-story-present", await mobile.locator("[data-atom-story]").count() >= 1, "mobile home renders interactive atom story");
    const mobileHomeText = await mobile.locator("body").innerText();
    record("mobile-atom-story-controls", await mobile.locator("[data-story-toggle]").count() >= 1 && mobileHomeText.includes("跳过动画，直接看步骤"), "mobile home exposes atom story pause and skip controls");
    record("mobile-human-architecture", mobileHomeText.includes("从记录到证据") && mobileHomeText.includes("Prism 观察"), "mobile home exposes the human architecture flow");
    await loadLazyMedia(mobile);
    await mobile.screenshot({ path: mobilePng, fullPage: true });
    await mobile.close();

    const mobileWorkflows = await browser.newPage({ viewport: { width: 430, height: 860 }, isMobile: true });
    await mobileWorkflows.goto(pathToFileURL(path.join(outDir, "workflows", "index.html")).href);
    await mobileWorkflows.waitForLoadState("domcontentloaded");
    record("mobile-workflows-no-horizontal-overflow", await noHorizontalOverflow(mobileWorkflows), "mobile workflows page has no horizontal overflow");
    record("mobile-workflows-recipes", (await mobileWorkflows.locator("body").innerText()).includes("可复制场景样例"), "mobile workflows page renders recipes");
    await mobileWorkflows.close();

    const mobilePrism = await browser.newPage({ viewport: { width: 430, height: 860 }, isMobile: true });
    await mobilePrism.goto(pathToFileURL(path.join(outDir, "prism", "index.html")).href);
    await mobilePrism.waitForLoadState("domcontentloaded");
    record("mobile-prism-no-horizontal-overflow", await noHorizontalOverflow(mobilePrism), "mobile prism page has no horizontal overflow");
    record("mobile-prism-recipes", (await mobilePrism.locator("body").innerText()).includes("Prism block 配方"), "mobile prism page renders recipes");
    await mobilePrism.close();

    const mobileTrust = await browser.newPage({ viewport: { width: 430, height: 860 }, isMobile: true });
    await mobileTrust.goto(pathToFileURL(path.join(outDir, "trust", "index.html")).href);
    await mobileTrust.waitForLoadState("domcontentloaded");
    const mobileTrustText = await mobileTrust.locator("body").innerText();
    record("mobile-trust-no-horizontal-overflow", await noHorizontalOverflow(mobileTrust), "mobile trust page has no horizontal overflow");
    record("mobile-trust-warning-meaning", mobileTrustText.includes("Warning 意味着什么") && mobileTrustText.includes("回滚路径"), "mobile trust page renders warning and rollback sections");
    await mobileTrust.close();
  } finally {
    await browser.close();
  }
}

async function noHorizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

async function loadLazyMedia(page) {
  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const max = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    for (let y = 0; y <= max; y += Math.max(240, Math.floor(window.innerHeight * 0.7))) {
      window.scrollTo(0, y);
      await sleep(60);
    }
    window.scrollTo(0, 0);
    await sleep(120);
  });
}

async function writeReport() {
  await mkdir(path.dirname(reportJson), { recursive: true });
  const summary = {
    total: checks.length,
    passed: checks.filter((check) => check.status === "pass").length,
    failed: checks.filter((check) => check.status === "fail").length
  };
  const report = {
    generatedAt: new Date().toISOString(),
    date,
    websiteDist: toRepoPath(outDir),
    screenshots: [toRepoPath(desktopPng), toRepoPath(mobilePng)],
    summary,
    checks
  };
  await writeFile(reportJson, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await writeFile(reportMd, renderMarkdown(report), "utf8");
}

function renderMarkdown(report) {
  return [
    "# M24 Official Website Smoke",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Website dist: \`${report.websiteDist}\``,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.failed} fail`,
    `- Desktop screenshot: \`${report.screenshots[0]}\``,
    `- Mobile screenshot: \`${report.screenshots[1]}\``,
    "",
    "| Status | Check | Detail |",
    "| --- | --- | --- |",
    ...report.checks.map((check) => `| ${check.status} | ${check.id} | ${check.detail} |`)
  ].join("\n");
}

function record(id, passed, detail) {
  checks.push({ id, status: passed ? "pass" : "fail", detail });
}

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    process.env.CHROME_PATH,
    process.env.EDGE_PATH,
    path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.PROGRAMFILES ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env.PROGRAMFILES ?? "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Google", "Chrome", "Application", "chrome.exe")
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function toRepoPath(filePath) {
  return path.relative(pluginRoot, filePath).replace(/\\/g, "/");
}
