import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const generatedAt = new Date().toISOString();
const date = args.date ?? localDateKey();
const jsonOut = path.resolve(args.json ?? path.join(pluginRoot, "reports", `m23.1-real-vault-acceptance-${date}.json`));
const mdOut = path.resolve(args.md ?? path.join(pluginRoot, "reports", `m23.1-real-vault-acceptance-${date}.zh.md`));

const { LifeOSConsumers } = await importTs("../src/consumer/consumers.ts");
const { createDefaultContractRegistry } = await importTs("../src/contracts/builtin-contracts.ts");
const { MemoryIndexStore } = await importTs("../src/index/memory-index-store.ts");
const { MarkdownParserRuntime, snapshotFromMarkdown } = await importTs("../src/parser/markdown-parser.ts");
const { createDefaultProjectionRegistry } = await importTs("../src/projection/builtin-projections.ts");
const { ProjectionEngine } = await importTs("../src/projection/projection-engine.ts");
const { executePrism } = await importTs("../src/prism/prism-executor.ts");
const { parsePrismParams } = await importTs("../src/prism/prism-serializer.ts");
const { parsePrismLinkTokenText, parsePrismTagTokenText } = await importTs("../src/prism/prism-token-input.ts");

const checks = [];
const timings = {};
const startedAt = performance.now();
const store = new MemoryIndexStore();
await store.open();
const parser = new MarkdownParserRuntime();
const contracts = createDefaultContractRegistry();

await measure("index-near-real-vault", async () => {
  for (const snapshot of acceptanceSnapshots()) {
    const parsed = await parser.parse(snapshot);
    const extensions = contracts.apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
  }
});

await measure("projection-rebuild", async () => {
  await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();
});

const consumers = new LifeOSConsumers(store);
let walletProfile;
let projectProfile;
let walletScope;
let currentFileScope;
let projectTargetScope;
let dayFilter;
let ambiguousTarget;

await check("wallet-profile-default-shape", "Wallet profile keeps the wallet perspective while retaining debug trace for explicit diagnostics.", async () => {
  walletProfile = await consumers.wallet.profile({ path: "03 钱包/中国银行.md" });
  const profile = firstItem(walletProfile);
  const transactions = profile.transactions ?? profile.atoms ?? [];
  assert(transactions.length >= 2, `expected wallet transactions, got ${transactions.length}`);
  assert(walletProfile.debugTrace?.kind === "wallet.profile.debugTrace", "wallet debugTrace missing");
  assert(transactions.some((item) => String(item.displayText ?? "").includes("华鼎装饰")), "wallet profile lost shared project transaction");
});

await check("project-profile-direct-link", "Project profile includes directly linked wallet bills without changing Prism direct-link semantics.", async () => {
  projectProfile = await consumers.project.profile({ path: "04 项目/华鼎装饰.md" });
  const profile = firstItem(projectProfile);
  const transactions = profile.transactions ?? [];
  assert(transactions.length >= 2, `expected project transactions, got ${transactions.length}`);
  assert(projectProfile.debugTrace?.kind === "project.profile.debugTrace", "project debugTrace missing");
  assert(transactions.some((item) => String(item.displayText ?? "").includes("付款")), "project profile lost shared wallet transaction");
});

await check("shared-bill-dual-context", "The same bill can appear in wallet and project profiles while each profile explains its own inclusion.", async () => {
  const walletIds = new Set((firstItem(walletProfile).transactions ?? []).map((item) => item.atomId));
  const shared = (firstItem(projectProfile).transactions ?? []).find((item) => walletIds.has(item.atomId));
  assert(shared, "expected at least one atom shared by wallet and project profile");
  assert(walletProfile.debugTrace.records.some((record) => record.atomId === shared.atomId && reasonIncludes(record, "link-scope", "wallet:") && reasonIncludes(record, "link-scope", "中国银行")), "wallet trace does not explain shared atom");
  assert(projectProfile.debugTrace.records.some((record) => record.atomId === shared.atomId && reasonIncludes(record, "link-scope", "object:") && reasonIncludes(record, "link-scope", "华鼎装饰")), "project trace does not explain shared atom");
});

