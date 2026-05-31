import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const generatedAt = new Date().toISOString();
const date = args.date ?? localDateKey();
const fixturePath = path.resolve(args.fixture ?? path.join(pluginRoot, "scripts", "fixtures", "prism-ui-evidence.html"));
const fixtureUrl = pathToFileURL(fixturePath).href;
const jsonOut = path.resolve(args.json ?? path.join(pluginRoot, "reports", `plugin-ui-browser-smoke-${date}.json`));
const mdOut = path.resolve(args.md ?? path.join(pluginRoot, "reports", `plugin-ui-browser-smoke-${date}.md`));
const screenshotDir = args.screenshotDir ? path.resolve(pluginRoot, args.screenshotDir) : undefined;
const screenshotSpecs = {
  "builder.desktop.scroll": {
    before: [
      { id: "prism-builder-desktop-config", file: "prism-builder-desktop-config.png", selector: ".atom-prism-builder-modal" }
    ]
  },
  "builder.mobile.panes": {
    before: [
      { id: "prism-builder-mobile-config", file: "prism-builder-mobile-config.png", selector: ".atom-prism-builder-modal" }
    ],
    after: [
      { id: "prism-builder-mobile-preview", file: "prism-builder-mobile-preview.png", selector: ".atom-prism-builder-modal" }
    ]
  },
  "affected.desktop.surfaces": {
    before: affectedSurfaceScreenshotSpecs("desktop")
  },
  "affected.mobile.surfaces": {
    before: affectedSurfaceScreenshotSpecs("mobile")
  }
};

const checks = [];
const screenshots = [];
let browser;
let browserInfo;

try {
  ({ browser, browserInfo } = await launchBrowser(args));

  await runCheck("builder.desktop.scroll", "Prism Builder keeps internal scroll after groupBy rerender", { width: 1280, height: 640 }, "builder", builderDesktopScrollCheck);
  await runCheck("builder.desktop.controls", "Prism Builder preserves scroll across every primary control", { width: 1280, height: 640 }, "builder", builderDesktopControlsCheck);
  await runCheck("builder.mobile.panes", "Prism Builder mobile pane switch stays bounded", { width: 430, height: 860 }, "builder", builderMobilePaneCheck);
  await runCheck("workflow.desktop.layout", "Workflow shell desktop keeps selection and work panes visible", { width: 1280, height: 720 }, "workflow", workflowDesktopCheck);
  await runCheck("workflow.desktop.scroll", "Workflow shell preserves pane scroll across selection rerenders", { width: 1280, height: 720 }, "workflow", workflowDesktopScrollCheck);
  await runCheck("workflow.mobile.panes", "Workflow shell mobile pane switch stays bounded", { width: 430, height: 860 }, "workflow", workflowMobilePaneCheck);
  await runCheck("appGraph.mobile.interaction", "App graph search and inspector update stay bounded", { width: 430, height: 860 }, "app-graph", appGraphMobileCheck);
  await runCheck("settings.mobile.tabs", "Settings tabs and health strip update without overflow", { width: 430, height: 860 }, "settings", settingsMobileCheck);
  await runCheck("finance.mobile.tabs", "Finance dashboard tabs switch without overflow", { width: 430, height: 860 }, "finance", financeMobileCheck);
  await runCheck("affected.desktop.surfaces", "Affected app profile and finance surfaces stay visible on desktop", { width: 1280, height: 900 }, "affected", affectedSurfacesCheck);
  await runCheck("affected.mobile.surfaces", "Affected app profile and finance surfaces stay bounded on mobile", { width: 430, height: 860 }, "affected", affectedSurfacesCheck);
} finally {
  if (browser) await browser.close();
}

const summary = {
  total: checks.length,
  passed: checks.filter((check) => check.status === "pass").length,
  failed: checks.filter((check) => check.status === "fail").length
};

