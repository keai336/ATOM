import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const { extractMarkdownListTree } = await importTs("../src/parser/list-tree.ts");
const { parseFrontmatter } = await importTs("../src/parser/markdown-parser.ts");
const { createDefaultObjectRegistry } = await importTs("../src/parser/registries.ts");

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const defaultLegacyCore = path.join(
  repoRoot,
  "Template-Release",
  "Obsidian-Life-OS-Template",
  "Obsidian-Life-OS-Template",
  "11 scripts",
  "Core",
  "FinanceCore.js"
);

if (isMainModule()) {
  const args = parseArgs(process.argv.slice(2));
  const vaultPath = path.resolve(args.vault ?? path.join(repoRoot, "Plugin-Acceptance-Vault"));
  const corePath = path.resolve(args.core ?? defaultLegacyCore);
  const outPath = path.resolve(args.out ?? path.join(repoRoot, "reports", `legacy-js-full-vault-baseline-${today()}.json`));
  const mdOutPath = path.resolve(args.md ?? outPath.replace(/\.json$/i, ".md"));
  const todayDate = args.today ?? "2026-05-13";

  const result = await exportLegacyFullVaultBaseline({ vaultPath, corePath, todayDate });
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  await writeFile(mdOutPath, renderMarkdown(result, outPath), "utf8");
  console.log(`Legacy full-vault baseline written: ${toRepoPath(outPath)}`);
}

export async function exportLegacyFullVaultBaseline({ vaultPath, corePath, todayDate }) {
  const pages = await loadDataviewPages(vaultPath);
  const dv = createDataview(pages);
  const core = loadFinanceCore(corePath, dv);
  core.Wallet.resetParseCache?.();

  const allEntries = core.Query().from({ allowGlobal: true, maxPages: 10000 }).debug(true).execute();
  const legacyObjects = collectObjectPages(core, pages);
  const objects = collectStructuredObjectPages(pages);
  const wallets = core.Utils.collectWallets({ maxPages: 10000 });
  const walletBills = core.Utils.collectWalletBills(wallets);
  const walletSummaries = core.Utils.collectWalletSummaries(wallets, { bills: walletBills, today: todayDate });
  const financeEntries = allEntries.filter((entry) => entry.type === "journal" && !(entry.meta?.tags || []).includes("转账"));
  const livingItems = core.Utils.collectLivingCostItems({ asOfDate: todayDate, maxPages: 10000 });
  const activityEntries = allEntries.filter((entry) => entry.type === "event");
  const walletItems = walletSummaries.map((summary) => ({
    name: summary.name,
    sourcePath: summary.path,
    balance: round(summary.currentBalance),
    liabilities: round(Math.abs(Math.min(0, summary.debt))),
    creditLimit: round(summary.creditLimit),
    availableCredit: round(summary.availableCredit)
  })).sort(stableJsonCompare);
  const financeDaily = dailyFinance(core, financeEntries);
  const projectItems = projectCollection(core, objects.filter((page) => objectTags(page).includes("项目")));

  const legacyOutput = {
    generatedAt: new Date().toISOString(),
    source: "Legacy FinanceCore.js VM over Dataview-like Markdown pages",
    vaultPath: toVaultPath(vaultPath),
    index: {
      sourceFiles: pages.length,
      objects: objects.length,
      atoms: allEntries.length,
      structuredObjects: objects.length,
      legacyPathCompatibleObjects: legacyObjects.length
    },
    wallet: {
      collection: {
        metrics: {
          wallets: walletSummaries.length,
          totalBalance: round(sum(walletSummaries, "currentBalance"))
        },
        items: walletItems,
        byName: rowsByName(walletItems)
      },
      profiles: Object.fromEntries(wallets.map((wallet) => [wallet.name, {
        object: wallet.name,
        kpis: {
          income: round(wallet.transactions.filter((row) => row.value > 0).reduce((acc, row) => acc + row.value, 0)),
          expense: round(wallet.transactions.filter((row) => row.value < 0).reduce((acc, row) => acc + row.value, 0)),
          net: round(wallet.transactions.reduce((acc, row) => acc + row.value, 0)),
          count: wallet.transactions.length
        },
        transactionCount: wallet.transactions.length
      }]))
    },
    finance: {
      overview: {
        income: round(financeEntries.filter((entry) => entry.vector.money > 0).reduce((acc, entry) => acc + entry.vector.money, 0)),
        expense: round(financeEntries.filter((entry) => entry.vector.money < 0).reduce((acc, entry) => acc + entry.vector.money, 0)),
        net: round(financeEntries.reduce((acc, entry) => acc + entry.vector.money, 0))
      },
      daily: financeDaily,
      dailyByDay: rowsByKey(financeDaily, "day")
    },
    livingCost: {
      summary: [{
        count: livingItems.length,
        totalDays: round(livingItems.reduce((acc, item) => acc + Number(item.days || 0), 0)),
        totalAmount: round(-livingItems.reduce((acc, item) => acc + Math.abs(Number(item.cost || 0)), 0))
      }]
    },
    activity: {
      all: {
        transactions: financeEntries.length
      },
      events: {
        events: activityEntries.length,
        emotionCount: activityEntries.filter((entry) => Number(entry.vector?.emotion || 0) !== 0).length
      },
      calendarDays: countEntryDays(allEntries, core),
      emotionDays: countEntryDays(activityEntries.filter((entry) => Number(entry.vector?.emotion || 0) !== 0), core)
    },
    person: {
      profiles: profileMap(core, objects.filter((page) => objectTags(page).some((tag) => ["人物", "人"].includes(tag))))
    },
    project: {
      collection: projectItems,
      collectionByName: rowsByName(projectItems),
      profiles: profileMap(core, objects.filter((page) => objectTags(page).includes("项目")))
    },
    task: {
      profiles: profileMap(core, objects.filter((page) => objectTags(page).includes("任务")))
    }
  };

  return {
    name: `Legacy JS full-vault baseline ${today()}`,
    generatedAt: new Date().toISOString(),
    legacyCore: toRepoPath(corePath),
    vaultPath: toVaultPath(vaultPath),
    sourceFiles: pages.length,
    legacyOutput,
    checks: buildChecks(legacyOutput)
  };
}

