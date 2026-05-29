import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gates, nav, pages, screenshots, site } from "../src/site-content.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const websiteRoot = path.resolve(scriptDir, "..");
const pluginRoot = path.resolve(websiteRoot, "..");
const outDir = path.join(websiteRoot, "dist");
const publicDir = path.join(websiteRoot, "public");
const cssPath = path.join(websiteRoot, "src", "site.css");

const baseline = await loadBaseline();
await cleanOutput();
await cp(publicDir, outDir, { recursive: true });
await mkdir(path.join(outDir, "assets"), { recursive: true });
await cp(cssPath, path.join(outDir, "assets", "site.css"));
await writeFile(path.join(outDir, "assets", "site-data.json"), `${JSON.stringify(baseline, null, 2)}\n`, "utf8");

for (const page of pages) {
  const html = renderPage(page, baseline);
  const target = page.slug === "home" ? path.join(outDir, "index.html") : path.join(outDir, page.slug, "index.html");
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html, "utf8");
}

await writeFile(path.join(outDir, "robots.txt"), renderRobots(), "utf8");
await writeFile(path.join(outDir, "sitemap.xml"), renderSitemap(), "utf8");
await writeFile(path.join(outDir, "site-manifest.json"), `${JSON.stringify({
  name: site.name,
  generatedAt: new Date().toISOString(),
  pluginVersion: baseline.plugin.version,
  pages: pages.map((page) => page.slug)
}, null, 2)}\n`, "utf8");

console.log(`Website built: ${path.relative(pluginRoot, outDir).replace(/\\/g, "/")} (${pages.length} pages, plugin ${baseline.plugin.version})`);

async function loadBaseline() {
  const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
  const manifestJson = JSON.parse(await readFile(path.join(pluginRoot, "manifest.json"), "utf8"));
  const versionSource = await readFile(path.join(pluginRoot, "src", "core", "version.ts"), "utf8");
  const currentLinePath = path.join(pluginRoot, "reports", "current-line-evidence-index-2026-05-26.zh.md");
  const currentLine = await readFile(currentLinePath, "utf8");
  const versionMatch = versionSource.match(/PLUGIN_VERSION\s*=\s*"([^"]+)"/);
  const coreVersion = versionMatch?.[1];
  if (!packageJson.version || packageJson.version !== manifestJson.version || packageJson.version !== coreVersion) {
    throw new Error(`Plugin version mismatch: package=${packageJson.version}, manifest=${manifestJson.version}, core=${coreVersion}`);
  }
  const artifact = `dist/atom-${packageJson.version}.zip`;
  const artifactPath = path.join(pluginRoot, artifact);
  const artifactInfo = existsSync(artifactPath) ? await artifactMetadata(artifactPath) : null;
  return {
    generatedAt: new Date().toISOString(),
    siteVersion: "site@0.2.0",
    plugin: {
      name: packageJson.name,
      version: packageJson.version,
      rc: /-rc\./.test(packageJson.version),
      manifestVersion: manifestJson.version,
      coreVersion
    },
    release: {
      artifact,
      artifactExists: existsSync(artifactPath),
      artifactSizeBytes: artifactInfo?.sizeBytes ?? 0,
      artifactSizeLabel: artifactInfo?.sizeLabel ?? "missing",
      artifactSha256: artifactInfo?.sha256 ?? "",
      artifactSha256Short: artifactInfo?.sha256 ? artifactInfo.sha256.slice(0, 12) : "",
      installTarget: ".obsidian/plugins/atom",
      requiredFiles: ["manifest.json", "main.js", "styles.css", "package.json"],
      sourceArtifactStatus: /\|\s*Source\/artifact status\s*\|[^|]*plugin runtime source = artifact/i.test(currentLine),
      websiteSourceStatus: /\|\s*Source\/artifact status\s*\|[^|]*website docs\/site source ahead/i.test(currentLine),
      websiteSourceLabel: "Website source ahead of artifact, no runtime bump",
      currentLine: "reports/current-line-evidence-index-2026-05-26.zh.md",
      currentLineHasVersion: currentLine.includes(`atom@${packageJson.version}`),
      reports: [
        "reports/m23.1-real-vault-acceptance-2026-05-28.zh.md",
        "reports/plugin-ui-browser-smoke-2026-05-28.md",
        `reports/plugin-performance-budget-${packageJson.version}.md`,
        `../reports/plugin-release-package-${packageJson.version}.md`,
        "../reports/plugin-ui-parity-screenshot-audit-2026-05-28.md"
      ]
    }
  };
}