const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  fixture: path.relative(pluginRoot, fixturePath).replace(/\\/g, "/"),
  browser: browserInfo,
  summary,
  screenshots,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0) {
  console.error(`UI smoke failed: ${summary.failed}/${summary.total} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`UI smoke passed: ${summary.passed}/${summary.total} checks passed`);
}

async function runCheck(id, label, viewport, surface, fn) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  try {
    await page.goto(`${fixtureUrl}?surface=${encodeURIComponent(surface)}`);
    await page.waitForLoadState("domcontentloaded");
    await installPageHelpers(page);
    await captureCheckScreenshots(page, id, "before", viewport);
    const details = await fn(page);
    await captureCheckScreenshots(page, id, "after", viewport);
    checks.push({ id, label, surface, viewport, status: "pass", details });
  } catch (error) {
    checks.push({
      id,
      label,
      surface,
      viewport,
      status: "fail",
      error: error instanceof Error ? error.message : String(error)
    });
  } finally {
    await context.close();
  }
}

async function captureCheckScreenshots(page, checkId, phase, viewport) {
  if (!screenshotDir) return;
  const specs = screenshotSpecs[checkId]?.[phase] ?? [];
  if (specs.length === 0) return;
  await mkdir(screenshotDir, { recursive: true });
  for (const spec of specs) {
    const filePath = path.join(screenshotDir, spec.file);
    await page.locator(spec.selector).screenshot({ path: filePath });
    const content = await readFile(filePath);
    screenshots.push({
      id: spec.id,
      checkId,
      phase,
      selector: spec.selector,
      viewport,
      file: path.relative(pluginRoot, filePath).replace(/\\/g, "/"),
      bytes: content.byteLength,
      sha256: createHash("sha256").update(content).digest("hex")
    });
  }
}

async function installPageHelpers(page) {
  await page.evaluate(() => {
    window.required = (selector) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing required selector ${selector}`);
      return element;
    };
    window.overflowMetrics = (selector) => {
      const root = document.querySelector(selector) ?? document.documentElement;
      return {
        innerWidth: window.innerWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        rootScrollWidth: root.scrollWidth,
        rootClientWidth: root.clientWidth
      };
    };
    window.assertNoOverflow = (metrics) => {
      const documentOverflow = Math.max(metrics.documentScrollWidth, metrics.bodyScrollWidth) - metrics.innerWidth;
      const rootOverflow = metrics.rootScrollWidth - metrics.rootClientWidth;
      if (documentOverflow > 2) throw new Error(`Document horizontal overflow ${documentOverflow}px`);
      if (rootOverflow > 2) throw new Error(`Surface horizontal overflow ${rootOverflow}px`);
    };
  });
}

async function builderDesktopScrollCheck(page) {
  await page.waitForSelector("[data-smoke-groupby]");
  const details = await page.evaluate(async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const content = required(".atom-prism-builder-content");
    const config = required("[data-smoke-builder-config]");
    const preview = required("[data-smoke-builder-preview]");
    const summaryBar = required("[data-smoke-global-summary]");
    const tokenBox = required("[data-smoke-token-box]");
    const trace = required("[data-smoke-trace]");
    const dateRange = required("[data-smoke-date-filter] .atom-prism-builder-condition-range");
    const dateInputs = [...document.querySelectorAll("[data-smoke-date-filter] input[type='date']")];
    const enumTokenBox = required("[data-smoke-enum-token-box]");
    const select = required("[data-smoke-groupby]");
    const submit = required(".atom-prism-builder-submit");

    if (config.scrollHeight <= config.clientHeight + 40) {
      throw new Error(`Builder config pane is not scrollable: ${config.scrollHeight}/${config.clientHeight}`);
    }

    config.scrollTop = Math.min(180, config.scrollHeight - config.clientHeight);
    preview.scrollTop = Math.min(80, Math.max(0, preview.scrollHeight - preview.clientHeight));
    content.scrollTop = 0;
    const before = {
      contentTop: content.scrollTop,
      configTop: config.scrollTop,
      previewTop: preview.scrollTop,
      summaryTop: summaryBar.getBoundingClientRect().top
    };
    if (before.configTop < 40) throw new Error(`Builder config scroll setup failed: ${before.configTop}`);
    const stickyPosition = getComputedStyle(summaryBar).position;
    if (stickyPosition !== "sticky") throw new Error(`Builder semantic summary is not sticky: ${stickyPosition}`);
    if (dateInputs.length !== 2 || dateInputs.some((input) => !(input instanceof HTMLInputElement) || input.type !== "date")) {
      throw new Error(`Builder date range does not use two date inputs: ${dateInputs.length}`);
    }
    if (getComputedStyle(dateRange).gridTemplateColumns === "none") throw new Error("Builder date range is not laid out as a range control");
    if (getComputedStyle(tokenBox).flexWrap !== "wrap") throw new Error("Builder token input does not wrap chips");
    if (!(trace.textContent ?? "").includes("高级排查：样本解释")) throw new Error("Builder semantic trace is not available through the advanced preview disclosure");
    if (getComputedStyle(enumTokenBox).flexWrap !== "wrap") throw new Error("Builder enum multi-value token input does not wrap chips");

    select.value = "link";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await delay(40);

    const after = {
      contentTop: content.scrollTop,
      configTop: config.scrollTop,
      previewTop: preview.scrollTop,
      summary: required("[data-smoke-summary-group]").textContent ?? "",
      source: required("[data-smoke-source]").textContent ?? "",
      title: required("[data-smoke-preview-title]").textContent ?? "",
      submitDisabled: Boolean(submit.disabled),
      overflow: overflowMetrics(".atom-prism-builder-modal"),
      summaryTop: summaryBar.getBoundingClientRect().top
    };
    if (Math.abs(after.configTop - before.configTop) > 2) {
      throw new Error(`Builder config scroll changed from ${before.configTop} to ${after.configTop}`);
    }
    if (!after.summary.includes("按链接")) throw new Error(`Builder summary did not update: ${after.summary}`);
    if (!after.source.includes("groupBy: link")) throw new Error(`Builder source did not update: ${after.source}`);
    if (after.submitDisabled) throw new Error("Builder submit button is disabled");
    if (Math.abs(after.summaryTop - before.summaryTop) > 2) {
      throw new Error(`Builder semantic summary moved while config scrolled: before=${before.summaryTop}, after=${after.summaryTop}`);
    }
    assertNoOverflow(after.overflow);
    return { before, after, stickyPosition, tokenWrap: getComputedStyle(tokenBox).flexWrap, enumTokenWrap: getComputedStyle(enumTokenBox).flexWrap, dateInputType: dateInputs[0].type };
  });
  return details;
}

