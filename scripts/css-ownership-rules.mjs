export const ownershipRules = [
  {
    id: "shared-view-shell",
    owner: "shared view shell",
    prefixes: [
      ".atom-view",
      ".atom-section",
      ".atom-subsection",
      ".atom-panel",
      ".atom-module",
      ".atom-card-grid",
      ".atom-metrics",
      ".atom-metric",
      ".atom-empty",
      ".atom-warning",
      ".atom-number",
      ".atom-property",
      ".atom-source",
      ".atom-preview-source",
      ".atom-debug"
    ]
  },
  {
    id: "plugin-shell",
    owner: "plugin shell",
    prefixes: [
      ".atom-status-bar",
      ".atom-settings",
      ".atom-template",
      ".atom-workflow",
      ".atom-action",
      ".atom-contract",
      ".atom-app-graph",
      ".atom-diagnostics"
    ]
  },
  {
    id: "uicore-primitives",
    owner: "UICore / ViewKit primitives",
    prefixes: [
      ".atom-uicore",
      ".atom-calendar",
      ".atom-heatmap",
      ".atom-rank",
      ".atom-timeline",
      ".atom-table",
      ".atom-progressive",
      ".atom-filterbar",
      ".atom-segment",
      ".atom-segmented",
      ".atom-roster",
      ".atom-chart-grid",
      ".atom-doughnut",
      ".atom-distribution",
      ".atom-dual-axis",
      ".atom-horizontal-bar",
      ".atom-microbar"
    ]
  },
  {
    id: "query-script-prism",
    owner: "query, script, and Prism renderers",
    prefixes: [
      ".atom-query",
      ".atom-script",
      ".atom-prism"
    ]
  },
  {
    id: "app-surfaces",
    owner: "built-in app surfaces",
    prefixes: [
      ".atom-wallet",
      ".atom-finance",
      ".atom-living",
      ".atom-cost",
      ".atom-bill",
      ".atom-transaction",
      ".atom-card-simulator",
      ".atom-object",
      ".atom-person",
      ".atom-project",
      ".atom-profile",
      ".atom-birthday",
      ".atom-diary",
      ".atom-emotion",
      ".atom-activity",
      ".atom-aggregate",
      ".atom-suite",
      ".atom-quick-action"
    ]
  }
];

export function extractClassSelectors(cssText) {
  return [...new Set([...cssText.matchAll(/\.([A-Za-z_-][A-Za-z0-9_-]*)/g)].map((match) => `.${match[1]}`))]
    .sort();
}

export function isCoveredByRule(selector, rule) {
  return rule.prefixes.some((prefix) => selector === prefix || selector.startsWith(`${prefix}-`));
}

export function ownershipRuleForSelector(selector) {
  return ownershipRules.find((rule) => isCoveredByRule(selector, rule));
}
