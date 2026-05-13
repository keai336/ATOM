import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { createDataview, loadDataviewPages, loadFinanceCore } from "./export-legacy-full-vault-baseline.mjs";

const parserModule = await import("../src/parser/markdown-parser.ts");
const { MarkdownParserRuntime, snapshotFromMarkdown } = parserModule.default ?? parserModule;

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const defaultVaultPath = path.join(repoRoot, "Plugin-Acceptance-Vault");
const defaultLegacyCore = path.join(
  repoRoot,
  "Template-Release",
  "Obsidian-Life-OS-Template",
  "Obsidian-Life-OS-Template",
  "11 scripts",
  "Core",
  "FinanceCore.js"
);

const args = parseArgs(process.argv.slice(2));
const vaultPath = path.resolve(args.vault ?? defaultVaultPath);
const corePath = path.resolve(args.core ?? defaultLegacyCore);
const outPath = path.resolve(args.out ?? path.join(repoRoot, "reports", `parser-atom-diff-${today()}.json`));
const mdOutPath = path.resolve(args.md ?? outPath.replace(/\.json$/i, ".md"));

const report = await buildParserAtomDiff({ vaultPath, corePath });
await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOutPath, renderMarkdown(report, outPath), "utf8");
console.log(`Parser atom diff written: ${toRepoPath(outPath)}`);

async function buildParserAtomDiff({ vaultPath, corePath }) {
  if (!existsSync(vaultPath)) throw new Error(`Vault not found: ${vaultPath}`);
  if (!existsSync(corePath)) throw new Error(`Legacy core not found: ${corePath}`);

  const pages = await loadDataviewPages(vaultPath);
  const core = loadFinanceCore(corePath, createDataview(pages));
  core.Wallet.resetParseCache?.();
  const legacyAtoms = core.Query()
    .from({ allowGlobal: true, maxPages: 10000 })
    .debug(true)
    .execute()
    .map((entry) => normalizeLegacyEntry(core, entry))
    .sort(stableCompare);

  const pluginAtoms = await parsePluginAtoms(vaultPath, pages);
  const lineDiff = diffByKey(legacyAtoms, pluginAtoms, lineKey);
  const signatureDiff = diffByKey(legacyAtoms, pluginAtoms, signatureKey);
  const valueMismatches = compareCommonLineRows(lineDiff.commonPairs);
  const sourceDeltas = summarizeSourceDeltas(legacyAtoms, pluginAtoms);

  return {
    generatedAt: new Date().toISOString(),
    vaultPath: toVaultPath(vaultPath),
    legacyCore: toRepoPath(corePath),
    summary: {
      legacyAtoms: legacyAtoms.length,
      pluginAtoms: pluginAtoms.length,
      atomDelta: pluginAtoms.length - legacyAtoms.length,
      legacyByType: countBy(legacyAtoms, "atomType"),
      pluginByType: countBy(pluginAtoms, "atomType"),
      exactLine: {
        missingInPlugin: lineDiff.missing.length,
        extraInPlugin: lineDiff.extra.length,
        commonPairs: lineDiff.commonPairs.length,
        valueMismatches: valueMismatches.length,
        missingCauseCounts: countValues(lineDiff.missing.map(classifyMissingLegacy)),
        extraCauseCounts: countValues(lineDiff.extra.map(classifyExtraPlugin))
      },
      looseSignature: {
        missingInPlugin: signatureDiff.missing.length,
        extraInPlugin: signatureDiff.extra.length,
        commonPairs: signatureDiff.commonPairs.length
      },
      topSourceDeltas: sourceDeltas.slice(0, 30)
    },
    examples: {
      missingInPlugin: lineDiff.missing.slice(0, 50),
      extraInPlugin: lineDiff.extra.slice(0, 50),
      valueMismatches: valueMismatches.slice(0, 50),
      looseMissingInPlugin: signatureDiff.missing.slice(0, 30),
      looseExtraInPlugin: signatureDiff.extra.slice(0, 30),
      extraByCause: examplesByCause(lineDiff.extra, classifyExtraPlugin, 12),
      missingByCause: examplesByCause(lineDiff.missing, classifyMissingLegacy, 12)
    }
  };
}