async function builderDesktopControlsCheck(page) {
  await page.waitForSelector("[data-smoke-transform-section]");
  const details = await page.evaluate(async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const content = required(".atom-prism-builder-content");
    const config = required("[data-smoke-builder-config]");
    const preview = required("[data-smoke-builder-preview]");
    const submit = required(".atom-prism-builder-submit");
    const controls = [
      { label: "聚合维度", selector: "[data-smoke-groupby]", value: "link", event: "change", source: "groupBy: link", summary: "按链接" },
      { label: "统计方式", selector: "[data-smoke-aggregate]", value: "count", event: "change", source: "aggregate: count", summary: "计数 amount" },
      { label: "视图", selector: "[data-smoke-visual]", value: "chart", event: "change", source: "visual: chart" },
      { label: "排序依据", selector: "[data-smoke-sort-by]", value: "date", event: "change", source: "sortBy: date" },
      { label: "排序方向", selector: "[data-smoke-sort-dir]", value: "asc", event: "change", source: "sortDir: asc" },
      { label: "绝对值排序", selector: "[data-smoke-absolute-sort]", value: "absolute", event: "change", source: "absoluteSort: absolute" },
      { label: "来源显示", selector: "[data-smoke-evidence]", value: "panel", event: "change", source: "evidence: panel" },
      { label: "标题", selector: "[data-smoke-title]", value: "自定义标签分布", event: "input", source: "title: 自定义标签分布", title: "自定义标签分布" },
      { label: "数量上限", selector: "[data-smoke-limit]", value: "20", event: "input", source: "limit: 20" }
    ];

    if (config.scrollHeight <= config.clientHeight + 40) {
      throw new Error(`Builder config pane is not scrollable: ${config.scrollHeight}/${config.clientHeight}`);
    }

    config.scrollTop = Math.min(210, config.scrollHeight - config.clientHeight);
    preview.scrollTop = Math.min(80, Math.max(0, preview.scrollHeight - preview.clientHeight));
    content.scrollTop = 0;
    const initialTop = config.scrollTop;
    if (initialTop < 40) throw new Error(`Builder config scroll setup failed: ${initialTop}`);

    const results = [];
    for (const control of controls) {
      const element = required(control.selector);
      const before = config.scrollTop;
      element.value = control.value;
      element.dispatchEvent(new Event(control.event, { bubbles: true }));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await delay(30);
      const after = {
        label: control.label,
        selector: control.selector,
        expectedSource: control.source,
        configTop: config.scrollTop,
        summary: required("[data-smoke-summary-group]").textContent ?? "",
        title: required("[data-smoke-preview-title]").textContent ?? "",
        source: required("[data-smoke-source]").textContent ?? "",
        submitDisabled: Boolean(submit.disabled)
      };
      if (Math.abs(after.configTop - before) > 2) {
        throw new Error(`${control.label} changed Builder config scroll from ${before} to ${after.configTop}`);
      }
      if (!after.source.includes(control.source)) {
        throw new Error(`${control.label} did not update source with ${control.source}: ${after.source}`);
      }
      if (control.summary && !after.summary.includes(control.summary)) {
        throw new Error(`${control.label} did not update summary with ${control.summary}: ${after.summary}`);
      }
      if (control.title && !after.title.includes(control.title)) {
        throw new Error(`${control.label} did not update title with ${control.title}: ${after.title}`);
      }
      if (after.submitDisabled) throw new Error(`${control.label} disabled Builder submit button`);
      results.push(after);
    }

    const overflow = overflowMetrics(".atom-prism-builder-modal");
    assertNoOverflow(overflow);
    return { initialTop, controls: results, overflow };
  });
  return details;
}

