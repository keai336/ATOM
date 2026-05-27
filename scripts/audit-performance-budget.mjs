import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const strict = args.strict ?? false;
const generatedAt = new Date().toISOString();
const sampleFiles = Number(args.files ?? 240);
const jsonOut = path.resolve(args.json ?? path.join(pluginRoot, "reports", `plugin-performance-budget-${packageJson.version}.json`));
const mdOut = path.resolve(args.md ?? path.join(pluginRoot, "reports", `plugin-performance-budget-${packageJson.version}.md`));

const { LifeOSConsumers } = await importTs("../src/consumer/consumers.ts");
const { createDefaultContractRegistry } = await importTs("../src/contracts/builtin-contracts.ts");
const { MemoryIndexStore } = await importTs("../src/index/memory-index-store.ts");
const { MarkdownParserRuntime, snapshotFromMarkdown } = await importTs("../src/parser/markdown-parser.ts");
const { createDefaultProjectionRegistry } = await importTs("../src/projection/builtin-projections.ts");
const { ProjectionEngine } = await importTs("../src/projection/projection-engine.ts");
const { executePrism } = await importTs("../src/prism/prism-executor.ts");
const { LifeOSUICore } = await importTs("../src/view/uicore.ts");

class FakeElement {
  children = [];
  classes = new Set();
  style = {};
  attributes = new Map();
  dataset = {};
  parentElement = null;
  value = "";
  textValue = "";
  listeners = new Map();

  constructor(tagName = "div") {
    this.tagName = tagName.toLowerCase();
  }

  get textContent() {
    return this.textValue + this.children.map((child) => child.textContent).join("");
  }

  set textContent(value) {
    this.textValue = String(value ?? "");
    this.children.length = 0;
  }

  empty() {
    this.textValue = "";
    this.children.length = 0;
  }

  addClass(cls) {
    for (const token of String(cls ?? "").split(/\s+/).filter(Boolean)) this.classes.add(token);
  }

  toggleClass(cls, active) {
    if (active) this.classes.add(cls);
    else this.classes.delete(cls);
  }

  appendText(text) {
    this.textValue += String(text ?? "");
  }

  setText(text) {
    this.textValue = String(text ?? "");
  }

  createDiv(options) {
    if (typeof options === "string") return this.createEl("div", { cls: options });
    return this.createEl("div", options ?? {});
  }

  createEl(tagName, options = {}) {
    const child = new FakeElement(tagName);
    child.parentElement = this;
    if (options.cls) child.addClass(options.cls);
    if (options.text !== undefined) child.appendText(String(options.text));
    if (options.type) child.setAttribute("type", options.type);
    if (options.placeholder) child.setAttribute("placeholder", options.placeholder);
    for (const [key, value] of Object.entries(options.attr ?? {})) child.setAttribute(key, value);
    this.children.push(child);
    return child;
  }

  setAttribute(key, value) {
    this.attributes.set(key, String(value));
    if (key === "value") this.value = String(value);
    if (key.startsWith("data-")) {
      const datasetKey = key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      this.dataset[datasetKey] = String(value);
    }
  }

  getAttribute(key) {
    return this.attributes.get(key) ?? null;
  }

  addEventListener(type, listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  remove() {
    if (!this.parentElement) return;
    const index = this.parentElement.children.indexOf(this);
    if (index >= 0) this.parentElement.children.splice(index, 1);
  }

  findByClass(cls) {
    return this.descendants(true).find((item) => item.classes.has(cls)) ?? null;
  }

  descendants(includeSelf = false) {
    const result = includeSelf ? [this] : [];
    for (const child of this.children) result.push(child, ...child.descendants(true));
    return result;
  }
}

const checks = [];
const store = new MemoryIndexStore();
await store.open();
const parser = new MarkdownParserRuntime();
const contracts = createDefaultContractRegistry();
const snapshots = createSyntheticSnapshots(sampleFiles);

await measure("parse-index", "Synthetic vault parse and index", 1800, async () => {
  for (const snapshot of snapshots) {
    const parsed = await parser.parse(snapshot);
    const extensions = contracts.apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
  }
});

await measure("projection-rebuild", "Projection rebuild", 1200, async () => {
  await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
});

await measure("consumer-queries", "Common consumer queries", 1200, async () => {
  const consumers = new LifeOSConsumers(store);
  await Promise.all([
    consumers.finance.overview(),
    consumers.finance.dailySummary(),
    consumers.finance.categoryBreakdown(),
    consumers.wallet.collection(),
    consumers.activity.all()
  ]);
});

await measure("prism-executor", "Prism tag and day aggregation", 900, async () => {
  await executePrism(store, prismSpec("tag"));
  await executePrism(store, prismSpec("day"));
});

await measure("uicore-render", "UICore large list and rank render smoke", 700, async () => {
  const rankHost = new FakeElement();
  LifeOSUICore.renderRankList(rankHost, {
    rows: Array.from({ length: 480 }, (_, index) => ({
      label: `分类 ${index % 24}`,
      value: (index % 2 ? -1 : 1) * (index + 1),
      count: index + 1,
      meta: `row ${index}`
    })),
    pageSize: 80,
    label: "性能排行"
  });
  const recordHost = new FakeElement();
  LifeOSUICore.renderRecordList(recordHost, {
    title: "性能记录",
    items: Array.from({ length: 480 }, (_, index) => ({
      text: `记录 ${index}`,
      amount: index % 2 ? -index : index,
      sourcePath: `Daily/2026-05-${String(index % 28 + 1).padStart(2, "0")}.md`
    })),
    pageSize: 80,
    displayText: (item) => item.text,
    amount: (item) => item.amount,
    source: (item) => ({ sourcePath: item.sourcePath })
  });
  if (!rankHost.findByClass("atom-rank-list")) throw new Error("rank render smoke did not produce rank list");
  if (!recordHost.findByClass("atom-record-list")) throw new Error("record render smoke did not produce record list");
});

const totalMs = checks.reduce((sum, check) => sum + check.elapsedMs, 0);
const summary = {
  total: checks.length,
  passed: checks.filter((check) => check.status === "pass").length,
  warned: checks.filter((check) => check.status === "warn").length,
  failed: checks.filter((check) => check.status === "fail").length,
  totalMs: roundMs(totalMs)
};
const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  strict,
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch
  },
  sample: {
    files: sampleFiles,
    budgetProfile: sampleFiles > 240 ? "scaled" : "default",
    expectedBillRows: sampleFiles * 2,
    expectedEventRows: sampleFiles
  },
  summary,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0 && strict) {
  console.error(`Performance budget failed: ${summary.failed}/${summary.total} over budget`);
  process.exitCode = 1;
} else {
  console.log(`Performance budget passed: ${summary.passed}/${summary.total} within budget (${summary.totalMs}ms total)`);
}

