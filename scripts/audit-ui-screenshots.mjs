import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { validateDiagnosticsCompanion } from "./diagnostics-companion-validation.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(pluginRoot, "..");
const args = parseArgs(process.argv.slice(2));
const date = args.date ?? todayIsoDate();
const screenshotRoot = path.resolve(args.root ?? path.join(repoRoot, "reports", "plugin-ui-parity"));
const legacyDir = path.join(screenshotRoot, "legacy");
const pluginDir = path.join(screenshotRoot, "plugin");
const diffDir = path.join(screenshotRoot, "diff-notes");
const mdOut = path.resolve(args.md ?? path.join(repoRoot, "reports", `plugin-ui-parity-screenshot-audit-${date}.md`));
const jsonOut = path.resolve(args.json ?? path.join(repoRoot, "reports", `plugin-ui-parity-screenshot-audit-${date}.json`));
const metricReportPath = path.resolve(args.metricReport ?? path.join(repoRoot, "reports", "plugin-js-parity-2026-05-12.json"));
const legacyViewcorePath = path.resolve(args.legacyViewcore ?? path.join(repoRoot, "reports", "legacy-js-viewcore-baseline-2026-05-12.json"));
const packageJson = JSON.parse(await readFile(path.join(pluginRoot, "package.json"), "utf8"));
const metricReport = await readOptionalJson(metricReportPath);
const legacyViewcore = await readOptionalJson(legacyViewcorePath);

const requiredViews = [
  {
    priority: "P0",
    id: "wallet-collection",
    label: "Wallet collection",
    file: "wallet-collection.png",
    requiresMobile: true,
    metricIds: ["wallet.count", "wallet.totalBalance", "wallet.cash.balance"],
    legacyViews: ["ViewKit", "FinanceCore"]
  },
  {
    priority: "P0",
    id: "wallet-profile",
    label: "Wallet profile",
    file: "wallet-profile-credit-card.png",
    requiresMobile: true,
    metricIds: ["wallet.credit.balance", "wallet.credit.transactions"],
    legacyViews: ["WalletProfile"]
  },
  {
    priority: "P0",
    id: "finance-analysis",
    label: "Finance analysis",
    file: "finance-analysis.png",
    requiresMobile: true,
    metricIds: ["finance.income", "finance.expense", "finance.net", "finance.daily.2026-05-11", "finance.daily.2026-05-20"],
    legacyViews: ["ViewKit", "FinanceCore"]
  },
  {
    priority: "P0",
    id: "living-cost",
    label: "Living cost",
    file: "living-cost.png",
    requiresMobile: true,
    metricIds: ["living.count", "living.totalDays", "living.totalAmount"],
    legacyViews: ["ViewKit", "FinanceCore"]
  },
  {
    priority: "P1",
    id: "person-profile",
    label: "Person profile",
    file: "person-profile-xiaoming.png",
    requiresMobile: false,
    metricIds: ["person.xiaoming.events", "person.xiaoming.time"],
    legacyViews: ["PersonProfile"]
  },
  {
    priority: "P1",
    id: "project-profile",
    label: "Project profile",
    file: "project-profile-acceptance.png",
    requiresMobile: false,
    metricIds: ["project.acceptance.transactions", "project.acceptance.amount"],
    legacyViews: ["ProjectProfile"]
  },
  {
    priority: "P1",
    id: "diary-profile",
    label: "Diary profile",
    file: "diary-profile-acceptance.png",
    requiresMobile: true,
    metricIds: [],
    legacyViews: ["DiaryProfile", "ViewKit", "ViewQuery"]
  },
  {
    priority: "P1",
    id: "event-stream",
    label: "Event stream",
    file: "event-stream.png",
    requiresMobile: true,
    metricIds: [],
    legacyViews: ["DiaryProfile", "ViewKit", "ViewQuery"]
  },
  {
    priority: "P1",
    id: "calendar-heatmap",
    label: "Calendar heatmap",
    file: "calendar-heatmap.png",
    requiresMobile: true,
    metricIds: [],
    legacyViews: ["CalendarHeatmap", "ViewKit", "ViewQuery"]
  },
  {
    priority: "P1",
    id: "emotion-chart",
    label: "Emotion chart",
    file: "emotion-chart.png",
    requiresMobile: true,
    metricIds: [],
    legacyViews: ["EmotionChart", "ViewKit", "ViewQuery"]
  }
];

const pluginOnlyViews = [
  {
    priority: "P0",
    id: "prism-view",
    label: "Prism view",
    file: "prism-view.jpg",
    requiresTablet: true,
    requiresMobile: true,
    allowVerticalScrollbar: true,
    purpose: "New declarative tag/link facet result surface."
  },
  {
    priority: "P0",
    id: "prism-heatmap",
    label: "Prism Heatmap",
    file: "prism-heatmap.jpg",
    requiresTablet: true,
    requiresMobile: true,
    allowVerticalScrollbar: true,
    purpose: "Single-series heatmap with visible-period source evidence."
  },
  {
    priority: "P0",
    id: "prism-builder",
    label: "Prism Builder",
    file: "prism-builder.jpg",
    requiresTablet: true,
    requiresMobile: true,
    purpose: "New guided tag/link filter and aggregation configuration surface."
  },
  {
    priority: "P0",
    id: "workflow-shell",
    label: "Insert/Create Workflow Shell",
    file: "workflow-shell.jpg",
    requiresTablet: true,
    requiresMobile: true,
    purpose: "Shared bounded selection and configuration shell for insert and create workflows."
  }
];