async function builderMobilePaneCheck(page) {
  await page.waitForSelector("[data-smoke-builder-pane='preview']");
  const before = await page.evaluate(() => {
    const content = required(".atom-prism-builder-content");
    const tabs = required(".atom-prism-builder-mobile-tabs");
    const summary = required("[data-smoke-global-summary]");
    if (content.scrollHeight <= content.clientHeight + 40) {
      throw new Error(`Builder mobile content is not scrollable: ${content.scrollHeight}/${content.clientHeight}`);
    }
    content.scrollTop = Math.min(160, content.scrollHeight - content.clientHeight);
    if (content.scrollTop < 40) throw new Error(`Builder mobile content scroll setup failed: ${content.scrollTop}`);
    if (getComputedStyle(tabs).position !== "sticky") throw new Error("Builder mobile tabs are not sticky");
    const tabsBottom = tabs.getBoundingClientRect().bottom;
    const summaryTop = summary.getBoundingClientRect().top;
    if (summaryTop < tabsBottom - 2) {
      throw new Error(`Builder mobile summary overlaps sticky tabs: tabs=${tabsBottom}, summary=${summaryTop}`);
    }
    return {
      contentTop: content.scrollTop,
      contentScrollHeight: content.scrollHeight,
      contentClientHeight: content.clientHeight,
      tabsPosition: getComputedStyle(tabs).position,
      tabsBottom,
      summaryTop
    };
  });
  await page.click("[data-smoke-builder-pane='preview']");
  await page.waitForTimeout(40);
  const preview = await readBuilderMobilePaneState(page);
  await page.click("[data-smoke-builder-pane='config']");
  await page.waitForTimeout(40);
  const config = await readBuilderMobilePaneState(page);
  await page.click("[data-smoke-builder-pane='preview']");
  await page.waitForTimeout(40);
  const after = await readBuilderMobilePaneState(page);

  if (!preview.layoutClass.includes("is-preview")) throw new Error(`Builder mobile layout did not switch: ${preview.layoutClass}`);
  if (preview.configDisplay !== "none") throw new Error(`Builder config should be hidden on mobile preview pane: ${preview.configDisplay}`);
  if (preview.previewDisplay === "none") throw new Error("Builder preview should be visible on mobile preview pane");
  if (!preview.previewActive) throw new Error("Builder preview pane button is not active");
  if (!config.layoutClass.includes("is-config")) throw new Error(`Builder mobile layout did not switch back: ${config.layoutClass}`);
  if (config.configDisplay === "none") throw new Error("Builder config should be visible after switching back");
  if (config.previewDisplay !== "none") throw new Error(`Builder preview should be hidden on mobile config pane: ${config.previewDisplay}`);
  if (!config.configActive) throw new Error("Builder config pane button is not active after switching back");
  if (!after.layoutClass.includes("is-preview")) throw new Error(`Builder mobile final layout did not switch: ${after.layoutClass}`);
  if (after.configDisplay !== "none") throw new Error(`Builder config should be hidden on final mobile preview pane: ${after.configDisplay}`);
  if (after.previewDisplay === "none") throw new Error("Builder preview should be visible on final mobile preview pane");
  if (!after.previewActive) throw new Error("Builder preview pane button is not active after round trip");
  if (Math.abs(config.contentTop - before.contentTop) > 2) {
    throw new Error(`Builder mobile config scroll was not restored after round trip: ${before.contentTop} -> ${config.contentTop}`);
  }
  if (Math.abs(after.contentTop - preview.contentTop) > 2) {
    throw new Error(`Builder mobile preview scroll was not restored after round trip: ${preview.contentTop} -> ${after.contentTop}`);
  }
  for (const [phase, state] of [["preview", preview], ["config", config], ["after", after]]) {
    if (state.submitDisabled) throw new Error(`Builder submit button is disabled during ${phase}`);
    assertNoOverflow(state.overflow);
  }
  return { before, preview, config, after };
}

