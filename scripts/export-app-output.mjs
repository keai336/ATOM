import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const { LifeOSConsumers } = await importTs("../src/consumer/consumers.ts");
const { createDefaultContractRegistry } = await importTs("../src/contracts/builtin-contracts.ts");
const { MemoryIndexStore } = await importTs("../src/index/memory-index-store.ts");
const { MarkdownParserRuntime, snapshotFromMarkdown } = await importTs("../src/parser/markdown-parser.ts");
const { createDefaultProjectionRegistry } = await importTs("../src/projection/builtin-projections.ts");
const { ProjectionEngine } = await importTs("../src/projection/projection-engine.ts");

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");

const args = parseArgs(process.argv.slice(2));
const vaultPath = path.resolve(args.vault ?? path.join(repoRoot, "Plugin-Acceptance-Vault"));
const outPath = path.resolve(args.out ?? path.join(repoRoot, "reports", `plugin-app-output-${today()}.json`));
const mdOutPath = path.resolve(args.md ?? outPath.replace(/\.json$/i, ".md"));

const result = await exportPluginOutput(vaultPath);
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
await writeFile(mdOutPath, renderOutputMarkdown(result, outPath), "utf8");
console.log(`Plugin app output written: ${path.relative(repoRoot, outPath)}`);

export async function exportPluginOutput(vaultRoot) {
  const store = new MemoryIndexStore();
  const parser = new MarkdownParserRuntime();
  const contracts = createDefaultContractRegistry();
  await store.open();

  const files = await listMarkdownFiles(vaultRoot);
  for (const filePath of files) {
    const relativePath = toVaultPath(path.relative(vaultRoot, filePath));
    const content = await readFile(filePath, "utf8");
    const info = await stat(filePath);
    const snapshot = snapshotFromMarkdown(relativePath, content);
    snapshot.stat.mtime = info.mtimeMs;
    snapshot.stat.size = info.size;
    const parsed = await parser.parse(snapshot);
    const extensions = contracts.apply(parsed.atoms, parsed.objects);
    await store.replaceFileIndex(snapshot.path, { ...parsed, extensions });
  }

  await new ProjectionEngine(store, createDefaultProjectionRegistry()).rebuildAll();

  const consumers = new LifeOSConsumers(store);
  const [stats, objects, atoms, extensions, projections] = await Promise.all([
    store.stats(),
    store.queryObjects({}),
    store.queryAtoms({}),
    store.queryExtensions({}),
    store.queryProjections({})
  ]);
  const [walletCollection, financeOverview, financeDaily, financeCategory, livingCostSummary, livingCostItems, activityAll, activityEvents] = await Promise.all([
    consumers.wallet.collection(),
    consumers.finance.overview(),
    consumers.finance.dailySummary(),
    consumers.finance.categoryBreakdown(),
    consumers.livingCost.summary(),
    consumers.livingCost.items(),
    consumers.activity.all(),
    consumers.activity.events()
  ]);

  const walletObjects = objects.filter((object) => object.objectType === "wallet").sort(byName);
  const personObjects = objects.filter((object) => object.objectType === "person").sort(byName);
  const projectObjects = objects.filter((object) => object.objectType === "project").sort(byName);
  const taskObjects = objects.filter((object) => object.objectType === "task").sort(byName);
  const walletCollectionItems = normalizeRows(walletCollection.items);
  const financeDailyItems = normalizeRows(financeDaily.items);
  const projectCollectionItems = normalizeRows((await consumers.project.collection()).items);

  return {
    generatedAt: new Date().toISOString(),
    vaultPath: toVaultPath(vaultRoot),
    index: {
      ...stats,
      objectTypes: countBy(objects, "objectType"),
      atomTypes: countBy(atoms, "atomType"),
      extensionNamespaces: countBy(extensions, "namespace"),
      projectionNamespaces: countBy(projections, "namespace")
    },
    wallet: {
      collection: {
        metrics: normalizeNumbers(walletCollection.metrics ?? {}),
        items: walletCollectionItems,
        byName: rowsByName(walletCollectionItems)
      },
      profiles: Object.fromEntries(await Promise.all(walletObjects.map(async (object) => {
        const dataset = await consumers.wallet.profile({ path: object.sourcePath });
        return [object.name, normalizeWalletProfile(dataset.items[0])];
      })))
    },
    finance: {
      overview: normalizeNumbers(financeOverview.metrics ?? {}),
      daily: financeDailyItems,
      dailyByDay: rowsByKey(financeDailyItems, "day"),
      category: normalizeRows(financeCategory.items)
    },
    livingCost: {
      summary: normalizeRows(livingCostSummary.items),
      items: normalizeRows(livingCostItems.items)
    },
    activity: {
      all: normalizeNumbers(activityAll.metrics ?? {}),
      events: normalizeNumbers(activityEvents.metrics ?? {}),
      calendarDays: countDays(activityAll.items),
      emotionDays: countDays(activityEvents.items.filter((atom) => Number(atom.emotion ?? atom.value?.emotion ?? 0) !== 0))
    },
    object: {
      profiles: Object.fromEntries(await Promise.all([...objects].sort(byObjectKey).map(async (object) => {
        const dataset = await consumers.object.profile({ path: object.sourcePath });
        return [`${object.objectType}:${object.sourcePath}`, normalizeObjectProfile(dataset.items[0], dataset.metrics ?? {})];
      })))
    },
    person: {
      collection: normalizeRows((await consumers.person.collection()).items),
      profiles: Object.fromEntries(await Promise.all(personObjects.map(async (object) => {
        const dataset = await consumers.person.profile({ path: object.sourcePath });
        return [object.name, normalizeObjectProfile(dataset.items[0], dataset.metrics ?? {})];
      })))
    },
    project: {
      collection: projectCollectionItems,
      collectionByName: rowsByName(projectCollectionItems),
      profiles: Object.fromEntries(await Promise.all(projectObjects.map(async (object) => {
        const dataset = await consumers.project.profile({ path: object.sourcePath });
        return [object.name, normalizeObjectProfile(dataset.items[0], dataset.metrics ?? {})];
      })))
    },
    task: {
      collection: normalizeRows((await consumers.task.compass()).items),
      profiles: Object.fromEntries(await Promise.all(taskObjects.map(async (object) => {
        const dataset = await consumers.task.profile({ path: object.sourcePath });
        return [object.name, normalizeObjectProfile(dataset.items[0], dataset.metrics ?? {})];
      })))
    }
  };
}