async function measure(id, label, maxMs, fn) {
  const effectiveMaxMs = performanceBudgetFor(id, maxMs);
  const started = performance.now();
  try {
    await fn();
    const elapsedMs = roundMs(performance.now() - started);
    checks.push({
      id,
      label,
      elapsedMs,
      maxMs: effectiveMaxMs,
      status: elapsedMs <= effectiveMaxMs ? "pass" : "fail"
    });
  } catch (error) {
    checks.push({
      id,
      label,
      elapsedMs: roundMs(performance.now() - started),
      maxMs: effectiveMaxMs,
      status: "fail",
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

function performanceBudgetFor(id, baseMaxMs) {
  if (sampleFiles <= 240 || id === "uicore-render") return baseMaxMs;
  const perFileMs = {
    "parse-index": 2.5,
    "projection-rebuild": 1.2,
    "consumer-queries": 0.8,
    "prism-executor": 0.8
  }[id];
  return perFileMs ? Math.max(baseMaxMs, Math.round(sampleFiles * perFileMs)) : baseMaxMs;
}

function createSyntheticSnapshots(count) {
  const tags = ["餐饮", "交通", "日用", "订阅", "学习", "健康"];
  const wallets = ["现金钱包", "信用卡", "储蓄卡", "家庭账户"];
  return Array.from({ length: count }, (_, index) => {
    const day = `2026-05-${String(index % 28 + 1).padStart(2, "0")}`;
    const tag = tags[index % tags.length];
    const wallet = wallets[index % wallets.length];
    const amount = 12 + (index % 90);
    const content = [
      `- [[${wallet}]] 午餐 ${index} #记账 #${tag}`,
      `  - ${-amount}, 0`,
      `- [[${wallet}]] 收入 ${index} #记账 #工资`,
      `  - ${amount * 2}, 0`,
      `- 跟进项目 [[Projects/Alpha]] #工作`,
      ""
    ].join("\n");
    return snapshotFromMarkdown(`Daily/${day}-${String(index).padStart(3, "0")}.md`, content);
  });
}

function prismSpec(groupBy) {
  return {
    schema: "prism@1",
    source: { kind: "atoms", atomType: "bill" },
    scope: { kind: "all" },
    transform: { kind: "group", groupBy },
    measure: { kind: "sum", field: "amount" },
    visual: { kind: groupBy === "day" ? "heatmap" : "rank" },
    facets: [{ dimension: "tag", exclude: ["转账"], match: "all" }],
    sort: { by: groupBy === "day" ? "day" : "value", order: groupBy === "day" ? "asc" : "desc", absolute: groupBy !== "day" },
    limit: 40
  };
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin Performance Budget Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Sample files: ${report.sample.files}`,
    `- Budget profile: ${report.sample.budgetProfile}`,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.failed} fail, ${report.summary.totalMs}ms total`,
    "",
    "| Status | Check | Elapsed | Max | Budget |",
    "|---|---|---:|---:|---:|"
  ];
  for (const check of report.checks) {
    const budget = check.maxMs > 0 ? `${Math.round(check.elapsedMs / check.maxMs * 100)}%` : "";
    lines.push(`| ${check.status} | ${check.label} | ${check.elapsedMs}ms | ${check.maxMs}ms | ${budget} |`);
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function roundMs(value) {
  return Math.round(value * 10) / 10;
}

function parseArgs(argv) {
  const result = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--files") result.files = argv[++index];
    else if (arg === "--strict") result.strict = true;
  }
  return result;
}

async function importTs(specifier) {
  const module = await import(specifier);
  return module.default ?? module;
}