async function parsePluginAtoms(vaultPath, pages) {
  const parser = new MarkdownParserRuntime();
  const rows = [];
  for (const page of pages) {
    const sourcePath = page.file.path;
    const filePath = path.join(vaultPath, ...sourcePath.split("/"));
    const content = await readFile(filePath, "utf8");
    const lineOffset = frontmatterLineOffset(content);
    const parsed = await parser.parse(snapshotFromMarkdown(sourcePath, content));
    const tagsByAtom = groupValues(parsed.tags, "atomId", "tag");
    const linksByAtom = groupValues(parsed.links, "atomId", "targetName");
    for (const atom of parsed.atoms) {
      rows.push(normalizePluginAtom(atom, tagsByAtom.get(atom.atomId) ?? [], linksByAtom.get(atom.atomId) ?? [], lineOffset));
    }
  }
  return rows.sort(stableCompare);
}

function normalizeLegacyEntry(core, entry) {
  const amount = numberOrZero(entry.vector?.money);
  return {
    engine: "legacy-js",
    sourcePath: toVaultPath(entry.sourcePath ?? entry.sourcePage?.file?.path ?? ""),
    line: Number(entry.lineIndex ?? entry.meta?._originalItem?.line ?? 0),
    atomType: entry.type === "journal" ? "bill" : "event",
    date: core.Utils.formatDateKey(core.Utils.resolveEntryDate(entry)) || null,
    amount: round(amount),
    time: round(numberOrZero(entry.vector?.time)),
    emotion: round(numberOrZero(entry.vector?.emotion)),
    cleanText: normalizeText(entry.cleanText),
    displayText: normalizeText(entry.displayText),
    rawText: normalizeText(entry.rawText),
    tags: sortedStrings(entry.meta?.tags ?? []),
    links: sortedStrings((entry.linksDetailed ?? []).map((link) => link.target ?? link.label))
  };
}

function normalizePluginAtom(atom, tags, links, lineOffset) {
  const sourceLine = Number(atom.line ?? 0);
  return {
    engine: "plugin",
    sourcePath: toVaultPath(atom.sourcePath ?? ""),
    line: Math.max(0, sourceLine - lineOffset),
    sourceLine,
    atomType: atom.atomType,
    date: dateKey(atom.occurredAt),
    amount: round(numberOrZero(atom.value?.amount)),
    time: round(numberOrZero(atom.value?.time)),
    emotion: round(numberOrZero(atom.value?.emotion)),
    cleanText: normalizeText(atom.cleanText),
    displayText: normalizeText(atom.displayText),
    rawText: normalizeText(atom.rawText),
    tags: sortedStrings(tags),
    links: sortedStrings(links)
  };
}

function frontmatterLineOffset(content) {
  if (!content.startsWith("---")) return 0;
  const lines = content.split(/\r?\n/);
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === "---") return index;
  }
  return 0;
}

function diffByKey(legacyRows, pluginRows, keyFn) {
  const legacy = groupRows(legacyRows, keyFn);
  const plugin = groupRows(pluginRows, keyFn);
  const keys = [...new Set([...legacy.keys(), ...plugin.keys()])].sort();
  const missing = [];
  const extra = [];
  const commonPairs = [];
  for (const key of keys) {
    const leftRows = (legacy.get(key) ?? []).sort(stableCompare);
    const rightRows = (plugin.get(key) ?? []).sort(stableCompare);
    const common = Math.min(leftRows.length, rightRows.length);
    for (let index = 0; index < common; index += 1) commonPairs.push({ key, legacy: leftRows[index], plugin: rightRows[index] });
    for (const row of leftRows.slice(common)) missing.push(row);
    for (const row of rightRows.slice(common)) extra.push(row);
  }
  return { missing, extra, commonPairs };
}

function compareCommonLineRows(pairs) {
  const result = [];
  for (const pair of pairs) {
    const fields = {};
    for (const key of ["date", "amount", "time", "emotion", "cleanText", "displayText"]) {
      if (JSON.stringify(pair.legacy[key]) !== JSON.stringify(pair.plugin[key])) {
        fields[key] = { legacy: pair.legacy[key], plugin: pair.plugin[key] };
      }
    }
    if (Object.keys(fields).length) {
      result.push({
        key: pair.key,
        sourcePath: pair.legacy.sourcePath,
        line: pair.legacy.line,
        atomType: pair.legacy.atomType,
        fields,
        legacy: pair.legacy,
        plugin: pair.plugin
      });
    }
  }
  return result.sort((left, right) => Object.keys(right.fields).length - Object.keys(left.fields).length || stableCompare(left, right));
}