async function readBuilderMobilePaneState(page) {
  return await page.evaluate(() => {
    const layout = required("[data-smoke-builder-layout]");
    const config = required("[data-smoke-builder-config]");
    const preview = required("[data-smoke-builder-preview]");
    const submit = required(".atom-prism-builder-submit");
    const configButton = required("[data-smoke-builder-pane='config']");
    const previewButton = required("[data-smoke-builder-pane='preview']");
    return {
      layoutClass: layout.className,
      configDisplay: getComputedStyle(config).display,
      previewDisplay: getComputedStyle(preview).display,
      contentTop: required(".atom-prism-builder-content").scrollTop,
      configTop: config.scrollTop,
      previewTop: preview.scrollTop,
      configActive: configButton.classList.contains("is-active"),
      previewActive: previewButton.classList.contains("is-active"),
      submitDisabled: Boolean(submit.disabled),
      overflow: overflowMetrics(".atom-prism-builder-modal")
    };
  });
}

async function workflowDesktopCheck(page) {
  await page.waitForSelector("[data-smoke-workflow-shell]");
  const details = await page.evaluate(() => {
    const selection = required(".atom-workflow-shell-selection");
    const work = required(".atom-workflow-shell-work");
    const cta = required(".atom-workflow-shell-cta .mod-cta");
    const result = {
      selectionDisplay: getComputedStyle(selection).display,
      workDisplay: getComputedStyle(work).display,
      ctaDisabled: Boolean(cta.disabled),
      overflow: overflowMetrics(".atom-template-insert-modal")
    };
    if (result.selectionDisplay === "none") throw new Error("Workflow desktop selection pane is hidden");
    if (result.workDisplay === "none") throw new Error("Workflow desktop work pane is hidden");
    if (result.ctaDisabled) throw new Error("Workflow CTA is disabled");
    assertNoOverflow(result.overflow);
    return result;
  });
  return details;
}

async function workflowDesktopScrollCheck(page) {
  await page.waitForSelector("[data-smoke-workflow-mode='advanced']");
  const details = await page.evaluate(async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const selection = required(".atom-workflow-shell-selection");
    const work = required(".atom-workflow-shell-work");
    const advanced = required("[data-smoke-workflow-mode='advanced']");
    const subscription = required("[data-smoke-workflow-action='subscription']");

    if (selection.scrollHeight <= selection.clientHeight + 40) {
      throw new Error(`Workflow selection pane is not scrollable: ${selection.scrollHeight}/${selection.clientHeight}`);
    }
    if (work.scrollHeight <= work.clientHeight + 40) {
      throw new Error(`Workflow work pane is not scrollable: ${work.scrollHeight}/${work.clientHeight}`);
    }

    selection.scrollTop = Math.min(160, selection.scrollHeight - selection.clientHeight);
    work.scrollTop = Math.min(220, work.scrollHeight - work.clientHeight);
    const before = {
      selectionTop: selection.scrollTop,
      workTop: work.scrollTop
    };
    if (before.selectionTop < 40) throw new Error(`Workflow selection scroll setup failed: ${before.selectionTop}`);
    if (before.workTop < 40) throw new Error(`Workflow work scroll setup failed: ${before.workTop}`);

    advanced.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await delay(40);
    const afterMode = {
      selectionTop: selection.scrollTop,
      workTop: work.scrollTop,
      summary: required("[data-smoke-workflow-current]").textContent ?? "",
      activeMode: required("[data-smoke-workflow-mode].is-active").getAttribute("data-smoke-workflow-mode")
    };
    if (Math.abs(afterMode.selectionTop - before.selectionTop) > 2) {
      throw new Error(`Workflow mode changed selection scroll from ${before.selectionTop} to ${afterMode.selectionTop}`);
    }
    if (Math.abs(afterMode.workTop - before.workTop) > 2) {
      throw new Error(`Workflow mode changed work scroll from ${before.workTop} to ${afterMode.workTop}`);
    }
    if (afterMode.activeMode !== "advanced") throw new Error(`Workflow mode did not update: ${afterMode.activeMode}`);

    subscription.click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await delay(40);
    const afterAction = {
      selectionTop: selection.scrollTop,
      workTop: work.scrollTop,
      summary: required("[data-smoke-workflow-current]").textContent ?? "",
      selectedAction: required("[data-smoke-workflow-action].is-selected").getAttribute("data-smoke-workflow-action"),
      overflow: overflowMetrics(".atom-template-insert-modal")
    };
    if (Math.abs(afterAction.selectionTop - before.selectionTop) > 2) {
      throw new Error(`Workflow action changed selection scroll from ${before.selectionTop} to ${afterAction.selectionTop}`);
    }
    if (Math.abs(afterAction.workTop - before.workTop) > 2) {
      throw new Error(`Workflow action changed work scroll from ${before.workTop} to ${afterAction.workTop}`);
    }
    if (afterAction.selectedAction !== "subscription") throw new Error(`Workflow action did not update: ${afterAction.selectedAction}`);
    if (!afterAction.summary.includes("subscription")) throw new Error(`Workflow summary did not update: ${afterAction.summary}`);
    assertNoOverflow(afterAction.overflow);
    return { before, afterMode, afterAction };
  });
  return details;
}