export async function loadDataviewPages(root) {
  if (!existsSync(root)) throw new Error(`Vault not found: ${root}`);
  const files = await listMarkdownFiles(root);
  const pages = [];
  for (const filePath of files) {
    const relativePath = toVaultPath(path.relative(root, filePath));
    const content = await readFile(filePath, "utf8");
    const info = await stat(filePath);
    const parsed = parseFrontmatter(content);
    const basename = path.basename(relativePath, ".md");
    const lists = toLegacyListItems(extractMarkdownListTree(parsed.body));
    const page = {
      ...parsed.frontmatter,
      file: {
        path: relativePath,
        name: basename,
        tags: frontmatterTags(parsed.frontmatter),
        frontmatter: parsed.frontmatter,
        lists,
        inlinks: withValues([]),
        outlinks: withValues([]),
        ctime: dateTime(extractDate(relativePath) ?? info.birthtimeMs ?? info.ctimeMs),
        mtime: dateTime(info.mtimeMs),
        day: extractDate(relativePath) ? dateTime(extractDate(relativePath)) : null,
        link: { path: relativePath }
      },
      tags: frontmatterTags(parsed.frontmatter).map((tag) => tag.replace(/^#/, ""))
    };
    pages.push(page);
  }
  attachLinks(pages);
  return pages;
}

function toLegacyListItems(nodes, parentLine = null) {
  const result = [];
  for (const node of nodes) {
    const childItems = toLegacyListItems(node.children || [], node.line);
    const item = {
      line: node.line,
      text: node.text,
      tags: textTags(node.text),
      children: childItems.filter((child) => child.parent === node.line),
      parent: parentLine
    };
    result.push(item);
    result.push(...childItems);
  }
  return result;
}

function attachLinks(pages) {
  const dv = createDataview(pages, { skipInlinks: true });
  for (const page of pages) {
    const raw = JSON.stringify(page.file.frontmatter ?? {}) + "\n" + page.file.lists.map(flattenListTexts).flat().join("\n");
    const links = [...new Set(linkTargets(raw))];
    const outlinks = [];
    for (const target of links) {
      const targetPage = dv.page(target);
      const outPath = targetPage?.file?.path ?? normalizeTargetPath(target);
      outlinks.push({ path: outPath });
      if (targetPage?.file) targetPage.file.inlinks.push({ path: page.file.path });
    }
    page.file.outlinks = withValues(outlinks);
  }
  for (const page of pages) page.file.inlinks = withValues(uniqueByPath(page.file.inlinks));
}

export function createDataview(pages) {
  const byPath = new Map();
  const byNoExt = new Map();
  const byName = new Map();
  for (const page of pages) {
    byPath.set(page.file.path, page);
    byNoExt.set(stripMd(page.file.path), page);
    byName.set(page.file.name, page);
  }
  const wrap = (items) => {
    const arr = withValues(items);
    const originalFilter = arr.filter.bind(arr);
    arr.filter = (predicate) => wrap(originalFilter(predicate));
    const originalMap = arr.map.bind(arr);
    arr.map = (mapper) => withValues(originalMap(mapper));
    return arr;
  };
  return {
    pages(query) {
      if (!query) return wrap(pages);
      const trimmed = String(query).trim();
      const scopeMatch = trimmed.match(/^"(.+)"$/);
      if (scopeMatch) {
        const scope = stripMd(toVaultPath(scopeMatch[1]));
        return wrap(pages.filter((page) => stripMd(page.file.path) === scope || stripMd(page.file.path).startsWith(`${scope}/`)));
      }
      if (trimmed.startsWith("#")) {
        const tag = trimmed.replace(/^#/, "");
        return wrap(pages.filter((page) => page.file.tags.some((item) => item.replace(/^#/, "") === tag)));
      }
      return wrap(pages);
    },
    page(target) {
      if (!target) return null;
      const raw = typeof target === "string" ? target : target.path;
      if (!raw) return null;
      const normalized = normalizeTargetPath(raw);
      return byPath.get(normalized)
        ?? byNoExt.get(stripMd(normalized))
        ?? byName.get(path.basename(stripMd(normalized)))
        ?? byName.get(String(raw).replace(/\.md$/i, ""))
        ?? null;
    },
    current() {
      return pages[0] ?? null;
    },
    tryQuery(query) {
      return Promise.resolve({ values: this.pages(query) });
    }
  };
}

export function loadFinanceCore(corePath, dv) {
  const source = readFileSyncUtf8(corePath);
  const input = {};
  const context = {
    console,
    input,
    dv,
    Date,
    Map,
    Set,
    RegExp,
    Number,
    Array,
    Object,
    String,
    JSON,
    Math,
    Promise,
    performance: { now: () => Date.now() },
    Blob: function Blob() {},
    URL: { createObjectURL: () => "" },
    document: {
      createElement: () => ({ click() {} }),
      body: { appendChild() {}, removeChild() {} }
    },
    Notice: function Notice() {}
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: corePath });
  return input;
}

function collectObjectPages(core, pages) {
  return pages.filter((page) => core.Utils.isStructuredObjectPage(page));
}

function collectStructuredObjectPages(pages) {
  const registry = createDefaultObjectRegistry();
  return pages.filter((page) => registry.resolve(page.file.frontmatter || {}));
}

function profileMap(core, pages) {
  return Object.fromEntries(pages.map((page) => {
    const data = core.Utils.collectObjectAtoms(page, { maxPages: 10000 });
    return [page.file.name, {
      object: page.file.name,
      eventCount: data.metrics.eventCount,
      transactionCount: data.metrics.journalCount,
      metrics: {
        totalTime: round(data.metrics.totalTime),
        totalAmount: round(data.metrics.totalMoney)
      }
    }];
  }));
}

function projectCollection(core, pages) {
  return pages.map((page) => {
    const data = core.Utils.collectObjectAtoms(page, { maxPages: 10000 });
    return {
      name: page.file.name,
      totalAmount: round(data.metrics.totalMoney),
      eventCount: data.metrics.eventCount,
      transactionCount: data.metrics.journalCount
    };
  }).sort(stableJsonCompare);
}

function dailyFinance(core, entries) {
  const map = new Map();
  for (const entry of entries) {
    const date = core.Utils.formatDateKey(core.Utils.resolveEntryDate(entry));
    if (!date) continue;
    map.set(date, round((map.get(date) ?? 0) + entry.vector.money));
  }
  return [...map.entries()]
    .map(([date, amount]) => ({ date, day: date, amount: round(amount) }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

function buildChecks(output) {
  const checks = [
    ["index.sourceFiles", "P0", "Markdown source file count", "index.sourceFiles"],
    ["index.objects", "P0", "Structured object count", "index.objects"],
    ["index.atoms", "P0", "Atom count", "index.atoms"],
    ["wallet.count", "P0", "Wallet count", "wallet.collection.metrics.wallets"],
    ["wallet.totalBalance", "P0", "Wallet total balance", "wallet.collection.metrics.totalBalance"],
    ["wallet.credit.balance", "P0", "Sample credit card net", "wallet.profiles.样例信用卡.kpis.net"],
    ["wallet.credit.transactions", "P0", "Sample credit card transactions", "wallet.profiles.样例信用卡.transactionCount"],
    ["wallet.cash.balance", "P0", "Sample cash wallet balance", "wallet.collection.byName.样例现金.balance"],
    ["finance.income", "P0", "Finance income", "finance.overview.income"],
    ["finance.expense", "P0", "Finance expense", "finance.overview.expense"],
    ["finance.net", "P0", "Finance net", "finance.overview.net"],
    ["finance.daily.2025-02-18", "P0", "Finance daily 2025-02-18 amount", "finance.dailyByDay.2025-02-18.amount"],
    ["finance.daily.2025-02-19", "P0", "Finance daily 2025-02-19 amount", "finance.dailyByDay.2025-02-19.amount"],
    ["living.count", "P0", "Living cost count", "livingCost.summary.0.count"],
    ["living.totalDays", "P0", "Living cost total days", "livingCost.summary.0.totalDays"],
    ["living.totalAmount", "P0", "Living cost total amount", "livingCost.summary.0.totalAmount"],
    ["person.xiaoming.events", "P1", "Xiaoming event count", "person.profiles.小明.eventCount"],
    ["person.xiaoming.time", "P1", "Xiaoming total time", "person.profiles.小明.metrics.totalTime"],
    ["project.acceptance.transactions", "P1", "Acceptance project transactions", "project.profiles.验收项目.transactionCount"],
    ["project.acceptance.collectionAmount", "P1", "Acceptance project collection amount", "project.collectionByName.验收项目.totalAmount"],
    ["task.acceptance.events", "P2", "Acceptance task events", "task.profiles.插件任务验收.eventCount"],
    ["activity.events", "P1", "Activity event count", "activity.events.events"],
    ["activity.transactions", "P1", "Activity transaction count", "activity.all.transactions"],
    ["activity.calendarDays", "P1", "Activity calendar days", "activity.calendarDays"],
    ["activity.emotionCount", "P1", "Activity non-zero emotion count", "activity.events.emotionCount"],
    ["activity.emotionDays", "P1", "Activity emotion days", "activity.emotionDays"]
  ];
  return checks.map(([id, priority, label, checkPath]) => ({
    id,
    priority,
    label,
    path: checkPath,
    expected: getPath(output, checkPath)
  }));
}

function countEntryDays(entries, core) {
  const days = new Set();
  for (const entry of entries) {
    const date = core.Utils.formatDateKey(core.Utils.resolveEntryDate(entry));
    if (date) days.add(date);
  }
  return days.size;
}

function objectTags(page) {
  return (page.file.frontmatter?.tags ?? []).map(String).map((tag) => tag.replace(/^#/, ""));
}

async function listMarkdownFiles(root) {
  const result = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith(".") || entry.name === ".obsidian" || entry.name === ".git" || entry.name === ".trash") continue;
        stack.push(fullPath);
      } else if (entry.isFile() && !entry.name.startsWith(".") && entry.name.toLowerCase().endsWith(".md")) {
        result.push(fullPath);
      }
    }
  }
  return result.sort((left, right) => toVaultPath(left).localeCompare(toVaultPath(right), "zh-Hans-CN"));
}

function renderMarkdown(result, jsonPath) {
  const lines = [
    "# Legacy JS Full-Vault Baseline",
    "",
    `- Generated: ${result.generatedAt}`,
    `- Vault: ${result.vaultPath}`,
    `- Source files: ${result.sourceFiles}`,
    `- JSON: ${toRepoPath(jsonPath)}`,
    "",
    "## Scope",
    "",
    "| Item | Value |",
    "|---|---:|",
    `| sourceFiles | ${result.legacyOutput.index.sourceFiles} |`,
    `| objects | ${result.legacyOutput.index.objects} |`,
    `| legacyPathCompatibleObjects | ${result.legacyOutput.index.legacyPathCompatibleObjects} |`,
    `| atoms | ${result.legacyOutput.index.atoms} |`,
    `| checks | ${result.checks.length} |`,
    "",
    "## Checks",
    "",
    "| Priority | Check | Path | Expected |",
    "|---|---|---|---:|"
  ];
  for (const check of result.checks) {
    lines.push(`| ${check.priority} | ${check.label} | \`${check.path}\` | ${formatValue(check.expected)} |`);
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function frontmatterTags(frontmatter) {
  const raw = frontmatter.tags ?? [];
  const values = Array.isArray(raw) ? raw : String(raw).split(",");
  return values.map((tag) => `#${String(tag).replace(/^#/, "").trim()}`).filter((tag) => tag.length > 1);
}

function textTags(text) {
  return [...String(text || "").matchAll(/(^|\s)#([\p{L}\p{N}_/-]+)/gu)].map((match) => `#${match[2]}`);
}

function linkTargets(text) {
  return [...String(text || "").matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)].map((match) => match[1].trim()).filter(Boolean);
}

function flattenListTexts(item) {
  return [item.text, ...item.children.flatMap(flattenListTexts)];
}

function normalizeTargetPath(target) {
  return toVaultPath(String(target || "").replace(/^\/+/, "")).replace(/\.md$/i, ".md");
}

function stripMd(value) {
  return toVaultPath(String(value || "")).replace(/\.md$/i, "");
}

function uniqueByPath(items) {
  return [...new Map(items.map((item) => [item.path, item])).values()];
}

function withValues(items) {
  const arr = Array.from(items || []);
  arr.values = arr;
  return arr;
}

function dateTime(value) {
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  return {
    ts: date.getTime(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    toMillis() { return this.ts; },
    toJSDate() { return new Date(this.ts); },
    toFormat(format) {
      if (format === "yyyy-MM-dd") return dateOnly(date);
      return date.toISOString();
    }
  };
}

function extractDate(value) {
  const match = String(value || "").match(/\b(\d{4}-\d{2}-\d{2})\b/);
  return match?.[1] ?? null;
}

function dateOnly(value) {
  const date = new Date(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function sum(rows, key) {
  return rows.reduce((acc, row) => acc + Number(row?.[key] || 0), 0);
}

function stableJsonCompare(left, right) {
  return JSON.stringify(left).localeCompare(JSON.stringify(right), "zh-Hans-CN");
}

function rowsByName(rows) {
  return Object.fromEntries((rows || []).filter((row) => row?.name).map((row) => [row.name, row]));
}

function rowsByKey(rows, key) {
  return Object.fromEntries((rows || []).filter((row) => row?.[key]).map((row) => [row[key], row]));
}

function round(value) {
  return Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : value;
}

function getPath(source, pathExpression) {
  return pathExpression.split(".").reduce((value, part) => {
    if (value === undefined || value === null) return undefined;
    if (/^\d+$/.test(part)) return value[Number(part)];
    return value[part];
  }, source);
}

function formatValue(value) {
  if (value === undefined) return "undefined";
  if (typeof value === "number" || typeof value === "string") return String(value);
  return `\`${JSON.stringify(value)}\``;
}

function readFileSyncUtf8(filePath) {
  return readFileSync(filePath, "utf8");
}

function toVaultPath(value) {
  return String(value || "").replace(/\\/g, "/");
}

function toRepoPath(value) {
  return path.relative(repoRoot, value).replace(/\\/g, "/");
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--vault") result.vault = argv[++index];
    else if (arg === "--core") result.core = argv[++index];
    else if (arg === "--out") result.out = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--today") result.today = argv[++index];
  }
  return result;
}

function isMainModule() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

async function importTs(specifier) {
  const module = await import(specifier);
  return module.default ?? module;
}