function summarizeSourceDeltas(legacyRows, pluginRows) {
  const sources = new Map();
  for (const row of legacyRows) {
    const source = ensureSourceSummary(sources, row.sourcePath);
    source.legacy += 1;
    source[`legacy_${row.atomType}`] = (source[`legacy_${row.atomType}`] ?? 0) + 1;
  }
  for (const row of pluginRows) {
    const source = ensureSourceSummary(sources, row.sourcePath);
    source.plugin += 1;
    source[`plugin_${row.atomType}`] = (source[`plugin_${row.atomType}`] ?? 0) + 1;
  }
  return [...sources.values()]
    .map((source) => ({
      ...source,
      delta: source.plugin - source.legacy,
      billDelta: (source.plugin_bill ?? 0) - (source.legacy_bill ?? 0),
      eventDelta: (source.plugin_event ?? 0) - (source.legacy_event ?? 0)
    }))
    .filter((source) => source.delta !== 0 || source.billDelta !== 0 || source.eventDelta !== 0)
    .sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta) || stableCompare(left, right));
}

function classifyExtraPlugin(row) {
  if (row.atomType === "event" && /^!\[\[/.test(row.rawText)) return "media-embed-default-event";
  if (row.atomType === "event" && row.tags.length === 0 && row.links.length > 0) return "link-only-default-event";
  if (row.atomType === "event" && !row.tags.includes("事件") && row.links.length > 0) return "linked-event-without-event-tag";
  if (row.atomType === "bill" && row.amount === 0) return "zero-amount-bill";
  if (row.atomType === "bill" && row.tags.includes("转账")) return "transfer-bill";
  if (row.atomType === "bill" && row.links.length === 0) return "bill-without-wallet-link";
  return `${row.atomType}-other`;
}

function classifyMissingLegacy(row) {
  if (row.atomType === "event" && row.tags.includes("事件")) return "legacy-event-tagged";
  if (row.atomType === "event" && row.links.length > 0) return "legacy-linked-event";
  if (row.atomType === "bill" && row.tags.includes("转账")) return "legacy-transfer-bill";
  if (row.atomType === "bill" && row.amount === 0) return "legacy-zero-amount-bill";
  if (row.atomType === "bill" && row.links.length === 0) return "legacy-bill-without-wallet-link";
  return `legacy-${row.atomType}-other`;
}

function ensureSourceSummary(map, sourcePath) {
  if (!map.has(sourcePath)) {
    map.set(sourcePath, {
      sourcePath,
      legacy: 0,
      plugin: 0,
      legacy_bill: 0,
      plugin_bill: 0,
      legacy_event: 0,
      plugin_event: 0
    });
  }
  return map.get(sourcePath);
}

function groupRows(rows, keyFn) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    const bucket = map.get(key) ?? [];
    bucket.push(row);
    map.set(key, bucket);
  }
  return map;
}

function groupValues(rows, keyName, valueName) {
  const map = new Map();
  for (const row of rows) {
    const key = row[keyName];
    const value = row[valueName];
    if (!key || value === undefined || value === null) continue;
    const bucket = map.get(key) ?? [];
    bucket.push(value);
    map.set(key, bucket);
  }
  return map;
}

function lineKey(row) {
  return `${row.sourcePath}:${row.line}:${row.atomType}`;
}

function signatureKey(row) {
  return [
    row.sourcePath,
    row.date ?? "",
    row.atomType,
    row.amount,
    row.time,
    row.emotion,
    normalizeText(row.cleanText).slice(0, 80)
  ].join("|");
}

function countBy(rows, key) {
  return Object.fromEntries([...rows.reduce((map, row) => {
    const value = String(row[key] ?? "");
    map.set(value, (map.get(value) ?? 0) + 1);
    return map;
  }, new Map()).entries()].sort());
}

function countValues(values) {
  return Object.fromEntries([...values.reduce((map, value) => {
    map.set(value, (map.get(value) ?? 0) + 1);
    return map;
  }, new Map()).entries()].sort((left, right) => right[1] - left[1] || String(left[0]).localeCompare(String(right[0]))));
}