const viewportDimensions = {
  desktop: { width: 1550, height: 830 },
  tablet: { width: 900, height: 900 },
  mobile: { width: 430, height: 860 }
};

const companionFiles = [
  {
    id: "diagnostics",
    label: "Plugin runtime diagnostics",
    file: `diagnostics-${versionSlug(packageJson.version)}.json`,
    directory: "plugin"
  }
];

const directories = await Promise.all([
  inspectDirectory("legacy", legacyDir),
  inspectDirectory("plugin", pluginDir),
  inspectDirectory("diff-notes", diffDir)
]);

const views = [];
for (const view of requiredViews) {
  const legacy = await inspectFile(path.join(legacyDir, view.file));
  const plugin = await inspectFile(path.join(pluginDir, view.file));
  const viewport = {
    desktop: {
      legacy: await inspectViewportFile(legacyDir, view.file, "desktop", { allowRoot: true }),
      plugin: await inspectViewportFile(pluginDir, view.file, "desktop", { allowRoot: true })
    },
    tablet: {
      required: view.requiresTablet !== false,
      legacy: await inspectViewportFile(legacyDir, view.file, "tablet", { allowRoot: false }),
      plugin: await inspectViewportFile(pluginDir, view.file, "tablet", { allowRoot: false })
    },
    mobile: {
      required: view.requiresMobile,
      legacy: await inspectViewportFile(legacyDir, view.file, "mobile", { allowRoot: false }),
      plugin: await inspectViewportFile(pluginDir, view.file, "mobile", { allowRoot: false })
    }
  };
  const diffNote = await inspectFile(path.join(diffDir, `${view.id}.md`));
  const viewRow = {
    ...view,
    legacy,
    plugin,
    viewport,
    metricChecks: findMetricChecks(view.metricIds),
    legacyBaseline: findLegacyBaseline(view.legacyViews),
    diffNote: {
      path: diffNote.path,
      exists: diffNote.exists,
      status: "blocked"
    }
  };
  viewRow.diffNote.status = getDiffStatus(viewRow);
  views.push(viewRow);
}

const featureViews = [];
for (const view of pluginOnlyViews) {
  featureViews.push({
    ...view,
    plugin: await inspectFile(path.join(pluginDir, view.file)),
    viewport: {
      desktop: {
        plugin: await inspectViewportFile(pluginDir, view.file, "desktop", { allowRoot: true, allowVerticalScrollbar: view.allowVerticalScrollbar })
      },
      tablet: {
        required: view.requiresTablet,
        plugin: await inspectViewportFile(pluginDir, view.file, "tablet", { allowRoot: false, allowVerticalScrollbar: view.allowVerticalScrollbar })
      },
      mobile: {
        required: view.requiresMobile,
        plugin: await inspectViewportFile(pluginDir, view.file, "mobile", { allowRoot: false, allowVerticalScrollbar: view.allowVerticalScrollbar })
      }
    }
  });
}

if (args.writeDiffNotes) {
  await writeDiffNotes(views, { force: args.forceDiffNotes });
}

const companions = [];
for (const companion of companionFiles) {
  const directory = companion.directory === "legacy" ? legacyDir : pluginDir;
  const filePath = path.join(directory, companion.file);
  const evidence = await inspectFile(filePath);
  companions.push({
    ...companion,
    evidence,
    validation: evidence.exists
      ? await validateDiagnosticsCompanion({
        filePath,
        pluginVersion: packageJson.version,
        repoRoot,
        pluginRoot,
        appOutputPath: args.appOutput
      })
      : { status: "missing", checks: [] }
  });
}

const summary = buildSummary(views, featureViews, directories, companions);
const report = {
  generatedAt: new Date().toISOString(),
  date,
  pluginVersion: packageJson.version,
  screenshotRoot: toRepoPath(screenshotRoot),
  status: summary.complete ? "complete" : "incomplete",
  summary,
  directories,
  views,
  featureViews,
  companions
};