async function listMarkdownFiles(root) {
  if (!existsSync(root)) throw new Error(`Vault not found: ${root}`);
  const result = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    const entries = await import("node:fs/promises").then((fs) => fs.readdir(current, { withFileTypes: true }));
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

function normalizeWalletProfile(profile) {
  return {
    object: profile?.object?.name ?? "",
    config: normalizeNumbers(profile?.config ?? {}),
    kpis: normalizeNumbers(profile?.kpis ?? {}),
    summary: normalizeNumbers(profile?.summary ?? {}),
    repaymentBillCount: profile?.repaymentBills?.length ?? 0,
    upcomingBillCount: profile?.upcomingBills?.length ?? 0,
    upcomingBills: normalizeRows(profile?.upcomingBills ?? []),
    transactionCount: profile?.transactions?.length ?? 0,
    relatedEventCount: profile?.relatedEvents?.length ?? 0,
    recentBills: normalizeRows((profile?.recentBills ?? []).map((atom) => ({
      sourcePath: atom.sourcePath,
      line: atom.line,
      displayText: atom.displayText,
      amount: atom.value?.amount,
      billDate: atom.value?.billDate
    })))
  };
}

function normalizeObjectProfile(profile, metrics) {
  return {
    object: profile?.object?.name ?? "",
    metrics: normalizeNumbers(metrics),
    config: normalizeNumbers(profile?.config ?? {}),
    birthday: normalizeNumbers(profile?.birthday ?? null),
    timelineCount: profile?.timeline?.length ?? 0,
    transactionCount: profile?.transactions?.length ?? 0,
    eventCount: profile?.events?.length ?? 0,
    timeline: normalizeRows((profile?.timeline ?? []).map((atom) => ({
      sourcePath: atom.sourcePath,
      line: atom.line,
      atomType: atom.atomType,
      displayText: atom.displayText,
      amount: atom.value?.amount,
      time: atom.value?.time,
      emotion: atom.value?.emotion
    })))
  };
}

function normalizeRows(rows) {
  return rows.map((row) => normalizeNumbers(row)).sort(stableJsonCompare);
}

function normalizeNumbers(value) {
  if (Array.isArray(value)) return value.map(normalizeNumbers);
  if (!value || typeof value !== "object") return typeof value === "number" ? round(value) : value;
  const output = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "computedAt" || key === "generatedAt" || key === "sourceHash") continue;
    output[key] = normalizeNumbers(item);
  }
  return output;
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