async function artifactMetadata(filePath) {
  const buffer = await readFile(filePath);
  return {
    sizeBytes: buffer.byteLength,
    sizeLabel: `${buffer.byteLength} bytes / ${(buffer.byteLength / 1024).toFixed(1)} KiB`,
    sha256: createHash("sha256").update(buffer).digest("hex")
  };
}

async function cleanOutput() {
  const relative = path.relative(websiteRoot, outDir);
  if (relative !== "dist") {
    throw new Error(`Refusing to clean unexpected output path: ${outDir}`);
  }
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
}

function renderPage(page, baseline) {
  const prefix = page.slug === "home" ? "" : "../";
  const title = page.slug === "home" ? `${site.name} - ${site.tagline}` : `${page.title} - ${site.name}`;
  const hasAtomStory = page.sections.some((section) => section.type === "atom-story");
  return `<!doctype html>
<html lang="${site.language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${escapeHtml(`${site.baseUrl}/${page.heroImage ?? screenshots[0].src}`)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl(page.slug))}">
  <link rel="stylesheet" href="${prefix}assets/site.css">
  ${hasAtomStory ? `<script src="${prefix}assets/atom-story.js" defer></script>` : ""}
</head>
<body>
  <div class="site-shell">
    ${renderHeader(page.slug)}
    ${page.slug === "home" ? renderHero(page, baseline) : renderPageTitle(page, baseline)}
    <main>
      ${page.sections.map((section) => renderSection(section, page.slug, baseline)).join("\n")}
    </main>
    ${renderFooter(baseline, page.slug)}
  </div>
</body>
</html>
`;
}

function renderHeader(currentSlug) {
  return `<header class="site-header">
  <div class="site-header-inner">
    <a class="brand" href="${linkTo("home", currentSlug)}" aria-label="atom home"><span class="brand-mark">a</span><span>atom</span></a>
    <nav class="nav" aria-label="主导航">
      ${nav.map((item) => `<a href="${linkTo(item.slug, currentSlug)}"${item.slug === currentSlug ? ' aria-current="page"' : ""}>${escapeHtml(item.label)}</a>`).join("")}
    </nav>
  </div>
</header>`;
}

function renderHero(page, baseline) {
  const background = page.heroImage ? ` style="background-image: url('${page.heroImage}')"` : "";
  return `<section class="hero"${background}>
  <div class="hero-content">
    <p class="eyebrow">${escapeHtml(page.eyebrow ?? site.tagline)}</p>
    <h1>${escapeHtml(page.heading)}</h1>
    <p class="lead">${escapeHtml(page.lead)}</p>
    <div class="hero-meta">
      <span class="pill">Plugin ${escapeHtml(baseline.plugin.version)}</span>
      <span class="pill">Release candidate</span>
      <span class="pill">Local-first vault runtime</span>
    </div>
    <div class="actions">
      ${page.actions.map((action) => `<a class="button ${escapeHtml(action.variant)}" href="${linkTo(action.slug, page.slug)}">${escapeHtml(action.label)}</a>`).join("")}
    </div>
    ${page.heroStory ? renderHeroStory(page.heroStory) : ""}
  </div>
</section>`;
}

function renderHeroStory(story) {
  return `<div class="hero-story" aria-label="${escapeHtml(story.label)}">
  <pre><code>${escapeHtml(story.code)}</code></pre>
  <ul>
    ${story.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
  </ul>
</div>`;
}

function renderPageTitle(page, baseline) {
  return `<section class="page-title">
  <div class="page-title-inner">
    <p class="eyebrow">${escapeHtml(site.tagline)}</p>
    <h1>${escapeHtml(page.heading)}</h1>
    <p class="lead">${escapeHtml(page.lead)}</p>
    <div class="hero-meta">
      <span class="pill">Plugin ${escapeHtml(baseline.plugin.version)}</span>
      <span class="pill">RC status</span>
    </div>
  </div>
</section>`;
}