async function workflowMobilePaneCheck(page) {
  await page.waitForSelector("[data-smoke-workflow-pane='selection']");
  await page.click("[data-smoke-workflow-pane='selection']");
  await page.waitForTimeout(40);
  const selectionDetails = await page.evaluate(() => {
    const shell = required("[data-smoke-workflow-shell]");
    const selection = required(".atom-workflow-shell-selection");
    const work = required(".atom-workflow-shell-work");
    const result = {
      shellClass: shell.className,
      selectionDisplay: getComputedStyle(selection).display,
      workDisplay: getComputedStyle(work).display,
      overflow: overflowMetrics(".atom-template-insert-modal")
    };
    if (!shell.classList.contains("is-selection")) throw new Error(`Workflow did not switch to selection: ${result.shellClass}`);
    if (result.selectionDisplay === "none") throw new Error("Workflow selection pane should be visible");
    if (result.workDisplay !== "none") throw new Error(`Workflow work pane should be hidden on selection: ${result.workDisplay}`);
    assertNoOverflow(result.overflow);
    return result;
  });
  await page.click("[data-smoke-workflow-pane='work']");
  await page.waitForTimeout(40);
  const workDetails = await page.evaluate(() => {
    const shell = required("[data-smoke-workflow-shell]");
    const selection = required(".atom-workflow-shell-selection");
    const work = required(".atom-workflow-shell-work");
    const cta = required(".atom-workflow-shell-cta .mod-cta");
    const result = {
      shellClass: shell.className,
      selectionDisplay: getComputedStyle(selection).display,
      workDisplay: getComputedStyle(work).display,
      ctaDisabled: Boolean(cta.disabled),
      overflow: overflowMetrics(".atom-template-insert-modal")
    };
    if (!shell.classList.contains("is-work")) throw new Error(`Workflow did not switch to work: ${result.shellClass}`);
    if (result.selectionDisplay !== "none") throw new Error(`Workflow selection pane should be hidden on work: ${result.selectionDisplay}`);
    if (result.workDisplay === "none") throw new Error("Workflow work pane should be visible");
    if (result.ctaDisabled) throw new Error("Workflow CTA is disabled");
    assertNoOverflow(result.overflow);
    return result;
  });
  return { selection: selectionDetails, work: workDetails };
}

async function appGraphMobileCheck(page) {
  await page.waitForSelector("[data-smoke-app-search]");
  await page.fill("[data-smoke-app-search]", "prism");
  await page.click("[data-smoke-app-node='preset:finance.prism-expense-tags']");
  await page.waitForTimeout(40);
  const details = await page.evaluate(() => {
    const visibleNodes = [...document.querySelectorAll("[data-smoke-app-node]")]
      .filter((node) => getComputedStyle(node).display !== "none")
      .map((node) => node.getAttribute("data-smoke-app-node"));
    const selected = required(".atom-app-graph-node.is-selected");
    const inspector = required("[data-smoke-app-inspector]");
    const result = {
      visibleNodes,
      selected: selected.getAttribute("data-smoke-app-node"),
      inspector: inspector.textContent ?? "",
      overflow: overflowMetrics("[data-smoke-app-graph]")
    };
    if (!visibleNodes.includes("preset:finance.prism-expense-tags")) throw new Error(`Filtered app graph does not include prism preset: ${visibleNodes.join(", ")}`);
    if (result.selected !== "preset:finance.prism-expense-tags") throw new Error(`Unexpected selected node: ${result.selected}`);
    if (!result.inspector.includes("支出标签排行")) throw new Error(`Inspector did not update: ${result.inspector}`);
    assertNoOverflow(result.overflow);
    return result;
  });
  return details;
}