await check("prism-wallet-supertag-scope", "Prism linked-to-supertag=钱包 selects wallet-linked bills and does not silently exclude project links.", async () => {
  walletScope = await measure("prism-wallet-supertag", () => executePrism(store, parsePrismParams({
    source: "atoms",
    atomType: "bill",
    scope: "linked-to-supertag",
    target: "钱包",
    excludeTags: "转账",
    groupBy: "day",
    measure: "sum",
    valueField: "amount",
    visual: "heatmap"
  }), { traceSampleSize: 12 }));
  assert(walletScope.records.length >= 2, `expected wallet scoped bills, got ${walletScope.records.length}`);
  assert(!walletScope.records.some((item) => item.facetTags.includes("转账")), "wallet scope failed to exclude transfer tag");
  const shared = walletScope.records.find((item) => String(item.displayText ?? "").includes("付款"));
  assert(shared?.facetLinks.some((link) => link.targetName === "华鼎装饰" || link.targetPath === "04 项目/华鼎装饰.md"), "wallet scope removed the project link from the shared bill");
});

await check("prism-current-file-vs-linked-target", "Current-file scope and linked-target scope remain separate conditions.", async () => {
  currentFileScope = await executePrism(store, parsePrismParams({
    source: "atoms",
    atomType: "bill",
    scope: "current-file",
    groupBy: "records",
    measure: "count",
    visual: "list"
  }), { currentPath: "01 日记/2026-05-20 周三.md" });
  projectTargetScope = await executePrism(store, parsePrismParams({
    source: "atoms",
    atomType: "bill",
    scope: "linked-to-target",
    target: "04 项目/华鼎装饰.md",
    groupBy: "records",
    measure: "count",
    visual: "list"
  }));
  assert(currentFileScope.records.some((item) => item.facetTags.includes("转账")), "current-file scope unexpectedly behaved like project linked target");
  assert(!projectTargetScope.records.some((item) => item.facetTags.includes("转账")), "linked-target project scope included wallet-only transfer");
});

await check("prism-date-condition-day-match", "Date conditions match calendar days and do not require exact midnight timestamps.", async () => {
  dayFilter = await executePrism(store, parsePrismParams({
    source: "atoms",
    atomType: "bill",
    "filter.1": "occurredAt = 2026-05-20",
    groupBy: "records",
    measure: "count",
    visual: "list"
  }));
  assert(dayFilter.records.length >= 2, `expected 2026-05-20 bills, got ${dayFilter.records.length}`);
  assert(dayFilter.records.every((item) => new Date(item.occurredAt).toISOString().slice(0, 10) === "2026-05-20"), "date condition leaked another day");
});

await check("obsidian-like-token-input", "Tag and link token helpers accept Obsidian-like include/exclude notation.", async () => {
  const tags = parsePrismTagTokenText("#装修 #会议 !#转账");
  const links = parsePrismLinkTokenText("[[03 钱包/中国银行|中国银行]] ![[04 项目/验收项目]]");
  assert(tags.some((token) => token.value === "装修" && token.mode !== "exclude"), "include tag token missing");
  assert(tags.some((token) => token.value === "转账" && token.mode === "exclude"), "exclude tag token missing");
  assert(links.some((token) => token.value === "03 钱包/中国银行" && token.mode !== "exclude"), "include link token missing");
  assert(links.some((token) => token.value === "04 项目/验收项目" && token.mode === "exclude"), "exclude link token missing");
});

await check("object-identity-ambiguity-visible", "Ambiguous object names produce diagnostics and match-basis trace instead of silent selection.", async () => {
  ambiguousTarget = await executePrism(store, parsePrismParams({
    source: "atoms",
    atomType: "bill",
    scope: "linked-to-target",
    target: "中国银行",
    groupBy: "records",
    measure: "count",
    visual: "list"
  }), { traceSampleSize: 12 });
  assert(ambiguousTarget.trace.diagnostics.some((diagnostic) => diagnostic.code === "object-identity-ambiguous-target"), "ambiguous target diagnostic missing");
  assert(ambiguousTarget.trace.recordTraces.some((trace) => trace.scope.matchBasis && trace.scope.objectCandidateCount && trace.scope.objectCandidateCount > 1), "match-basis trace missing");
});

await check("near-real-performance-budget", "Near-real acceptance scenario remains inside the interactive budget.", async () => {
  const totalMs = performance.now() - startedAt;
  assert(totalMs < 1500, `near-real acceptance took ${roundMs(totalMs)}ms`);
  assert((timings["prism-wallet-supertag"] ?? 0) < 400, `wallet Prism scope took ${timings["prism-wallet-supertag"]}ms`);
});