function renderSection(section, currentSlug, baseline) {
  const body = renderSectionBody(section, currentSlug, baseline);
  return `<section class="section">
  <div class="section-inner">
    <div class="section-header">
      <h2>${escapeHtml(section.title)}</h2>
      ${section.lead ? `<p>${escapeHtml(section.lead)}</p>` : "<p></p>"}
    </div>
    ${body}
  </div>
</section>`;
}

function renderSectionBody(section, currentSlug, baseline) {
  if (section.type === "feature-grid") {
    return `<div class="feature-grid">${section.items.map((item) => `<article class="card"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p></article>`).join("")}</div>`;
  }
  if (section.type === "screenshot-grid") {
    const selected = section.ids.map((id) => screenshots.find((shot) => shot.id === id)).filter(Boolean);
    return `<div class="screenshot-grid">${selected.map((shot) => renderShot(shot, currentSlug)).join("")}</div>`;
  }
  if (section.type === "steps") {
    return `<div class="steps">${section.items.map((item) => `<article class="step"><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p></div></article>`).join("")}</div>`;
  }
  if (section.type === "atom-story") {
    return renderAtomStory(section);
  }
  if (section.type === "story-flow") {
    return `<div class="story-flow">
  <pre class="story-code"><code>${escapeHtml(section.code)}</code></pre>
  <div class="story-steps">${section.items.map((item) => `<article class="story-step"><span>${escapeHtml(item.title)}</span><p>${escapeHtml(item.text)}</p></article>`).join("")}</div>
</div>`;
  }
  if (section.type === "code") {
    return `<pre class="code-block"><code>${escapeHtml(section.code)}</code></pre>`;
  }
  if (section.type === "links") {
    return `<div class="link-list">${section.items.map((item) => `<a href="${linkTo(item.slug, currentSlug)}">${escapeHtml(item.label)}</a>`).join("")}</div>`;
  }
  if (section.type === "learning-paths") {
    return `<div class="learning-paths">${section.items.map((item) => `<article class="learning-path"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p><div>${item.links.map((link) => `<a href="${linkTo(link.slug, currentSlug)}">${escapeHtml(link.label)}</a>`).join("")}</div></article>`).join("")}</div>`;
  }
  if (section.type === "recipe-grid") {
    return `<div class="recipe-grid">${section.items.map((item) => `<article class="recipe-card">
  <div class="recipe-card-copy">
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.text)}</p>
  </div>
  <pre class="recipe-code"><code>${escapeHtml(item.code)}</code></pre>
  <ul class="recipe-result">
    ${(item.result ?? []).map((entry) => `<li>${escapeHtml(entry)}</li>`).join("")}
  </ul>
</article>`).join("")}</div>`;
  }
  if (section.type === "document-list") {
    return `<ul class="document-list">${section.items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`;
  }
  if (section.type === "evidence") {
    return renderEvidence(baseline);
  }
  if (section.type === "download-card") {
    return renderDownloadCard(baseline);
  }
  if (section.type === "trust-dashboard") {
    return renderTrustDashboard(baseline);
  }
  return "";
}

function renderDownloadCard(baseline) {
  const release = baseline.release;
  return `<div class="download-card">
  <div class="download-card-main">
    <p class="download-kicker">Release candidate artifact</p>
    <h3>${escapeHtml(release.artifact)}</h3>
    <p>当前插件运行时仍是 <strong>${escapeHtml(baseline.plugin.version)}</strong>。官网只展示这个已签发 zip 的核对信息，不在网站构建中重打包插件。</p>
    <dl class="download-facts">
      <div><dt>安装目录</dt><dd><code>${escapeHtml(release.installTarget)}</code></dd></div>
      <div><dt>大小</dt><dd>${escapeHtml(release.artifactSizeLabel)}</dd></div>
      <div><dt>SHA-256</dt><dd><code>${escapeHtml(release.artifactSha256)}</code></dd></div>
    </dl>
  </div>
  <div class="download-card-side">
    <span class="status ${release.artifactExists ? "pass" : "warning"}">${release.artifactExists ? "artifact present" : "artifact missing"}</span>
    <span class="status ${release.sourceArtifactStatus ? "pass" : "warning"}">${release.sourceArtifactStatus ? "plugin runtime source = artifact" : "runtime needs review"}</span>
    <p>zip 内必须包含：</p>
    <ul>
      ${release.requiredFiles.map((file) => `<li><code>${escapeHtml(file)}</code></li>`).join("")}
    </ul>
    <p class="download-note">安装前请备份 vault；RC 线不等于 final。</p>
  </div>
</div>`;
}