async function settingsMobileCheck(page) {
  await page.waitForSelector("[data-smoke-settings-tab='contracts']");
  await page.click("[data-smoke-settings-tab='contracts']");
  await page.waitForTimeout(40);
  const details = await page.evaluate(() => {
    const active = required("[data-smoke-settings-tab].is-active");
    const health = required("[data-smoke-health]");
    const contracts = required("[data-smoke-settings-panel='contracts']");
    const apps = required("[data-smoke-settings-panel='apps']");
    const result = {
      active: active.getAttribute("data-smoke-settings-tab"),
      healthClass: health.className,
      healthText: health.textContent ?? "",
      contractsHidden: contracts.hasAttribute("hidden"),
      appsHidden: apps.hasAttribute("hidden"),
      overflow: overflowMetrics("[data-smoke-settings]")
    };
    if (result.active !== "contracts") throw new Error(`Settings did not activate contracts tab: ${result.active}`);
    if (!result.healthClass.includes("is-dirty")) throw new Error(`Settings health strip did not update: ${result.healthClass}`);
    if (result.contractsHidden) throw new Error("Settings contracts panel is hidden");
    if (!result.appsHidden) throw new Error("Settings apps panel should be hidden");
    assertNoOverflow(result.overflow);
    return result;
  });
  return details;
}

async function financeMobileCheck(page) {
  await page.waitForSelector("[data-smoke-finance-tab='transactions']");
  await page.click("[data-smoke-finance-tab='transactions']");
  await page.waitForTimeout(40);
  const details = await page.evaluate(() => {
    const active = required("[data-smoke-finance-tab].is-active");
    const body = required("[data-smoke-finance-body]");
    const result = {
      active: active.getAttribute("data-smoke-finance-tab"),
      body: body.textContent ?? "",
      overflow: overflowMetrics("[data-smoke-finance]")
    };
    if (result.active !== "transactions") throw new Error(`Finance did not switch to transactions: ${result.active}`);
    if (!result.body.includes("全部交易")) throw new Error(`Finance body did not update: ${result.body}`);
    assertNoOverflow(result.overflow);
    return result;
  });
  return details;
}

async function affectedSurfacesCheck(page) {
  await page.waitForSelector("[data-smoke-affected-finance]");
  const details = await page.evaluate(() => {
    const targets = [
      ["diary", "[data-smoke-affected-diary]", ".atom-diary-dashboard"],
      ["profile", "[data-smoke-affected-profile]", ".atom-profile-explanation"],
      ["compass", "[data-smoke-affected-compass]", ".atom-birthday-list"],
      ["wallet", "[data-smoke-affected-wallet]", ".atom-bill-list"],
      ["living-cost", "[data-smoke-affected-living]", ".atom-cost-trend-chart"],
      ["finance", "[data-smoke-affected-finance]", ".atom-finance-legend"]
    ];
    const surfaces = targets.map(([id, selector, requiredSelector]) => {
      const root = required(selector);
      if (!root.querySelector(requiredSelector)) throw new Error(`Affected ${id} surface is missing ${requiredSelector}`);
      const overflow = overflowMetrics(selector);
      assertNoOverflow(overflow);
      return {
        id,
        width: root.getBoundingClientRect().width,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth
      };
    });
    return { viewport: { width: window.innerWidth, height: window.innerHeight }, surfaces };
  });
  return details;
}

function affectedSurfaceScreenshotSpecs(viewport) {
  return [
    ["diary", "[data-smoke-affected-diary]"],
    ["profile", "[data-smoke-affected-profile]"],
    ["compass", "[data-smoke-affected-compass]"],
    ["wallet", "[data-smoke-affected-wallet]"],
    ["living-cost", "[data-smoke-affected-living]"],
    ["finance", "[data-smoke-affected-finance]"]
  ].map(([surface, selector]) => ({
    id: `affected-${surface}-${viewport}`,
    file: `affected-${surface}-${viewport}.png`,
    selector
  }));
}

function required(selector) {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`Missing required selector ${selector}`);
  return element;
}

function overflowMetrics(selector) {
  const root = document.querySelector(selector) ?? document.documentElement;
  return {
    innerWidth: window.innerWidth,
    documentScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    rootScrollWidth: root.scrollWidth,
    rootClientWidth: root.clientWidth
  };
}