function examplesByCause(rows, classify, limit) {
  const map = new Map();
  for (const row of rows) {
    const cause = classify(row);
    const bucket = map.get(cause) ?? [];
    if (bucket.length < limit) bucket.push(row);
    map.set(cause, bucket);
  }
  return Object.fromEntries([...map.entries()].sort((left, right) => left[0].localeCompare(right[0])));
}

function dateKey(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const date = new Date(number);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function numberOrZero(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function round(value) {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : value;
}

function sortedStrings(values) {
  return [...new Set((values ?? []).map((value) => String(value).trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right, "zh-Hans-CN"));
}

function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function stableCompare(left, right) {
  return JSON.stringify(left).localeCompare(JSON.stringify(right), "zh-Hans-CN");
}

function toVaultPath(value) {
  return value.replace(/\\/g, "/");
}

function toRepoPath(value) {
  return toVaultPath(path.relative(repoRoot, value));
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
  }
  return result;
}

function renderMarkdown(report, jsonPath) {
  const lines = [
    "# Parser Atom Diff",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Vault: ${report.vaultPath}`,
    `- Legacy core: ${report.legacyCore}`,
    `- JSON: ${toRepoPath(jsonPath)}`,
    "",
    "## Summary",
    "",
    "| Metric | Value |",
    "|---|---:|",
    `| legacy atoms | ${report.summary.legacyAtoms} |`,
    `| plugin atoms | ${report.summary.pluginAtoms} |`,
    `| atom delta | ${report.summary.atomDelta} |`,
    `| exact-line missing in plugin | ${report.summary.exactLine.missingInPlugin} |`,
    `| exact-line extra in plugin | ${report.summary.exactLine.extraInPlugin} |`,
    `| exact-line value mismatches | ${report.summary.exactLine.valueMismatches} |`,
    `| loose-signature missing in plugin | ${report.summary.looseSignature.missingInPlugin} |`,
    `| loose-signature extra in plugin | ${report.summary.looseSignature.extraInPlugin} |`,
    "",
    "## Type Counts",
    "",
    "| Type | Legacy | Plugin | Delta |",
    "|---|---:|---:|---:|"
  ];
  const types = [...new Set([...Object.keys(report.summary.legacyByType), ...Object.keys(report.summary.pluginByType)])].sort();
  for (const type of types) {
    const legacy = report.summary.legacyByType[type] ?? 0;
    const plugin = report.summary.pluginByType[type] ?? 0;
    lines.push(`| ${type} | ${legacy} | ${plugin} | ${plugin - legacy} |`);
  }
  lines.push("", "## Top Source Deltas", "", "| Source | Legacy | Plugin | Delta | Bill Delta | Event Delta |", "|---|---:|---:|---:|---:|---:|");
  for (const row of report.summary.topSourceDeltas.slice(0, 20)) {
    lines.push(`| \`${row.sourcePath}\` | ${row.legacy} | ${row.plugin} | ${row.delta} | ${row.billDelta} | ${row.eventDelta} |`);
  }
  lines.push(
    "",
    "## Exact-Line Cause Buckets",
    "",
    "### Extra In Plugin",
    "",
    "| Cause | Count |",
    "|---|---:|"
  );
  for (const [cause, count] of Object.entries(report.summary.exactLine.extraCauseCounts)) {
    lines.push(`| ${cause} | ${count} |`);
  }
  lines.push("", "### Missing In Plugin", "", "| Cause | Count |", "|---|---:|");
  for (const [cause, count] of Object.entries(report.summary.exactLine.missingCauseCounts)) {
    lines.push(`| ${cause} | ${count} |`);
  }
  lines.push(
    "",
    "## Reading Notes",
    "",
    "- Exact-line diff keys by `sourcePath + line + atomType`; it is useful for finding parser line ownership changes.",
    "- Loose-signature diff keys by `sourcePath + date + atomType + amount/time/emotion + cleanText`; it is useful for finding entries that moved line but still represent the same atom.",
    "- This report is diagnostic only. Paths are evidence/debug keys, not business boundaries."
  );
  return `${lines.join("\n")}\n`;
}
