import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const args = parseArgs(process.argv.slice(2));
const generatedAt = new Date().toISOString();
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", `plugin-semantic-boundary-${packageJson.version}.json`));
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", `plugin-semantic-boundary-${packageJson.version}.md`));
const residualRegisterPath = "scripts/semantic-boundary-residuals.json";
const residualRegister = JSON.parse(await readText(residualRegisterPath));

const checks = [];
const prismFiles = await listSourceFiles("src/prism");
const parserFiles = await listSourceFiles("src/parser");
const coreFiles = await listSourceFiles("src/core");
const appFiles = await listSourceFiles("src/apps");
const contractFiles = await listSourceFiles("src/contracts");
const projectionFiles = await listSourceFiles("src/projection");

await runPrismImportBoundaryCheck();
await runResidualRegisterCheck();
await runParserObjectDefinitionOwnershipCheck();
await runParserProtocolTokenOwnershipCheck();
await runPrismDomainKeywordCheck();
await runParserProtocolDocumentationCheck();
await runProjectionVersionCoverageCheck();
await runContractVersionCoverageCheck();
await runAppPresetBoundaryCheck();
await runLegacyResidualsCheck();

const summary = {
  total: checks.length,
  passed: checks.filter((check) => check.status === "pass").length,
  warned: checks.filter((check) => check.status === "warn").length,
  failed: checks.filter((check) => check.status === "fail").length
};
const warningSummary = buildWarningSummary(checks);

const report = {
  generatedAt,
  pluginVersion: packageJson.version,
  strict: args.strict === true,
  summary,
  warningSummary,
  checks
};

await mkdir(path.dirname(jsonOut), { recursive: true });
await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

if (summary.failed > 0 && args.strict) {
  console.error(`Semantic boundary audit failed: ${summary.failed}/${summary.total} checks failed`);
  process.exitCode = 1;
} else {
  const suffix = summary.warned ? `, ${summary.warned} warning` : "";
  console.log(`Semantic boundary audit passed: ${summary.passed}/${summary.total} pass${suffix}`);
}