function assertNoOverflow(metrics) {
  const documentOverflow = Math.max(metrics.documentScrollWidth, metrics.bodyScrollWidth) - metrics.innerWidth;
  const rootOverflow = metrics.rootScrollWidth - metrics.rootClientWidth;
  if (documentOverflow > 2) throw new Error(`Document horizontal overflow ${documentOverflow}px`);
  if (rootOverflow > 2) throw new Error(`Surface horizontal overflow ${rootOverflow}px`);
}

async function launchBrowser(options) {
  const explicit = options.browserChannel ?? process.env.ATOM_SMOKE_BROWSER_CHANNEL;
  const channels = unique([explicit, "msedge", "chrome"].filter(Boolean));
  const attempts = [];
  for (const channel of channels) {
    try {
      return {
        browser: await chromium.launch({ channel, headless: !options.headed }),
        browserInfo: { launcher: "channel", channel }
      };
    } catch (error) {
      attempts.push(`${channel}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
      if (explicit) break;
    }
  }

  const executablePaths = await existingExecutablePaths([
    path.join(process.env.PROGRAMFILES ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.PROGRAMFILES ?? "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Google", "Chrome", "Application", "chrome.exe")
  ]);

  for (const executablePath of executablePaths) {
    try {
      return {
        browser: await chromium.launch({ executablePath, headless: !options.headed }),
        browserInfo: { launcher: "executablePath", executablePath }
      };
    } catch (error) {
      attempts.push(`${executablePath}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    }
  }

  throw new Error(`Unable to launch a Chromium browser for UI smoke. Attempts:\n${attempts.join("\n")}`);
}

async function existingExecutablePaths(candidates) {
  const result = [];
  for (const candidate of unique(candidates.filter(Boolean))) {
    try {
      await access(candidate);
      result.push(candidate);
    } catch {
      // Ignore missing browser install paths.
    }
  }
  return result;
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin UI Browser Smoke Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Fixture: \`${report.fixture}\``,
    `- Browser: ${formatBrowser(report.browser)}`,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.failed} fail`,
    "",
    "| Status | Check | Surface | Viewport | Evidence |",
    "|---|---|---|---|---|"
  ];
  for (const check of report.checks) {
    lines.push([
      check.status,
      check.label,
      check.surface,
      `${check.viewport.width}x${check.viewport.height}`,
      check.status === "pass" ? evidenceSummary(check.details) : check.error
    ].join(" | ").replace(/^/, "| ").replace(/$/, " |"));
  }
  lines.push("");
  if (report.screenshots.length > 0) {
    lines.push(
      "## Screenshot Baseline",
      "",
      "| Screenshot | Check | Phase | Viewport | Bytes | SHA-256 |",
      "|---|---|---|---|---:|---|"
    );
    for (const screenshot of report.screenshots) {
      lines.push(`| \`${screenshot.file}\` | \`${screenshot.checkId}\` | ${screenshot.phase} | ${screenshot.viewport.width}x${screenshot.viewport.height} | ${screenshot.bytes} | \`${screenshot.sha256}\` |`);
    }
  }
  return `${lines.join("\n")}\n`;
}

function evidenceSummary(details) {
  if (details?.after?.source) {
    const ux = details.stickyPosition ? `; summary ${details.stickyPosition}; token ${details.tokenWrap}; date ${details.dateInputType}` : "";
    return `scroll ${details.before.configTop}->${details.after.configTop}${ux}; ${inline(details.after.source)}`;
  }
  if (details?.controls?.length) return `${details.controls.length} controls; scroll ${details.initialTop}->${details.controls.at(-1).configTop}`;
  if (details?.afterAction?.selectionTop !== undefined) return `workflow scroll ${details.before.selectionTop}/${details.before.workTop}->${details.afterAction.selectionTop}/${details.afterAction.workTop}`;
  if (details?.active) return `active ${details.active}`;
  if (details?.selected) return `selected ${details.selected}`;
  if (details?.work?.shellClass) return inline(details.work.shellClass);
  return "browser assertions passed";
}

function inline(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatBrowser(browser) {
  if (!browser) return "unknown";
  if (browser.channel) return `channel:${browser.channel}`;
  return `executable:${browser.executablePath}`;
}

function unique(values) {
  return [...new Set(values)];
}

function parseArgs(argv) {
  const result = { headed: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--fixture") result.fixture = argv[++index];
    else if (arg === "--date") result.date = argv[++index];
    else if (arg === "--screenshot-dir") result.screenshotDir = argv[++index];
    else if (arg === "--browser-channel") result.browserChannel = argv[++index];
    else if (arg === "--headed") result.headed = true;
  }
  return result;
}
