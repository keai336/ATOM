import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";

describe("M24 official website contract", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { version?: string; scripts?: Record<string, string> };
  const manifest = JSON.parse(readFileSync("manifest.json", "utf8")) as { version?: string };
  const goal = readFileSync("docs/goals/M24-official-website/M24.0-official-website-master-goal.md", "utf8");

  it("keeps website work separate from plugin runtime versioning", () => {
    assert.match(packageJson.version ?? "", /^1\.3\.0-rc\.\d+$/);
    assert.equal(manifest.version, packageJson.version);
    assert.match(goal, /若没有插件 runtime 变更，不运行 release prepare，不刷新插件 zip/);
    assert.match(goal, /site@0\.2\.0/);
  });

  it("exposes repeatable website gates", () => {
    assert.equal(packageJson.scripts?.["website:build"], "node website/scripts/build.mjs");
    assert.equal(packageJson.scripts?.["website:check"], "node website/scripts/check.mjs");
    assert.equal(packageJson.scripts?.["website:smoke"], "node website/scripts/smoke.mjs");
    assert.equal(packageJson.scripts?.["website:render-screenshots"], "node website/scripts/render-sanitized-screenshots.mjs");
    assert.ok(existsSync("website/scripts/build.mjs"));
    assert.ok(existsSync("website/scripts/check.mjs"));
    assert.ok(existsSync("website/scripts/smoke.mjs"));
    assert.ok(existsSync("website/scripts/render-sanitized-screenshots.mjs"));
    const buildScript = readFileSync("website/scripts/build.mjs", "utf8");
    assert.match(buildScript, /index\.html/);
    assert.doesNotMatch(buildScript, /`\.\?\/\$\{slug\}\/`|`\.\.\/\$\{slug\}\/`/);
  });

  it("defines the required official website pages and real screenshot assets", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; code?: string }> }>;
      requiredSlugs: string[];
      screenshots: Array<{ src: string; alt: string; caption: string }>;
    };
    const slugs = new Set(content.pages.map((page) => page.slug));
    for (const slug of content.requiredSlugs) {
      assert.ok(slugs.has(slug), `${slug} should exist`);
    }
    assert.ok(content.screenshots.length >= 6);
    for (const shot of content.screenshots) {
      assert.ok(shot.alt.length > 8, `${shot.src} should have useful alt text`);
      assert.match(`${shot.alt} ${shot.caption}`, /脱敏演示数据/, `${shot.src} should disclose sanitized demo data`);
      assert.ok(existsSync(`website/public/${shot.src}`), `${shot.src} should exist`);
    }
    const renderer = readFileSync("website/scripts/render-sanitized-screenshots.mjs", "utf8");
    assert.doesNotMatch(renderer, /中国银行|华鼎|京东|支付宝|微信|邮政银行|抖音|美团|0991/);
  });

  it("uses the M24 atom story with a parseable sanitized bill example", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; code?: string }> }>;
    };
    const home = content.pages.find((page) => page.slug === "home");
    const story = content.pages.find((page) => page.slug === "story");
    assert.ok(home?.sections?.some((section) => section.type === "atom-story"));
    assert.ok(story?.sections?.some((section) => section.type === "atom-story"));
    assert.ok(existsSync("website/public/assets/atom-story.js"));
    const buildScript = readFileSync("website/scripts/build.mjs", "utf8");
    const storyScript = readFileSync("website/public/assets/atom-story.js", "utf8");
    assert.match(buildScript, /data-story-toggle/);
    assert.match(buildScript, /跳过动画，直接看步骤/);
    assert.match(storyScript, /aria-pressed/);
    const serialized = JSON.stringify(content.pages);
    assert.match(serialized, /\[\[样例钱包\]\]/);
    assert.match(serialized, /BILL:2026-05-20/);
    assert.doesNotMatch(serialized, /中国银行|华鼎|#装修 BILL|BILL 2026-05-20|- 120\s*\[\[/);
  });

  it("exposes home learning paths and source-aware trust boundaries", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; title?: string }> }>;
    };
    const home = content.pages.find((page) => page.slug === "home");
    const trust = content.pages.find((page) => page.slug === "trust");
    assert.ok(home?.sections?.some((section) => section.type === "learning-paths" && section.title === "三条路径"));
    assert.ok(trust?.sections?.some((section) => section.type === "trust-dashboard"));
    const currentLine = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");
    assert.match(currentLine, /M24 Official Website docs\/site .*插件 runtime 分离/);
    assert.match(currentLine, /website docs\/site source ahead/);
  });

  it("explains warnings, rollback, and final readiness in user terms", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; title?: string }> }>;
    };
    const trust = content.pages.find((page) => page.slug === "trust");
    const roadmap = content.pages.find((page) => page.slug === "roadmap");
    assert.ok(trust?.sections?.some((section) => section.title === "Warning 意味着什么"));
    assert.ok(trust?.sections?.some((section) => section.title === "回滚路径"));
    assert.ok(roadmap?.sections?.some((section) => section.title === "Final 前条件"));
    const serialized = JSON.stringify(content.pages);
    assert.match(serialized, /Bundle warning/);
    assert.match(serialized, /Semantic boundary warning/);
    assert.match(serialized, /恢复旧目录/);
    assert.match(serialized, /真实 vault 长周期证据/);
    assert.match(serialized, /Warning 口径收敛/);
  });

  it("explains the human architecture and Obsidian ecosystem positioning", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; title?: string; code?: string }> }>;
    };
    const home = content.pages.find((page) => page.slug === "home");
    const concepts = content.pages.find((page) => page.slug === "concepts");
    const architecture = content.pages.find((page) => page.slug === "architecture");
    assert.ok(home?.sections?.some((section) => section.type === "story-flow" && section.title === "从记录到证据" && section.code?.includes("识别事实")));
    assert.ok(concepts?.sections?.some((section) => section.title === "和 Obsidian 生态的关系"));
    assert.ok(architecture?.sections?.some((section) => section.title === "人话版架构"));
    assert.ok(architecture?.sections?.some((section) => section.title === "技术版运行链路"));
    const serialized = JSON.stringify(content.pages);
    assert.match(serialized, /Dataview/);
    assert.match(serialized, /Tasks/);
    assert.match(serialized, /手写 JS/);
    assert.match(serialized, /普通 dashboard 插件/);
  });

  it("exposes role-based docs paths and a developer authoring ladder", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; code?: string; items?: unknown[] }> }>;
    };
    const docs = content.pages.find((page) => page.slug === "docs");
    const developers = content.pages.find((page) => page.slug === "developers");
    assert.ok(docs?.sections?.some((section) => section.type === "learning-paths"));
    assert.ok(developers?.sections?.some((section) => section.type === "steps"));
    assert.ok(developers?.sections?.some((section) => section.type === "code" && section.code?.includes("sample-dashboard")));
    assert.ok(existsSync("examples/app-package/minimal/atom-app.json"));
    assert.ok(existsSync("schemas/atom-app-package.schema.json"));
  });

  it("turns workflows and Prism into copyable, parseable recipes", async () => {
    const content = await import(pathToFileURL("website/src/site-content.mjs").href) as {
      pages: Array<{ slug: string; sections?: Array<{ type?: string; code?: string; items?: unknown[] }> }>;
    };
    const workflows = content.pages.find((page) => page.slug === "workflows");
    const prism = content.pages.find((page) => page.slug === "prism");
    assert.ok(workflows?.sections?.some((section) => section.type === "recipe-grid"));
    assert.ok(prism?.sections?.some((section) => section.type === "recipe-grid"));
    const workflowText = JSON.stringify(workflows);
    assert.match(workflowText, /BILL:2026-05-20; LIFE:30/);
    assert.match(workflowText, /30, 5/);
    assert.doesNotMatch(workflowText, /中国银行|华鼎|#装修 BILL|BILL 2026-05-20|- 120\s*\[\[/);
    const prismText = JSON.stringify(prism);
    assert.match(prismText, /type: prism/);
    assert.match(prismText, /includeTags: 样例分类/);
    assert.match(prismText, /visual: heatmap/);
  });
});