async function runPrismImportBoundaryCheck() {
  const forbidden = [];
  for (const file of prismFiles) {
    const source = await readText(file);
    for (const hit of lineHits(file, source, [/from\s+["'][^"']*(?:apps|consumer|projection|contracts)\//])) {
      forbidden.push(hit);
    }
  }
  record(
    "prism-import-boundary",
    "Prism Core import boundary",
    forbidden.length ? "fail" : "pass",
    forbidden.length
      ? "src/prism imports app, consumer, projection, or contract layers."
      : "src/prism stays below app, consumer, projection, and contract layers.",
    forbidden
  );
}

async function runResidualRegisterCheck() {
  const diagnostics = [];
  if (residualRegister.schema !== "semantic-boundary-residuals@1") diagnostics.push(`${residualRegisterPath}: unsupported schema.`);
  diagnostics.push(...validateResidualEntries("allowedPrismMirrors", residualRegister.allowedPrismMirrors));
  diagnostics.push(...validateResidualEntries("parserObjectDefinitions", residualRegister.parserObjectDefinitions));
  diagnostics.push(...validateParserObjectDefinitionEntries(residualRegister.parserObjectDefinitions));
  diagnostics.push(...validateResidualEntries("parserProtocolTokens", residualRegister.parserProtocolTokens));
  diagnostics.push(...validateParserProtocolTokenEntries(residualRegister.parserProtocolTokens));
  diagnostics.push(...validateResidualEntries("legacyBusinessResiduals", residualRegister.legacyBusinessResiduals));
  const ids = [
    ...(residualRegister.allowedPrismMirrors ?? []),
    ...(residualRegister.parserObjectDefinitions ?? []),
    ...(residualRegister.parserProtocolTokens ?? []),
    ...(residualRegister.legacyBusinessResiduals ?? [])
  ].map((entry) => entry?.id).filter(Boolean);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  for (const id of unique(duplicateIds)) diagnostics.push(`${residualRegisterPath}: duplicate id ${id}.`);
  record(
    "semantic-residual-register",
    "Semantic residual register",
    diagnostics.length ? "fail" : "pass",
    diagnostics.length
      ? diagnostics.join(" ")
      : `Residual register is valid: ${(residualRegister.allowedPrismMirrors ?? []).length} Prism provenance mirrors, ${(residualRegister.parserObjectDefinitions ?? []).length} parser object definitions, ${(residualRegister.parserProtocolTokens ?? []).length} parser protocol tokens, and ${(residualRegister.legacyBusinessResiduals ?? []).length} parser/core residuals.`,
    diagnostics.map((text) => ({ path: residualRegisterPath, line: 1, text }))
  );
}

async function runParserObjectDefinitionOwnershipCheck() {
  const source = await readText("src/parser/registries.ts");
  const definitions = parserObjectDefinitionHits(source);
  const registered = definitions.filter((hit) => matchesParserObjectDefinitionEntry(hit));
  const unregistered = definitions.filter((hit) => !matchesParserObjectDefinitionEntry(hit));
  record(
    "parser-object-definition-ownership",
    "Parser object definition ownership",
    unregistered.length ? "fail" : registered.length ? "warn" : "pass",
    unregistered.length
      ? `Found ${unregistered.length} parser-owned object definitions without migration entries in ${residualRegisterPath}.`
      : registered.length
        ? `Registered compatibility debt: ${registered.length} parser object definition hits across ${registeredIdsForHits(registered, residualRegister.parserObjectDefinitions).length} migration entries. Strict mode will fail only for unregistered parser object definitions.`
        : "No parser-owned default object definitions were found.",
    [
      ...unregistered,
      ...registered.map((hit) => withResidualMetadata(hit, residualRegister.parserObjectDefinitions))
    ]
  );
}

async function runParserProtocolTokenOwnershipCheck() {
  const hits = [];
  for (const file of parserFiles) {
    const source = await readText(file);
    hits.push(...parserProtocolTokenHits(file, source));
  }
  const registered = hits.filter((hit) => matchesParserProtocolTokenEntry(hit));
  const unregistered = hits.filter((hit) => !matchesParserProtocolTokenEntry(hit));
  record(
    "parser-protocol-token-ownership",
    "Parser protocol token ownership",
    unregistered.length ? "fail" : registered.length ? "warn" : "pass",
    unregistered.length
      ? `Found ${unregistered.length} parser protocol token hits without migration entries in ${residualRegisterPath}.`
      : registered.length
        ? `Registered compatibility debt: ${registered.length} parser protocol token hits across ${registeredParserProtocolTokensForHits(registered).length} migration entries. Strict mode will fail only for unregistered parser protocol tokens.`
        : "No parser-owned protocol tokens were found.",
    [
      ...unregistered,
      ...registered.map((hit) => withParserProtocolTokenMetadata(hit))
    ].slice(0, 40)
  );
}

async function runPrismDomainKeywordCheck() {
  const patterns = [
    /finance/i,
    /walletSummary/,
    /walletConfig/,
    /projectSummary/,
    /projectConfig/,
    /livingCost/i,
    /贷款/,
    /还款/,
    /转账/,
    /生活成本/,
    /项目成本/,
    /预算/,
    /#记账/,
    /钱包对象/,
    /项目对象/
  ];
  const hits = [];
  for (const file of prismFiles) {
    const source = await readText(file);
    hits.push(...lineHits(file, source, patterns));
  }
  const unexpected = hits.filter((hit) => !isAllowedPrismDomainMirror(hit));
  record(
    "prism-domain-keywords",
    "Prism Core app semantics",
    unexpected.length ? "fail" : "pass",
    unexpected.length
      ? "src/prism contains app business keywords outside the approved parser-provenance mirror."
      : hits.length
        ? `Only approved parser-provenance mirrors appear in src/prism; no app business policy is used for Prism filtering or grouping. Registered mirrors: ${registeredIdsForHits(hits, residualRegister.allowedPrismMirrors).join(", ")}.`
        : "No app business keywords appear in src/prism.",
    unexpected.length ? unexpected : hits.map((hit) => withResidualMetadata(hit, residualRegister.allowedPrismMirrors))
  );
}

async function runParserProtocolDocumentationCheck() {
  const parserSource = [
    await readText("src/parser/markdown-parser.ts"),
    await readText("src/parser/registries.ts")
  ].join("\n");
  const docs = [
    await readText("docs/concepts/semantic-system.md"),
    await readText("docs/user-guide.md"),
    await readText("docs/templates/atom-contract-rfc.md")
  ].join("\n");
  const protocols = [
    { token: "#记账", parserPattern: /#记账|\\u8bb0\\u8d26|记账/, docPattern: /#记账/ },
    { token: "BILL", parserPattern: /\bBILL\b/, docPattern: /\bBILL\b/ },
    { token: "LIFE", parserPattern: /\bLIFE\b/, docPattern: /\bLIFE\b/ },
    { token: "MULTI", parserPattern: /\bMULTI\b/, docPattern: /\bMULTI\b/ },
    { token: "SOURCE", parserPattern: /\bSOURCE\b/, docPattern: /\bSOURCE\b/ },
    { token: "REPAY", parserPattern: /\bREPAY\b|还款/, docPattern: /\bREPAY\b|还款/ }
  ].filter((protocol) => protocol.parserPattern.test(parserSource));

  const missing = protocols.filter((protocol) => !protocol.docPattern.test(docs));
  record(
    "parser-protocol-docs",
    "Parser protocol documentation",
    missing.length ? "fail" : "pass",
    missing.length
      ? `Parser protocol tokens missing from semantic docs/RFC: ${missing.map((item) => item.token).join(", ")}.`
      : `Parser protocol tokens are documented: ${protocols.map((item) => item.token).join(", ")}.`,
    missing.map((item) => ({ path: "src/parser/markdown-parser.ts", line: 1, text: item.token }))
  );
}

async function runProjectionVersionCoverageCheck() {
  const constants = await readText("src/constants.ts");
  const keys = parseConstObjectKeys(constants, "PROJECTION_VERSIONS");
  const builtin = await readText("src/projection/builtin-projections.ts");
  const namespaces = unique([...builtin.matchAll(/projectionVersion\(["']([A-Za-z0-9]+)["']\)/g)].map((match) => match[1]));
  const missing = namespaces.filter((namespace) => !keys.includes(namespace));
  const unversioned = [];
  for (const file of projectionFiles) {
    const source = await readText(file);
    unversioned.push(...lineHits(file, source, [/version:\s*["'`]/]).filter((hit) => {
      return !/projectionVersion\(|PROJECTION_VERSIONS/.test(hit.text);
    }));
  }
  record(
    "projection-version-coverage",
    "Projection version coverage",
    missing.length || unversioned.length ? "fail" : "pass",
    missing.length || unversioned.length
      ? `Projection namespaces without PROJECTION_VERSIONS coverage: ${missing.join(", ") || "none"}.`
      : `Projection namespaces are covered by PROJECTION_VERSIONS: ${namespaces.join(", ")}.`,
    [
      ...missing.map((namespace) => ({ path: "src/projection/builtin-projections.ts", line: 1, text: namespace })),
      ...unversioned
    ]
  );
}

async function runContractVersionCoverageCheck() {
  const constants = await readText("src/constants.ts");
  const keys = parseConstObjectKeys(constants, "CONTRACT_VERSIONS");
  const versionHits = [];
  for (const file of governedContractFiles()) {
    const source = await readText(file);
    versionHits.push(...lineHits(file, source, [/version:\s*["'`]/]));
  }
  const ungoverned = versionHits.filter((hit) => {
    return !/CONTRACT_VERSIONS|PARSER_VERSION|PROJECTION_VERSIONS|projectionVersion\(/.test(hit.text);
  });
  record(
    "contract-version-coverage",
    "Contract version coverage",
    ungoverned.length ? "fail" : "pass",
    ungoverned.length
      ? "Contract/application version declarations must use CONTRACT_VERSIONS, PARSER_VERSION, PROJECTION_VERSIONS, or projectionVersion()."
      : `Contract version declarations are tied to governed constants. CONTRACT_VERSIONS keys: ${keys.join(", ")}.`,
    ungoverned
  );
}

function governedContractFiles() {
  return unique([...contractFiles, ...appFiles].filter((file) => {
    return file === "src/contracts/builtin-contracts.ts"
      || file === "src/contracts/application-contracts.ts"
      || /\/contract\.ts$/.test(file)
      || /\/contracts\/runtime\.ts$/.test(file);
  }));
}

async function runAppPresetBoundaryCheck() {
  const presetFiles = appFiles.filter((file) => file.endsWith("/presets.ts"));
  const coreOnlyPatterns = [
    /recordTraces/,
    /facetBuckets/,
    /diagnostics/,
    /provenance/,
    /atomId/,
    /sourceHash/,
    /parserVersion/,
    /schemaVersion/,
    /createdAt/,
    /updatedAt/
  ];
  const badLocations = [];
  const coreOnlyHits = [];
  for (const file of appFiles) {
    const source = await readText(file);
    for (const hit of lineHits(file, source, [/PRISM_PRESET_SCHEMA_V1/])) {
      if (!file.endsWith("/presets.ts")) badLocations.push(hit);
    }
  }
  for (const file of presetFiles) {
    const source = await readText(file);
    coreOnlyHits.push(...lineHits(file, source, coreOnlyPatterns));
  }
  record(
    "app-preset-boundary",
    "App-owned Prism presets",
    badLocations.length || coreOnlyHits.length ? "fail" : "pass",
    badLocations.length || coreOnlyHits.length
      ? "App Prism presets must stay in app-owned presets.ts files and must not write executor/runtime-only fields."
      : `App-owned Prism presets are isolated in presets.ts and only declare PrismSpec fields (${presetFiles.length} files).`,
    [...badLocations, ...coreOnlyHits]
  );
}

async function runLegacyResidualsCheck() {
  const patterns = [
    /finance/i,
    /walletSummary/,
    /projectSummary/,
    /livingCost/i,
    /贷款/,
    /还款/,
    /转账/,
    /生活成本/,
    /项目成本/,
    /预算/,
    /钱包/,
    /项目/
  ];
  const hits = [];
  for (const file of [...parserFiles, ...coreFiles]) {
    const source = await readText(file);
    hits.push(...lineHits(file, source, patterns));
  }
  const residualHits = hits.filter((hit) => !matchesParserObjectDefinitionEntry(hit) && !matchesParserProtocolTokenEntry(hit));
  const registered = residualHits.filter((hit) => matchesResidualEntry(hit, residualRegister.legacyBusinessResiduals));
  const unregistered = residualHits.filter((hit) => !matchesResidualEntry(hit, residualRegister.legacyBusinessResiduals));
  record(
    "legacy-core-parser-business-residuals",
    "Registered parser/core business residuals",
    unregistered.length ? "fail" : registered.length ? "warn" : "pass",
    unregistered.length
      ? `Found ${unregistered.length} unregistered parser/core business residuals. Add a migration target to ${residualRegisterPath} or move the logic out of parser/core.`
      : registered.length
        ? `Registered compatibility debt: ${registered.length} parser/core residual hits across ${registeredIdsForHits(registered, residualRegister.legacyBusinessResiduals).length} migration entries. Strict mode will fail only for unregistered parser/core residuals.`
        : "No parser/core business residuals were found.",
    [
      ...unregistered,
      ...registered.map((hit) => withResidualMetadata(hit, residualRegister.legacyBusinessResiduals))
    ].slice(0, 20)
  );
}

function isAllowedPrismDomainMirror(hit) {
  return matchesResidualEntry(hit, residualRegister.allowedPrismMirrors);
}

function matchesParserObjectDefinitionEntry(hit) {
  return matchesResidualEntry(hit, residualRegister.parserObjectDefinitions);
}

function matchesParserProtocolTokenEntry(hit) {
  if (!hit?.token) {
    return parserProtocolTokensForLine(hit.path, hit.text).some((token) => registeredParserProtocolTokens().includes(token));
  }
  return registeredParserProtocolTokens().includes(hit.token);
}

function validateResidualEntries(field, entries) {
  const diagnostics = [];
  if (!Array.isArray(entries)) return [`${residualRegisterPath}: ${field} must be an array.`];
  for (const [index, entry] of entries.entries()) {
    const prefix = `${residualRegisterPath}: ${field}[${index}]`;
    if (!entry || typeof entry !== "object") {
      diagnostics.push(`${prefix} must be an object.`);
      continue;
    }
    for (const key of ["id", "path", "contains", "reason", "migrationTarget"]) {
      if (typeof entry[key] !== "string" || !entry[key].trim()) diagnostics.push(`${prefix}.${key} must be a non-empty string.`);
    }
  }
  return diagnostics;
}

function validateParserObjectDefinitionEntries(entries) {
  const diagnostics = [];
  if (!Array.isArray(entries)) return diagnostics;
  for (const [index, entry] of entries.entries()) {
    const prefix = `${residualRegisterPath}: parserObjectDefinitions[${index}]`;
    if (!entry || typeof entry !== "object") continue;
    if (typeof entry.objectType !== "string" || !entry.objectType.trim()) {
      diagnostics.push(`${prefix}.objectType must be a non-empty string.`);
    }
    if (!Array.isArray(entry.supertags) || !entry.supertags.length || entry.supertags.some((tag) => typeof tag !== "string" || !tag.trim())) {
      diagnostics.push(`${prefix}.supertags must be a non-empty string array.`);
    }
  }
  return diagnostics;
}

function validateParserProtocolTokenEntries(entries) {
  const diagnostics = [];
  if (!Array.isArray(entries)) return diagnostics;
  for (const [index, entry] of entries.entries()) {
    const prefix = `${residualRegisterPath}: parserProtocolTokens[${index}]`;
    if (!entry || typeof entry !== "object") continue;
    if (typeof entry.token !== "string" || !entry.token.trim()) {
      diagnostics.push(`${prefix}.token must be a non-empty string.`);
    }
    if (!Array.isArray(entry.aliases) || !entry.aliases.length || entry.aliases.some((alias) => typeof alias !== "string" || !alias.trim())) {
      diagnostics.push(`${prefix}.aliases must be a non-empty string array.`);
    }
  }
  return diagnostics;
}

function registeredParserProtocolTokens() {
  return (residualRegister.parserProtocolTokens ?? [])
    .map((entry) => entry?.token)
    .filter(Boolean)
    .sort();
}

function registeredParserProtocolTokensForHits(hits) {
  return unique(hits.map((hit) => hit.token).filter(Boolean));
}

function registeredIdsForHits(hits, entries) {
  const ids = [];
  for (const hit of hits) {
    const entry = matchingResidualEntry(hit, entries);
    if (entry?.id) ids.push(entry.id);
  }
  return unique(ids);
}

function matchesResidualEntry(hit, entries = []) {
  return !!matchingResidualEntry(hit, entries);
}

function matchingResidualEntry(hit, entries = []) {
  return entries.find((entry) => hit.path === entry.path && hit.text.includes(entry.contains));
}

function withResidualMetadata(hit, entries = []) {
  const entry = matchingResidualEntry(hit, entries);
  if (!entry) return hit;
  return {
    ...hit,
    residualId: entry.id,
    reason: entry.reason,
    migrationTarget: entry.migrationTarget,
    objectType: entry.objectType,
    token: hit.token ?? entry.token
  };
}

function withParserProtocolTokenMetadata(hit) {
  const entry = (residualRegister.parserProtocolTokens ?? []).find((item) => item.token === hit.token);
  if (!entry) return hit;
  return {
    ...hit,
    residualId: entry.id,
    reason: entry.reason,
    migrationTarget: entry.migrationTarget,
    token: entry.token
  };
}

async function listSourceFiles(relativeDir) {
  const absolute = path.join(pluginRoot, relativeDir);
  try {
    await stat(absolute);
  } catch {
    return [];
  }
  const result = [];
  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const absolutePath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === "dist") continue;
        await walk(absolutePath);
      } else if (entry.isFile() && /\.(ts|tsx|js|mjs)$/.test(entry.name)) {
        result.push(relative(absolutePath));
      }
    }
  }
  await walk(absolute);
  return result.sort();
}

async function readText(relativePath) {
  return readFile(path.join(pluginRoot, relativePath), "utf8");
}

function lineHits(relativePath, source, patterns) {
  const hits = [];
  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const text = lines[index];
    if (patterns.some((pattern) => pattern.test(text))) {
      hits.push({ path: relativePath, line: index + 1, text: text.trim() });
    }
  }
  return hits;
}

function parserObjectDefinitionHits(source) {
  return lineHits("src/parser/registries.ts", source, [
    /registry\.register\(\{\s*objectType:\s*["'][^"']+["'],\s*supertags:\s*\[/
  ]);
}

function parserProtocolTokenHits(relativePath, source) {
  const hits = [];
  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const text = lines[index];
    for (const token of parserProtocolTokensForLine(relativePath, text)) {
      hits.push({ path: relativePath, line: index + 1, text: text.trim(), token });
    }
  }
  return hits;
}

function parserProtocolTokensForLine(relativePath, text) {
  if (!relativePath?.startsWith("src/parser/")) return [];
  const tokens = [];
  const line = String(text ?? "");
  if (/(#记账|\\u8bb0\\u8d26|记账)/.test(line)) tokens.push("#记账");
  if (/\bBILL\b/.test(line)) tokens.push("BILL");
  if (/\bLIFE\b/.test(line)) tokens.push("LIFE");
  if (/\bMULTI\b/.test(line)) tokens.push("MULTI");
  if (/\bSOURCE\b/.test(line)) tokens.push("SOURCE");
  if (/(?:REPAY|还款)\s*:/.test(line) || (/\bREPAY\b/.test(line) && /还款/.test(line))) tokens.push("REPAY/还款");
  return unique(tokens);
}

function parseConstObjectKeys(source, name) {
  const match = source.match(new RegExp(`export const ${name}\\s*=\\s*\\{([\\s\\S]*?)\\}\\s+as const`));
  if (!match) return [];
  return unique([...match[1].matchAll(/^\s*([A-Za-z0-9_]+):/gm)].map((item) => item[1])).sort();
}

function unique(values) {
  return [...new Set(values)].sort();
}

function record(id, label, status, detail, evidence = []) {
  const normalizedEvidence = uniqueEvidence(evidence).map((item) => ({
    path: item.path,
    line: item.line,
    text: item.text,
    ...(item.token ? { token: item.token } : {}),
    ...(item.objectType ? { objectType: item.objectType } : {}),
    ...(item.residualId ? { residualId: item.residualId } : {}),
    ...(item.reason ? { reason: item.reason } : {}),
    ...(item.migrationTarget ? { migrationTarget: item.migrationTarget } : {})
  }));
  checks.push({
    id,
    label,
    status,
    detail,
    evidence: normalizedEvidence,
    warningGroups: status === "warn" ? warningGroupsForEvidence(normalizedEvidence) : []
  });
}

function uniqueEvidence(evidence) {
  const seen = new Set();
  const result = [];
  for (const item of evidence) {
    const key = [
      item.path,
      item.line,
      item.text,
      item.token ?? "",
      item.residualId ?? ""
    ].join("\u0000");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function warningGroupsForEvidence(evidence) {
  const groups = new Map();
  for (const item of evidence.filter((entry) => entry.residualId)) {
    const current = groups.get(item.residualId) ?? {
      id: item.residualId,
      token: item.token,
      objectType: item.objectType,
      reason: item.reason,
      migrationTarget: item.migrationTarget,
      hitCount: 0,
      evidence: []
    };
    current.hitCount += 1;
    current.evidence.push({ path: item.path, line: item.line, text: item.text, ...(item.token ? { token: item.token } : {}) });
    groups.set(item.residualId, current);
  }
  return [...groups.values()].sort((left, right) => left.id.localeCompare(right.id));
}

function buildWarningSummary(checks) {
  const warningChecks = checks.filter((check) => check.status === "warn");
  const groups = warningChecks.flatMap((check) => (check.warningGroups ?? []).map((group) => ({
    checkId: check.id,
    checkLabel: check.label,
    ...group
  })));
  return {
    totalWarningChecks: warningChecks.length,
    registeredWarningGroups: groups.length,
    unregisteredWarningEvidence: warningChecks.flatMap((check) => check.evidence.filter((item) => !item.residualId)).length,
    interpretation: warningChecks.length
      ? "Warnings are registered compatibility debt. Strict mode fails only when unregistered semantic residuals are introduced."
      : "No semantic boundary warnings.",
    groups
  };
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin Semantic Boundary Audit",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Strict: ${report.strict ? "yes" : "no"}`,
    `- Summary: ${report.summary.passed}/${report.summary.total} pass, ${report.summary.warned} warn, ${report.summary.failed} fail`,
    `- Warning interpretation: ${report.warningSummary.interpretation}`,
    "",
    "| Status | Check | Detail |",
    "|---|---|---|"
  ];
  for (const check of report.checks) {
    lines.push(`| ${check.status} | ${check.label} | ${escapeMarkdown(check.detail)} |`);
  }
  if (report.warningSummary.groups.length) {
    lines.push("");
    lines.push("## Registered Warning Groups");
    lines.push("");
    lines.push("| Check | Group | Hits | Migration target |");
    lines.push("|---|---|---:|---|");
    for (const group of report.warningSummary.groups) {
      const label = group.token ? `${group.id} (${group.token})` : group.objectType ? `${group.id} (${group.objectType})` : group.id;
      lines.push(`| ${escapeMarkdown(group.checkLabel)} | ${escapeMarkdown(label)} | ${group.hitCount} | ${escapeMarkdown(group.migrationTarget ?? "")} |`);
    }
  }
  lines.push("");
  for (const check of report.checks.filter((item) => item.evidence.length)) {
    lines.push(`## ${check.label}`);
    lines.push("");
    if ((check.warningGroups ?? []).length) {
      for (const group of check.warningGroups) {
        const label = group.token ? `${group.id} (${group.token})` : group.objectType ? `${group.id} (${group.objectType})` : group.id;
        lines.push(`### ${escapeMarkdown(label)}`);
        lines.push("");
        if (group.reason) lines.push(`- Reason: ${escapeMarkdown(group.reason)}`);
        if (group.migrationTarget) lines.push(`- Migration target: ${escapeMarkdown(group.migrationTarget)}`);
        lines.push(`- Hits: ${group.hitCount}`);
        for (const item of group.evidence) {
          const token = item.token ? ` token ${item.token}` : "";
          lines.push(`  - \`${item.path}:${item.line}\`${token} ${escapeMarkdown(item.text)}`);
        }
        lines.push("");
      }
    } else {
      for (const item of check.evidence) {
        const metadata = [item.token ? `token ${item.token}` : "", item.residualId ? `residual ${item.residualId}` : ""].filter(Boolean).join(", ");
        const suffix = metadata ? ` (${metadata})` : "";
        lines.push(`- \`${item.path}:${item.line}\`${suffix} ${escapeMarkdown(item.text)}`);
      }
    }
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function escapeMarkdown(value) {
  return String(value).replace(/\|/g, "\\|");
}

function relative(absolutePath) {
  return path.relative(pluginRoot, absolutePath).replace(/\\/g, "/");
}

function parseArgs(argv) {
  const result = { strict: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") result.json = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--strict") result.strict = true;
  }
  return result;
}