await mkdir(path.dirname(mdOut), { recursive: true });
await writeFile(jsonOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(mdOut, renderMarkdown(report), "utf8");

const statusLine = [
  `UI screenshot audit: ${report.status.toUpperCase()}`,
  `plugin desktop ${summary.viewports.pluginDesktop.present}/${summary.viewports.pluginDesktop.total}`,
  `plugin tablet ${summary.viewports.pluginTablet.present}/${summary.viewports.pluginTablet.total}`,
  `plugin mobile required ${summary.viewports.pluginMobile.present}/${summary.viewports.pluginMobile.total}`,
  `new feature desktop ${summary.featureViewports.desktop.present}/${summary.featureViewports.desktop.total}`,
  `new feature tablet ${summary.featureViewports.tablet.present}/${summary.featureViewports.tablet.total}`,
  `new feature mobile ${summary.featureViewports.mobile.present}/${summary.featureViewports.mobile.total}`,
  `legacy desktop ${summary.viewports.legacyDesktop.present}/${summary.viewports.legacyDesktop.total}`,
  `legacy tablet ${summary.viewports.legacyTablet.present}/${summary.viewports.legacyTablet.total}`,
  `legacy mobile required ${summary.viewports.legacyMobile.present}/${summary.viewports.legacyMobile.total}`,
  `diff notes ${summary.diffNotes.present} present, ${summary.diffNotes.blocked} blocked, ${summary.diffNotes.missing} missing`,
  `companion validation ${summary.companions.valid}/${summary.companions.total} valid`
].join("; ");
console.log(statusLine);
console.log(`Markdown: ${toRepoPath(mdOut)}`);
console.log(`JSON: ${toRepoPath(jsonOut)}`);

if (args.strict && !summary.complete) {
  process.exitCode = 1;
}

function buildSummary(viewRows, featureRows, directoryRows, companionRows) {
  const pluginPresent = viewRows.filter((view) => view.plugin.exists).length;
  const legacyPresent = viewRows.filter((view) => view.legacy.exists).length;
  const pluginDesktopPresent = viewRows.filter((view) => view.viewport.desktop.plugin.exists).length;
  const legacyDesktopPresent = viewRows.filter((view) => view.viewport.desktop.legacy.exists).length;
  const tabletRequiredRows = viewRows.filter((view) => view.viewport.tablet.required);
  const pluginTabletPresent = tabletRequiredRows.filter((view) => view.viewport.tablet.plugin.valid).length;
  const legacyTabletPresent = tabletRequiredRows.filter((view) => view.viewport.tablet.legacy.valid).length;
  const mobileRequiredRows = viewRows.filter((view) => view.requiresMobile);
  const pluginMobilePresent = mobileRequiredRows.filter((view) => view.viewport.mobile.plugin.exists).length;
  const legacyMobilePresent = mobileRequiredRows.filter((view) => view.viewport.mobile.legacy.exists).length;
  const diffPresent = viewRows.filter((view) => view.diffNote.exists).length;
  const diffBlocked = viewRows.filter((view) => view.diffNote.status === "blocked" || view.diffNote.status === "present-blocked").length;
  const diffMissing = viewRows.filter((view) => view.diffNote.status === "missing").length;
  const directoriesPresent = directoryRows.filter((directory) => directory.exists).length;
  const companionPresent = companionRows.filter((companion) => companion.evidence.exists).length;
  const companionValid = companionRows.filter((companion) => companion.validation.status === "pass").length;
  const companionInvalid = companionRows.filter((companion) => companion.evidence.exists && companion.validation.status !== "pass").length;
  const featureDesktopPresent = featureRows.filter((view) => view.viewport.desktop.plugin.valid).length;
  const featureTabletRows = featureRows.filter((view) => view.viewport.tablet.required);
  const featureTabletPresent = featureTabletRows.filter((view) => view.viewport.tablet.plugin.valid).length;
  const featureMobileRows = featureRows.filter((view) => view.viewport.mobile.required);
  const featureMobilePresent = featureMobileRows.filter((view) => view.viewport.mobile.plugin.valid).length;
  const total = viewRows.length;
  return {
    complete:
      directoriesPresent === directoryRows.length &&
      pluginDesktopPresent === total &&
      legacyDesktopPresent === total &&
      pluginTabletPresent === tabletRequiredRows.length &&
      legacyTabletPresent === tabletRequiredRows.length &&
      pluginMobilePresent === mobileRequiredRows.length &&
      legacyMobilePresent === mobileRequiredRows.length &&
      diffMissing === 0 &&
      diffBlocked === 0 &&
      featureDesktopPresent === featureRows.length &&
      featureTabletPresent === featureTabletRows.length &&
      featureMobilePresent === featureMobileRows.length &&
      companionValid === companionRows.length,
    directories: {
      present: directoriesPresent,
      total: directoryRows.length
    },
    plugin: {
      present: pluginPresent,
      missing: total - pluginPresent,
      total
    },
    legacy: {
      present: legacyPresent,
      missing: total - legacyPresent,
      total
    },
    diffNotes: {
      present: diffPresent,
      missing: diffMissing,
      blocked: diffBlocked,
      total
    },
    viewports: {
      pluginDesktop: {
        present: pluginDesktopPresent,
        missing: total - pluginDesktopPresent,
        total
      },
      legacyDesktop: {
        present: legacyDesktopPresent,
        missing: total - legacyDesktopPresent,
        total
      },
      pluginTablet: {
        present: pluginTabletPresent,
        missing: tabletRequiredRows.length - pluginTabletPresent,
        total: tabletRequiredRows.length
      },
      legacyTablet: {
        present: legacyTabletPresent,
        missing: tabletRequiredRows.length - legacyTabletPresent,
        total: tabletRequiredRows.length
      },
      pluginMobile: {
        present: pluginMobilePresent,
        missing: mobileRequiredRows.length - pluginMobilePresent,
        total: mobileRequiredRows.length
      },
      legacyMobile: {
        present: legacyMobilePresent,
        missing: mobileRequiredRows.length - legacyMobilePresent,
        total: mobileRequiredRows.length
      }
    },
    featureViewports: {
      desktop: {
        present: featureDesktopPresent,
        missing: featureRows.length - featureDesktopPresent,
        total: featureRows.length
      },
      tablet: {
        present: featureTabletPresent,
        missing: featureTabletRows.length - featureTabletPresent,
        total: featureTabletRows.length
      },
      mobile: {
        present: featureMobilePresent,
        missing: featureMobileRows.length - featureMobilePresent,
        total: featureMobileRows.length
      }
    },
    companions: {
      present: companionPresent,
      missing: companionRows.length - companionPresent,
      valid: companionValid,
      invalid: companionInvalid,
      total: companionRows.length
    }
  };
}

async function writeDiffNotes(viewRows, options) {
  await mkdir(diffDir, { recursive: true });
  for (const view of viewRows) {
    if (view.diffNote.exists && !options.force) continue;
    await writeFile(path.resolve(repoRoot, view.diffNote.path), renderViewDiffNote(view), "utf8");
    view.diffNote.exists = true;
    view.diffNote.status = getDiffStatus(view);
  }
}

function getDiffStatus(view) {
  const ready = isDiffEvidenceReady(view);
  if (view.diffNote.exists && ready) return "present";
  if (view.diffNote.exists && !ready) return "present-blocked";
  if (!view.diffNote.exists && ready) return "missing";
  return "blocked";
}

function isDiffEvidenceReady(view) {
  return (
    view.viewport.desktop.plugin.exists &&
    view.viewport.desktop.legacy.exists &&
    (!view.viewport.tablet.required || (view.viewport.tablet.plugin.valid && view.viewport.tablet.legacy.valid)) &&
    (!view.requiresMobile || (view.viewport.mobile.plugin.exists && view.viewport.mobile.legacy.exists))
  );
}

async function inspectDirectory(id, directoryPath) {
  try {
    const info = await stat(directoryPath);
    return {
      id,
      path: toRepoPath(directoryPath),
      exists: info.isDirectory()
    };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return {
      id,
      path: toRepoPath(directoryPath),
      exists: false
    };
  }
}

async function readOptionalJson(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

function findMetricChecks(ids) {
  const checks = metricReport?.checks ?? [];
  return ids.map((id) => checks.find((check) => check.id === id) ?? {
    id,
    priority: "unknown",
    path: "",
    expected: undefined,
    actual: undefined,
    passed: false,
    missing: true
  });
}

function findLegacyBaseline(keys) {
  const scripts = legacyViewcore?.scripts ?? [];
  const viewBaselines = legacyViewcore?.views ?? {};
  return keys.map((key) => {
    const script = scripts.find((entry) => entry.key === key);
    const view = viewBaselines[key] ?? null;
    return {
      key,
      path: script?.path ? normalizeRepoPath(script.path) : null,
      sha256: script?.sha256 ?? null,
      featureComplete: view?.featureComplete ?? null,
      features: view?.features ?? null,
      missing: view?.missing ?? []
    };
  });
}

function summarizeChecks(checks) {
  return {
    total: checks.length,
    passed: checks.filter((check) => check.passed).length,
    failed: checks.filter((check) => !check.passed).length,
    missing: checks.filter((check) => check.missing).length
  };
}

async function inspectFile(filePath) {
  try {
    const data = await readFile(filePath);
    const info = await stat(filePath);
    return {
      path: toRepoPath(filePath),
      exists: true,
      bytes: info.size,
      sha256: createHash("sha256").update(data).digest("hex").toUpperCase(),
      dimensions: readImageDimensions(data)
    };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return {
      path: toRepoPath(filePath),
      exists: false
    };
  }
}

async function inspectViewportFile(directory, file, viewport, options = {}) {
  const parsed = path.parse(file);
  const candidates = [];
  if (options.allowRoot) candidates.push(path.join(directory, file));
  candidates.push(path.join(directory, viewport, file));
  candidates.push(path.join(directory, `${parsed.name}-${viewport}${parsed.ext}`));
  candidates.push(path.join(directory, `${parsed.name}.${viewport}${parsed.ext}`));

  for (const candidate of candidates) {
    const evidence = await inspectFile(candidate);
    if (evidence.exists) {
      return {
        ...evidence,
        valid: hasExpectedDimensions(evidence, viewport, options),
        expectedDimensions: viewportDimensions[viewport] ?? null,
        candidates: candidates.map(toRepoPath)
      };
    }
  }

  return {
    path: toRepoPath(candidates[0]),
    exists: false,
    valid: false,
    expectedDimensions: viewportDimensions[viewport] ?? null,
    candidates: candidates.map(toRepoPath)
  };
}

function hasExpectedDimensions(evidence, viewport, options = {}) {
  const expected = viewportDimensions[viewport];
  if (!expected) return evidence.exists;
  if (evidence.dimensions?.width === expected.width && evidence.dimensions?.height === expected.height) return true;
  return Boolean(
    options.allowVerticalScrollbar &&
    evidence.dimensions?.height === expected.height &&
    evidence.dimensions.width <= expected.width &&
    evidence.dimensions.width >= expected.width - 17
  );
}

function readPngDimensions(buffer) {
  const pngSignature = "89504e470d0a1a0a";
  if (buffer.length < 24 || buffer.subarray(0, 8).toString("hex") !== pngSignature) return null;
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

function readImageDimensions(buffer) {
  return readPngDimensions(buffer) ?? readJpegDimensions(buffer);
}

function readJpegDimensions(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  const sizeMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (sizeMarkers.has(marker)) {
      return {
        width: buffer.readUInt16BE(offset + 7),
        height: buffer.readUInt16BE(offset + 5)
      };
    }
    if (marker === 0xd9 || marker === 0xda) return null;
    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2) return null;
    offset += 2 + segmentLength;
  }
  return null;
}

function renderMarkdown(report) {
  const lines = [
    "# Plugin UI Parity Screenshot Audit",
    "",
    `- Date: ${report.date}`,
    `- Generated (UTC): ${report.generatedAt}`,
    `- Plugin version: ${report.pluginVersion}`,
    `- Screenshot root: \`${report.screenshotRoot}\``,
    `- Status: ${report.status.toUpperCase()}`,
    "",
    "## Summary",
    "",
    "| Area | Present | Missing | Blocked | Total |",
    "|---|---:|---:|---:|---:|",
    `| Directories | ${report.summary.directories.present} | ${report.summary.directories.total - report.summary.directories.present} | 0 | ${report.summary.directories.total} |`,
    `| Plugin desktop screenshots | ${report.summary.viewports.pluginDesktop.present} | ${report.summary.viewports.pluginDesktop.missing} | 0 | ${report.summary.viewports.pluginDesktop.total} |`,
    `| Plugin tablet screenshots (900x900) | ${report.summary.viewports.pluginTablet.present} | ${report.summary.viewports.pluginTablet.missing} | 0 | ${report.summary.viewports.pluginTablet.total} |`,
    `| Plugin mobile screenshots (required) | ${report.summary.viewports.pluginMobile.present} | ${report.summary.viewports.pluginMobile.missing} | 0 | ${report.summary.viewports.pluginMobile.total} |`,
    `| New feature desktop screenshots (1550x830) | ${report.summary.featureViewports.desktop.present} | ${report.summary.featureViewports.desktop.missing} | 0 | ${report.summary.featureViewports.desktop.total} |`,
    `| New feature tablet screenshots (900x900) | ${report.summary.featureViewports.tablet.present} | ${report.summary.featureViewports.tablet.missing} | 0 | ${report.summary.featureViewports.tablet.total} |`,
    `| New feature mobile screenshots (430x860) | ${report.summary.featureViewports.mobile.present} | ${report.summary.featureViewports.mobile.missing} | 0 | ${report.summary.featureViewports.mobile.total} |`,
    `| Legacy desktop screenshots | ${report.summary.viewports.legacyDesktop.present} | ${report.summary.viewports.legacyDesktop.missing} | 0 | ${report.summary.viewports.legacyDesktop.total} |`,
    `| Legacy tablet screenshots (900x900) | ${report.summary.viewports.legacyTablet.present} | ${report.summary.viewports.legacyTablet.missing} | 0 | ${report.summary.viewports.legacyTablet.total} |`,
    `| Legacy mobile screenshots (required) | ${report.summary.viewports.legacyMobile.present} | ${report.summary.viewports.legacyMobile.missing} | 0 | ${report.summary.viewports.legacyMobile.total} |`,
    `| Diff notes | ${report.summary.diffNotes.present} | ${report.summary.diffNotes.missing} | ${report.summary.diffNotes.blocked} | ${report.summary.diffNotes.total} |`,
    `| Companion evidence valid | ${report.summary.companions.valid} | ${report.summary.companions.missing} | ${report.summary.companions.invalid} | ${report.summary.companions.total} |`,
    "",
    "## Directory Structure",
    "",
    "| Directory | Status |",
    "|---|---|"
  ];

  for (const directory of report.directories) {
    lines.push(`| \`${directory.path}\` | ${directory.exists ? "present" : "missing"} |`);
  }

  lines.push(
    "",
    "## Screenshot Evidence",
    "",
    "| Scope | View | Legacy | Plugin | Plugin SHA256 | Plugin Dimensions | Diff Note |",
    "|---|---|---|---|---|---|---|"
  );

  for (const view of report.views) {
    lines.push([
      view.priority,
      view.label,
      formatEvidence(view.legacy),
      formatEvidence(view.plugin),
      view.plugin.sha256 ? `\`${view.plugin.sha256}\`` : "-",
      formatDimensions(view.plugin.dimensions),
      view.diffNote.status
    ].map((value) => `| ${value} `).join("") + "|");
  }

  lines.push(
    "",
    "## New Feature Evidence",
    "",
    "New Prism surfaces have no legacy equivalent. They are gated by current-plugin desktop, tablet and mobile evidence only. A scrollable surface may be narrower by the native vertical scrollbar width while preserving the configured height.",
    "",
    "| Scope | View | Purpose | Plugin Desktop | Plugin Tablet | Plugin Mobile |",
    "|---|---|---|---|---|---|"
  );

  for (const view of report.featureViews) {
    lines.push([
      view.priority,
      view.label,
      view.purpose,
      formatViewportEvidence(view.viewport.desktop.plugin),
      formatViewportEvidence(view.viewport.tablet.plugin),
      formatViewportEvidence(view.viewport.mobile.plugin)
    ].map((value) => `| ${value} `).join("") + "|");
  }

  lines.push(
    "",
    "## Viewport Coverage",
    "",
    "| Scope | View | Plugin Desktop | Plugin Tablet | Plugin Mobile | Legacy Desktop | Legacy Tablet | Legacy Mobile |",
    "|---|---|---|---|---|---|---|---|"
  );

  for (const view of report.views) {
    lines.push([
      view.priority,
      view.label,
      formatViewportEvidence(view.viewport.desktop.plugin),
      view.viewport.tablet.required ? formatViewportEvidence(view.viewport.tablet.plugin) : "not required for current tablet gate",
      view.requiresMobile ? formatViewportEvidence(view.viewport.mobile.plugin) : "not required for current mobile gate",
      formatViewportEvidence(view.viewport.desktop.legacy),
      view.viewport.tablet.required ? formatViewportEvidence(view.viewport.tablet.legacy) : "not required for current tablet gate",
      view.requiresMobile ? formatViewportEvidence(view.viewport.mobile.legacy) : "not required for current mobile gate"
    ].map((value) => `| ${value} `).join("") + "|");
  }

  lines.push(
    "",
    "## Companion Evidence",
    "",
    "| Item | File | File Status | Validation | SHA256 |",
    "|---|---|---|---|---|"
  );

  for (const companion of report.companions) {
    lines.push(`| ${companion.label} | \`${companion.evidence.path}\` | ${companion.evidence.exists ? "present" : "missing"} | ${companion.validation.status} | ${companion.evidence.sha256 ? `\`${companion.evidence.sha256}\`` : "-"} |`);
    if (companion.validation.checks.length) {
      lines.push("", `Validation checks for ${companion.label}:`, "");
      for (const check of companion.validation.checks) {
        lines.push(`- ${check.status.toUpperCase()} \`${check.id}\`: ${check.detail}`);
      }
    }
  }

  const missingLegacy = report.views.filter((view) => !view.legacy.exists);
  const missingPlugin = report.views.filter((view) => !view.plugin.exists);
  const missingPluginTablet = report.views.filter((view) => view.viewport.tablet.required && !view.viewport.tablet.plugin.valid);
  const missingLegacyTablet = report.views.filter((view) => view.viewport.tablet.required && !view.viewport.tablet.legacy.valid);
  const missingPluginMobile = report.views.filter((view) => view.requiresMobile && !view.viewport.mobile.plugin.exists);
  const missingLegacyMobile = report.views.filter((view) => view.requiresMobile && !view.viewport.mobile.legacy.exists);
  const missingDiff = report.views.filter((view) => view.diffNote.status === "missing");
  const blockedDiff = report.views.filter((view) => view.diffNote.status === "blocked" || view.diffNote.status === "present-blocked");
  const missingCompanions = report.companions.filter((companion) => !companion.evidence.exists);
  const invalidCompanions = report.companions.filter((companion) => companion.evidence.exists && companion.validation.status !== "pass");
  const missingFeatureDesktop = report.featureViews.filter((view) => !view.viewport.desktop.plugin.valid);
  const missingFeatureTablet = report.featureViews.filter((view) => view.viewport.tablet.required && !view.viewport.tablet.plugin.valid);
  const missingFeatureMobile = report.featureViews.filter((view) => view.viewport.mobile.required && !view.viewport.mobile.plugin.valid);

  lines.push("", "## Blocking Gaps", "");
  if (!missingLegacy.length && !missingPlugin.length && !missingDiff.length && !blockedDiff.length && !missingCompanions.length && !invalidCompanions.length
      && !missingFeatureDesktop.length && !missingFeatureTablet.length && !missingFeatureMobile.length) {
    lines.push("- None.");
  } else {
    for (const view of missingLegacy) {
      lines.push(`- Missing legacy screenshot: \`${view.legacy.path}\`.`);
    }
    for (const view of missingPlugin) {
      lines.push(`- Missing plugin screenshot: \`${view.plugin.path}\`.`);
    }
    for (const view of missingPluginTablet) {
      lines.push(`- Missing required plugin tablet screenshot for ${view.label}; accepted paths include \`${view.viewport.tablet.plugin.candidates[0]}\`.`);
    }
    for (const view of missingLegacyTablet) {
      lines.push(`- Missing required legacy tablet screenshot for ${view.label}; accepted paths include \`${view.viewport.tablet.legacy.candidates[0]}\`.`);
    }
    for (const view of missingPluginMobile) {
      lines.push(`- Missing required plugin mobile screenshot for ${view.label}; accepted paths include \`${view.viewport.mobile.plugin.candidates[0]}\`.`);
    }
    for (const view of missingLegacyMobile) {
      lines.push(`- Missing required legacy mobile screenshot for ${view.label}; accepted paths include \`${view.viewport.mobile.legacy.candidates[0]}\`.`);
    }
    for (const view of missingDiff) {
      lines.push(`- Missing diff note after both screenshots are available: \`${view.diffNote.path}\`.`);
    }
    if (blockedDiff.length) {
      lines.push(`- ${blockedDiff.length} diff note(s) are blocked until matching legacy and plugin screenshots both exist.`);
    }
    for (const companion of missingCompanions) {
      lines.push(`- Missing companion evidence: \`${companion.evidence.path}\`.`);
    }
    for (const companion of invalidCompanions) {
      const failures = companion.validation.checks.filter((check) => check.status === "fail").map((check) => check.id).join(", ");
      lines.push(`- Invalid companion evidence: \`${companion.evidence.path}\`; failed checks: ${failures}.`);
    }
    for (const view of missingFeatureDesktop) {
      lines.push(`- Missing valid desktop screenshot for new feature ${view.label}; expected \`${view.viewport.desktop.plugin.candidates[0]}\` at 1550x830.`);
    }
    for (const view of missingFeatureTablet) {
      lines.push(`- Missing valid tablet screenshot for new feature ${view.label}; expected \`${view.viewport.tablet.plugin.candidates[0]}\` at 900x900.`);
    }
    for (const view of missingFeatureMobile) {
      lines.push(`- Missing valid mobile screenshot for new feature ${view.label}; expected \`${view.viewport.mobile.plugin.candidates[0]}\` at 430x860.`);
    }
  }

  lines.push(
    "",
    "## Result",
    "",
    report.status === "complete"
      ? "Screenshot parity evidence is complete for the configured view set."
      : `Screenshot parity evidence is incomplete. Next steps: ${renderNextSteps({
      missingLegacy,
      missingPlugin,
      missingPluginTablet,
      missingLegacyTablet,
      missingPluginMobile,
      missingLegacyMobile,
      missingDiff,
      blockedDiff,
      missingCompanions,
      invalidCompanions,
      missingFeatureDesktop,
      missingFeatureTablet,
      missingFeatureMobile
      })}`,
    "",
    "Version note: this audit only changes reporting artifacts. It does not change plugin runtime behavior, parser output, contracts, projections, IndexedDB schema, or view model contracts, so no plugin alpha bump is required."
  );

  return `${lines.join("\n")}\n`;
}