const summary = {
  total: checks.length,
  passed: checks.filter((check) => check.status === "pass").length,
  failed: checks.filter((check) => check.status === "fail").length,
  totalMs: roundMs(performance.now() - startedAt)
};
const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  strict: args.strict === true,
  fixtureType: "near-real-local-vault",
  sample: {
    files: acceptanceSnapshots().length,
    wallets: 3,
    projects: 2,
    sharedWalletProjectBill: true,
    duplicateWalletBasename: true
  },
  timings,
  summary,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0 && args.strict) {
  console.error(`Real-vault acceptance failed: ${summary.failed}/${summary.total} checks failed`);
  process.exitCode = 1;
} else {
  console.log(`Real-vault acceptance passed: ${summary.passed}/${summary.total} checks passed (${summary.totalMs}ms total)`);
}

function acceptanceSnapshots() {
  return [
    snapshotFromMarkdown("03 钱包/中国银行.md", `---
tags: [钱包]
aliases: [BOC]
---

# 中国银行
`),
    snapshotFromMarkdown("03 钱包/备用/中国银行.md", `---
tags: [钱包]
aliases: [BOC]
---

# 中国银行
`),
    snapshotFromMarkdown("03 钱包/招商银行.md", `---
tags: [钱包]
---

# 招商银行
`),
    snapshotFromMarkdown("04 项目/华鼎装饰.md", `---
tags: [项目]
status: 进行中
---

# 华鼎装饰
`),
    snapshotFromMarkdown("04 项目/验收项目.md", `---
tags: [项目]
---

# 验收项目
`),
    snapshotFromMarkdown("01 日记/2026-05-20 周三.md", `---
tags: [日记]
---

- [[03 钱包/中国银行|中国银行]] [[04 项目/华鼎装饰|华鼎装饰]] 付款 #记账 #装修 BILL:2026-05-20 SOURCE:[[票据/华鼎付款]]
  - -500
- [[03 钱包/中国银行|中国银行]] 内部转账 #记账 #转账 BILL:2026-05-20
  - -100
- 无链接事项 #会议
  - 1,1
`),
    snapshotFromMarkdown("01 日记/2026-05-21 周四.md", `---
tags: [日记]
---

- [[04 项目/华鼎装饰|华鼎装饰]] 项目复盘 #会议
  - 2,1
- [[03 钱包/招商银行|招商银行]] [[04 项目/华鼎装饰|华鼎装饰]] 材料尾款 #记账 #装修 BILL:2026-05-21
  - -200
`)
  ];
}

async function check(id, label, fn) {
  const started = performance.now();
  try {
    await fn();
    checks.push({ id, label, status: "pass", elapsedMs: roundMs(performance.now() - started) });
  } catch (error) {
    checks.push({
      id,
      label,
      status: "fail",
      elapsedMs: roundMs(performance.now() - started),
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

async function measure(id, fn) {
  const started = performance.now();
  const result = await fn();
  timings[id] = roundMs(performance.now() - started);
  return result;
}

function firstItem(dataset) {
  const item = dataset?.items?.[0];
  assert(item, "dataset has no first item");
  return item;
}

function reasonIncludes(record, stage, fragment) {
  return record.reasons.some((reason) => reason.stage === stage && String(reason.detail ?? "").includes(fragment));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function renderMarkdown(report) {
  const lines = [
    "# M23.1 Real Vault Acceptance Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Fixture type: ${report.fixtureType}`,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.failed} fail, ${report.summary.totalMs}ms total`,
    "",
    "## Scope",
    "",
    "- Near-real local vault fixture with wallet objects, project objects, duplicate wallet basename/alias, and diary bills.",
    "- Covers a bill linked to both wallet and project, date filtering, Obsidian-like tag/link tokens, object identity ambiguity, and Prism direct-link scopes.",
    "- This is repeatable machine evidence, not a substitute for a manual Obsidian UI walkthrough before final release.",
    "",
    "## Checks",
    "",
    "| Status | Check | Detail |",
    "| --- | --- | --- |"
  ];
  for (const check of report.checks) {
    lines.push(`| ${check.status} | ${check.id} | ${check.status === "pass" ? `${check.label} (${check.elapsedMs}ms)` : check.error} |`);
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

async function importTs(specifier) {
  return import(pathToFileURL(path.resolve(scriptDir, specifier)).href);
}

function roundMs(value) {
  return Math.round(value * 10) / 10;
}

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseArgs(argv) {
  const result = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--date") result.date = argv[++index];
    else if (arg === "--strict") result.strict = true;
  }
  return result;
}