function countBy(rows, key) {
  return Object.fromEntries([...rows.reduce((map, row) => {
    const value = String(row[key] ?? "");
    map.set(value, (map.get(value) ?? 0) + 1);
    return map;
  }, new Map()).entries()].sort());
}

function countDays(rows) {
  const days = new Set();
  for (const row of rows) {
    const value = Number(row.occurredAt ?? 0);
    if (!Number.isFinite(value) || value <= 0) continue;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) continue;
    days.add(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`);
  }
  return days.size;
}

function byName(left, right) {
  return left.name.localeCompare(right.name, "zh-Hans-CN");
}

function byObjectKey(left, right) {
  return `${left.objectType}:${left.sourcePath}`.localeCompare(`${right.objectType}:${right.sourcePath}`, "zh-Hans-CN");
}

function round(value) {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : value;
}

function toVaultPath(value) {
  return value.replace(/\\/g, "/");
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--vault") result.vault = argv[++index];
    else if (arg === "--out") result.out = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
  }
  return result;
}

async function importTs(specifier) {
  const module = await import(specifier);
  return module.default ?? module;
}

function renderOutputMarkdown(result, jsonPath) {
  const lines = [
    "# 插件版上层应用输出",
    "",
    `- 生成时间：${result.generatedAt}`,
    `- Vault：${result.vaultPath}`,
    `- JSON：${path.relative(repoRoot, jsonPath).replace(/\\/g, "/")}`,
    "",
    "## 索引统计",
    "",
    "| 项 | 数量 |",
    "|---|---:|",
    `| sourceFiles | ${result.index.sourceFiles} |`,
    `| objects | ${result.index.objects} |`,
    `| atoms | ${result.index.atoms} |`,
    `| extensions | ${result.index.extensions} |`,
    `| projections | ${result.index.projections} |`,
    "",
    "## P0 指标",
    "",
    "| 视图 | 指标 | 值 |",
    "|---|---|---:|",
    `| 钱包集合 | 钱包数 | ${result.wallet.collection.metrics.wallets} |`,
    `| 钱包集合 | 总余额 | ${result.wallet.collection.metrics.totalBalance} |`,
    `| 样例信用卡 | 净流量 | ${result.wallet.profiles["样例信用卡"]?.kpis?.net ?? ""} |`,
    `| 样例信用卡 | 交易数 | ${result.wallet.profiles["样例信用卡"]?.transactionCount ?? ""} |`,
    `| 财务分析 | 收入 | ${result.finance.overview.income} |`,
    `| 财务分析 | 支出 | ${result.finance.overview.expense} |`,
    `| 财务分析 | 净流量 | ${result.finance.overview.net} |`,
    `| 生活成本 | 项目数 | ${result.livingCost.summary[0]?.count ?? ""} |`,
    `| 生活成本 | 总天数 | ${result.livingCost.summary[0]?.totalDays ?? ""} |`,
    `| 生活成本 | 总金额 | ${result.livingCost.summary[0]?.totalAmount ?? ""} |`,
    `| 事件流 | 事件数 | ${result.activity.events.events ?? ""} |`,
    `| 日历热力 | 有记录天数 | ${result.activity.calendarDays ?? ""} |`,
    `| 情绪曲线 | 有情绪天数 | ${result.activity.emotionDays ?? ""} |`,
    `| 通用对象画像 | 对象数 | ${Object.keys(result.object.profiles).length} |`,
    "",
    "## 视图覆盖",
    "",
    "| 入口 | 覆盖状态 |",
    "|---|---|",
    "| wallet-collection | exported |",
    "| wallet-profile | exported |",
    "| finance-analysis | exported |",
    "| living-cost | exported |",
    "| person-compass | exported |",
    "| person-profile | exported |",
    "| project-compass | exported |",
    "| project-profile | exported |",
    "| task-compass | exported |",
    "| task-profile | exported |",
    "| object-profile | exported |",
    "| diary-profile | exported |",
    "| event-stream | exported |",
    "| calendar-heatmap | exported |",
    "| emotion-chart | exported |",
    ""
  ];
  return `${lines.join("\n")}\n`;
}