function renderNextSteps({
  missingLegacy,
  missingPlugin,
  missingPluginTablet,
  missingLegacyTablet,
  missingPluginMobile,
  missingLegacyMobile,
  missingDiff,
  blockedDiff,
  missingCompanions,
  invalidCompanions,
  missingFeatureDesktop,
  missingFeatureTablet,
  missingFeatureMobile
}) {
  const steps = [];
  if (missingLegacy.length || missingLegacyTablet.length || missingLegacyMobile.length) {
    steps.push("capture old JS Dataview desktop/tablet/mobile screenshots into `reports/plugin-ui-parity/legacy/`");
  }
  if (missingPlugin.length) {
    steps.push("capture missing plugin desktop screenshots into `reports/plugin-ui-parity/plugin/`");
  }
  if (missingPluginTablet.length) {
    steps.push("capture missing plugin tablet screenshots into `reports/plugin-ui-parity/plugin/tablet/`");
  }
  if (missingPluginMobile.length) {
    steps.push("capture missing P0 plugin mobile screenshots into `reports/plugin-ui-parity/plugin/mobile/`");
  }
  if (missingDiff.length) {
    steps.push("create missing per-view diff notes");
  }
  if (blockedDiff.length) {
    steps.push("unblock diff notes by pairing each plugin screenshot with matching legacy screenshot evidence");
  }
  if (missingCompanions.length) {
    steps.push("archive the current plugin diagnostics companion file");
  }
  if (invalidCompanions.length) {
    steps.push("regenerate the diagnostics companion from the current app export and projection migration evidence");
  }
  if (missingFeatureDesktop.length || missingFeatureTablet.length || missingFeatureMobile.length) {
    steps.push("capture plugin-only feature desktop/tablet/mobile evidence");
  }
  return steps.length ? `${formatSentenceList(steps)}.` : "review the generated audit for any residual blocked evidence.";
}