function renderTrustDashboard(baseline) {
  const release = baseline.release;
  const passCount = gates.filter((gate) => gate.status === "pass").length;
  const warningCount = gates.filter((gate) => gate.status === "warning").length;
  const cards = [
    {
      label: "Version",
      value: `atom@${baseline.plugin.version}`,
      status: baseline.plugin.rc ? "warning" : "pass",
      detail: baseline.plugin.rc ? "Release candidate, not final" : "Stable release"
    },
    {
      label: "Artifact",
      value: release.artifact,
      status: release.artifactExists ? "pass" : "warning",
      detail: `${release.artifactSizeLabel}; SHA-256 ${release.artifactSha256Short || "missing"}`
    },
    {
      label: "Plugin runtime source",
      value: release.sourceArtifactStatus ? "source = artifact" : "needs review",
      status: release.sourceArtifactStatus ? "pass" : "warning",
      detail: "当前插件 runtime 文件对应已签发安装包。"
    },
    {
      label: "Website source",
      value: release.websiteSourceStatus ? "site source ahead" : "needs review",
      status: release.websiteSourceStatus ? "warning" : "warning",
      detail: release.websiteSourceLabel
    },
    {
      label: "Gates",
      value: `${passCount} pass`,
      status: "pass",
      detail: "build、typecheck、test、smoke、install、performance 和 acceptance 证据分开呈现。"
    },
    {
      label: "Warnings",
      value: `${warningCount} warning`,
      status: warningCount ? "warning" : "pass",
      detail: "warning 是已登记边界，不应被包装成 pass。"
    }
  ];
  return `<div class="trust-dashboard">
  <div class="trust-dashboard-cards">
    ${cards.map((card) => `<article class="trust-card">
      <div class="trust-card-top"><span>${escapeHtml(card.label)}</span><span class="status ${escapeHtml(card.status)}">${escapeHtml(card.status)}</span></div>
      <h3>${escapeHtml(card.value)}</h3>
      <p>${escapeHtml(card.detail)}</p>
    </article>`).join("")}
  </div>
  <div class="trust-dashboard-note">
    <h3>版本口径</h3>
    <p><strong>Plugin runtime source = artifact</strong> 只说明当前插件运行时源码与 <code>dist/atom-${escapeHtml(baseline.plugin.version)}.zip</code> 对齐。</p>
    <p><strong>Website source ahead of artifact, no runtime bump</strong> 说明官网源码和文档可以继续优化，但不进入插件 zip，也不刷新当前 runtime。</p>
  </div>
</div>`;
}

function renderAtomStory(section) {
  const firstStage = section.stages[0]?.id ?? "markdown";
  return `<div class="atom-story" data-atom-story data-stage="${escapeHtml(firstStage)}">
  <div class="atom-story-grid">
    <div class="atom-story-source">
      <p class="atom-story-kicker">Markdown source</p>
      <pre class="atom-story-code"><code>${section.tokens.map((token) => `<span class="atom-token" data-role="${escapeHtml(token.role)}">${escapeHtml(token.text)}</span>`).join("")}</code></pre>
      <div class="atom-story-map" aria-hidden="true">
        <span class="atom-node source-node">Markdown</span>
        <span class="atom-link"></span>
        <span class="atom-node atom-node-core">bill atom</span>
        <span class="atom-link"></span>
        <span class="atom-node bonds-node">bonds</span>
        <span class="atom-link"></span>
        <span class="atom-node views-node">views</span>
      </div>
    </div>
    <div class="atom-story-side">
      <div class="atom-story-actions">
        <button type="button" data-story-toggle aria-pressed="false">暂停</button>
        <a href="#story-step-list">跳过动画，直接看步骤</a>
      </div>
      <div class="atom-story-controls" role="tablist" aria-label="atom story stages">
        ${section.stages.map((stage, index) => `<button type="button" role="tab" data-story-stage="${escapeHtml(stage.id)}" aria-selected="${index === 0 ? "true" : "false"}">${escapeHtml(stage.title)}</button>`).join("")}
      </div>
      <div class="atom-story-panels">
        ${section.stages.map((stage, index) => `<article data-story-panel="${escapeHtml(stage.id)}"${index === 0 ? "" : " hidden"}><h3>${escapeHtml(stage.title)}</h3><p>${escapeHtml(stage.text)}</p></article>`).join("")}
      </div>
    </div>
  </div>
  <div class="atom-story-views" id="story-step-list">
    ${section.views.map((view) => `<article><h3>${escapeHtml(view.title)}</h3><p>${escapeHtml(view.text)}</p></article>`).join("")}
  </div>
</div>`;
}