function formatSentenceList(items) {
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function renderViewDiffNote(view) {
  const ready = isDiffEvidenceReady(view);
  const metricSummary = summarizeChecks(view.metricChecks);
  const lines = [
    `# ${view.label} UI Parity Diff Note`,
    "",
    `- Date: ${date}`,
    `- Scope: ${view.priority}`,
    `- Status: ${ready ? "READY_FOR_REVIEW" : "BLOCKED"}`,
    `- Legacy desktop: ${formatViewportEvidence(view.viewport.desktop.legacy)}`,
    `- Plugin desktop: ${formatViewportEvidence(view.viewport.desktop.plugin)}`,
    `- Legacy tablet: ${view.viewport.tablet.required ? formatViewportEvidence(view.viewport.tablet.legacy) : "not required for current tablet gate"}`,
    `- Plugin tablet: ${view.viewport.tablet.required ? formatViewportEvidence(view.viewport.tablet.plugin) : "not required for current tablet gate"}`,
    `- Legacy mobile: ${view.requiresMobile ? formatViewportEvidence(view.viewport.mobile.legacy) : "not required for current mobile gate"}`,
    `- Plugin mobile: ${view.requiresMobile ? formatViewportEvidence(view.viewport.mobile.plugin) : "not required for current mobile gate"}`,
    "",
    "## Data Metric Differences",
    "",
    metricReport
      ? `- Automated metric parity source: \`${toRepoPath(metricReportPath)}\` (${metricSummary.passed}/${metricSummary.total} checks passed for this view).`
      : `- Automated metric parity source missing: \`${toRepoPath(metricReportPath)}\`.`,
    "",
    "| Check ID | Path | Expected | Actual | Status |",
    "|---|---|---:|---:|---|"
  ];

  for (const check of view.metricChecks) {
    lines.push(`| \`${check.id}\` | \`${check.path || "-"}\` | ${formatValue(check.expected)} | ${formatValue(check.actual)} | ${check.passed ? "PASS" : "FAIL"} |`);
  }

  lines.push(
    "",
    metricSummary.failed === 0 && metricSummary.missing === 0
      ? "- No metric drift is currently recorded for this view in the automated parity report."
      : "- Metric drift or missing metric evidence is present; resolve that before marking this visual diff note accepted.",
    "",
    "## UI Module Differences",
    "",
    "- Legacy source/UI feature baseline:",
    ""
  );

  for (const baseline of view.legacyBaseline) {
    lines.push(`  - ${baseline.key}: ${baseline.path ? `\`${baseline.path}\`` : "missing"}, SHA256 ${baseline.sha256 ? `\`${baseline.sha256}\`` : "missing"}.`);
    if (baseline.features) {
      lines.push(`    Features: ${formatFeatureList(baseline.features)}.`);
    }
    if (baseline.featureComplete !== null) {
      lines.push(`    Feature baseline complete: ${baseline.featureComplete ? "yes" : "no"}${baseline.missing?.length ? `; missing ${baseline.missing.join(", ")}` : ""}.`);
    }
  }

  lines.push(
    "",
    ready
      ? "- TODO: Compare module order, shell density, cards, filter bars, list grouping, and empty/loading states against the screenshots."
      : "- Visual module comparison is blocked by missing screenshots, but the legacy source/UI feature baseline above is available.",
    "",
    "## Interaction Differences",
    "",
    ready
      ? "- TODO: Compare filter persistence, segmented controls, progressive loading, and expected drill-down/source evidence links."
      : "- Not evaluated. Missing screenshots prevent interaction parity review."
  );

  lines.push(
    "",
    "## Source Evidence Coverage",
    "",
    metricReport
      ? `- Metric parity report exists: \`${toRepoPath(metricReportPath)}\`.`
      : `- Metric parity report missing: \`${toRepoPath(metricReportPath)}\`.`,
    legacyViewcore
      ? `- Legacy ViewCore source baseline exists: \`${toRepoPath(legacyViewcorePath)}\`.`
      : `- Legacy ViewCore source baseline missing: \`${toRepoPath(legacyViewcorePath)}\`.`,
    view.plugin.exists
      ? `- Plugin screenshot evidence exists: \`${view.plugin.path}\` (${formatDimensions(view.plugin.dimensions)}).`
      : `- Plugin screenshot evidence missing: \`${view.plugin.path}\`.`,
    view.legacy.exists
      ? `- Legacy screenshot evidence exists: \`${view.legacy.path}\` (${formatDimensions(view.legacy.dimensions)}).`
      : `- Legacy screenshot evidence missing: \`${view.legacy.path}\`.`,
    "",
    "## Blocking Items",
    ""
  );

  const blockers = [];
  if (!view.viewport.desktop.legacy.exists) blockers.push(`Capture legacy desktop screenshot at one accepted path, such as \`${view.viewport.desktop.legacy.candidates[0]}\`.`);
  if (!view.viewport.desktop.plugin.exists) blockers.push(`Capture plugin desktop screenshot at one accepted path, such as \`${view.viewport.desktop.plugin.candidates[0]}\`.`);
  if (view.viewport.tablet.required && !view.viewport.tablet.legacy.exists) blockers.push(`Capture legacy tablet screenshot at one accepted path, such as \`${view.viewport.tablet.legacy.candidates[0]}\`.`);
  if (view.viewport.tablet.required && !view.viewport.tablet.plugin.exists) blockers.push(`Capture plugin tablet screenshot at one accepted path, such as \`${view.viewport.tablet.plugin.candidates[0]}\`.`);
  if (view.requiresMobile && !view.viewport.mobile.legacy.exists) blockers.push(`Capture legacy mobile screenshot at one accepted path, such as \`${view.viewport.mobile.legacy.candidates[0]}\`.`);
  if (view.requiresMobile && !view.viewport.mobile.plugin.exists) blockers.push(`Capture plugin mobile screenshot at one accepted path, such as \`${view.viewport.mobile.plugin.candidates[0]}\`.`);

  if (!blockers.length) {
    lines.push("- None. Replace the TODO entries above with concrete comparison findings.");
  } else {
    for (const blocker of blockers) lines.push(`- ${blocker}`);
  }

  lines.push(
    "",
    "## Next Step",
    "",
    ready
      ? "- Complete the comparison sections above, then rerun `npm run audit:ui-screenshots -- --date 2026-05-13 --strict`."
      : "- Capture the missing screenshot evidence, then rerun `npm run audit:ui-screenshots -- --date 2026-05-13 --write-diff-notes`."
  );

  return `${lines.join("\n")}\n`;
}

function formatEvidence(evidence) {
  return evidence.exists ? `present: \`${evidence.path}\`` : `missing: \`${evidence.path}\``;
}

function formatDimensions(dimensions) {
  if (!dimensions) return "-";
  return `${dimensions.width}x${dimensions.height}`;
}

function formatViewportEvidence(evidence) {
  if (!evidence.exists) return `missing: \`${evidence.path}\``;
  const dimensions = formatDimensions(evidence.dimensions);
  return dimensions === "-" ? `present: \`${evidence.path}\`` : `present: \`${evidence.path}\` (${dimensions})`;
}

function formatFeatureList(features) {
  return Object.entries(features)
    .filter(([, enabled]) => enabled)
    .map(([name]) => name)
    .join(", ") || "none";
}

function formatValue(value) {
  if (value === undefined) return "missing";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value;
  return `\`${JSON.stringify(value)}\``;
}

function todayIsoDate() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function toRepoPath(value) {
  return path.relative(repoRoot, value).replace(/\\/g, "/");
}

function normalizeRepoPath(value) {
  return path.isAbsolute(value) ? toRepoPath(value) : value.replace(/\\/g, "/");
}

function versionSlug(version) {
  const match = String(version).match(/alpha\.\d+/);
  return match ? match[0].replace(".", "") : String(version).replace(/[^A-Za-z0-9]+/g, "-");
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--date") result.date = argv[++index];
    else if (arg === "--root") result.root = argv[++index];
    else if (arg === "--md") result.md = argv[++index];
    else if (arg === "--json") result.json = argv[++index];
    else if (arg === "--out") result.json = argv[++index];
    else if (arg === "--metric-report") result.metricReport = argv[++index];
    else if (arg === "--parity") result.metricReport = argv[++index];
    else if (arg === "--actual") result.actual = argv[++index];
    else if (arg === "--legacy-viewcore") result.legacyViewcore = argv[++index];
    else if (arg === "--app-output") result.appOutput = argv[++index];
    else if (arg === "--strict") result.strict = true;
    else if (arg === "--write-diff-notes") result.writeDiffNotes = true;
    else if (arg === "--force-diff-notes") result.forceDiffNotes = true;
  }
  return result;
}