function renderShot(shot, currentSlug) {
  return `<figure class="shot">
  <img src="${assetTo(shot.src, currentSlug)}" alt="${escapeHtml(shot.alt)}" loading="lazy" width="1550" height="830">
  <figcaption><strong>${escapeHtml(shot.title)}</strong><span>${escapeHtml(shot.caption)}</span></figcaption>
</figure>`;
}

function renderEvidence(baseline) {
  const rows = gates.map((gate) => `<tr><td>${escapeHtml(gate.name)}</td><td><span class="status ${escapeHtml(gate.status)}">${escapeHtml(gate.status)}</span></td><td>${escapeHtml(gate.detail)}</td></tr>`).join("");
  return `<div class="evidence-table-wrap">
  <table class="evidence-table">
    <thead><tr><th>证据</th><th>状态</th><th>说明</th></tr></thead>
    <tbody>
      <tr><td>Plugin version</td><td><span class="status pass">${escapeHtml(baseline.plugin.version)}</span></td><td>package、manifest、core version 已一致。</td></tr>
      <tr><td>Artifact</td><td><span class="status ${baseline.release.artifactExists ? "pass" : "warning"}">${baseline.release.artifactExists ? "present" : "missing"}</span></td><td>${escapeHtml(baseline.release.artifact)}</td></tr>
      <tr><td>Plugin runtime source</td><td><span class="status ${baseline.release.sourceArtifactStatus ? "pass" : "warning"}">${baseline.release.sourceArtifactStatus ? "source = artifact" : "needs review"}</span></td><td>${escapeHtml(baseline.release.currentLine)}</td></tr>
      <tr><td>Website source</td><td><span class="status ${baseline.release.websiteSourceStatus ? "warning" : "warning"}">${baseline.release.websiteSourceStatus ? "source ahead" : "needs review"}</span></td><td>${escapeHtml(baseline.release.websiteSourceLabel)}</td></tr>
      ${rows}
    </tbody>
  </table>
</div>`;
}

function renderFooter(baseline, currentSlug) {
  return `<footer class="site-footer">
  <div class="footer-inner">
    <p>atom ${escapeHtml(baseline.plugin.version)} · 本地优先 · 当前是 release candidate，不是 final。</p>
    <p><a href="${linkTo("trust", currentSlug)}">Trust 与版本边界</a></p>
  </div>
</footer>`;
}

function renderRobots() {
  return `User-agent: *\nAllow: /\nSitemap: ${site.baseUrl}/sitemap.xml\n`;
}

function renderSitemap() {
  const urls = pages.map((page) => `  <url><loc>${canonicalUrl(page.slug)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function canonicalUrl(slug) {
  const suffix = slug === "home" ? "" : `${slug}/`;
  return `${site.baseUrl.replace(/\/$/, "")}/${suffix}`;
}

function linkTo(slug, currentSlug) {
  if (slug === "home") return currentSlug === "home" ? "./index.html" : "../index.html";
  return currentSlug === "home" ? `./${slug}/index.html` : `../${slug}/index.html`;
}

function assetTo(src, currentSlug) {
  return currentSlug === "home" ? src : `../${src}`;
}

function renderInline(value) {
  return escapeHtml(value).replace(/`([^`]+)`/g, "<code>$1</code>");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
