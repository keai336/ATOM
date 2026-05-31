export const outputStylesheet = "styles.css";

export const sourceModules = [
  {
    order: 0,
    id: "theme-tokens",
    source: "styles-src/00-theme-tokens.css",
    owner: "shared theme tokens",
    prefixes: [":root", "--atom-*"]
  },
  {
    order: 10,
    id: "shared-view-foundation",
    source: "styles-src/10-shared-view-foundation.css",
    owner: "shared view foundation",
    prefixes: [".atom-view", ".atom-section", ".atom-metrics", ".atom-panel"]
  },
  {
    order: 11,
    id: "app-label-bridge",
    source: "styles-src/11-app-label-bridge.css",
    owner: "app label selector extracted from shared view foundation",
    prefixes: [".atom-object-stat-label"]
  },
  {
    order: 12,
    id: "plugin-shell-foundation",
    source: "styles-src/12-plugin-shell-foundation.css",
    owner: "early plugin shell selectors extracted from shared view foundation",
    prefixes: [".atom-diagnostics", ".atom-status-bar"]
  },
  {
    order: 20,
    id: "app-summary-surfaces",
    source: "styles-src/20-app-summary-surfaces.css",
    owner: "source-order app summary and shared debug surfaces",
    prefixes: [".atom-wallet", ".atom-finance", ".atom-living", ".atom-suite", ".atom-object", ".atom-rank", ".atom-debug"]
  },
  {
    order: 30,
    id: "uicore-filter-prism-roster",
    source: "styles-src/30-uicore-filter-prism-roster.css",
    owner: "filter, UICore, Prism view, and roster surfaces",
    prefixes: [".atom-filterbar", ".atom-uicore", ".atom-person", ".atom-project", ".atom-prism", ".atom-roster"]
  },
  {
    order: 40,
    id: "app-profile-finance-surfaces",
    source: "styles-src/40-app-profile-finance-surfaces.css",
    owner: "built-in app profile, bill, cost, and finance surfaces",
    prefixes: [".atom-diary", ".atom-profile", ".atom-activity", ".atom-module", ".atom-bill", ".atom-birthday", ".atom-cost", ".atom-finance", ".atom-aggregate"]
  },
  {
    order: 50,
    id: "uicore-calendar-query-script",
    source: "styles-src/50-uicore-calendar-query-script.css",
    owner: "calendar, timeline, table, query, and script surfaces",
    prefixes: [".atom-heatmap", ".atom-calendar", ".atom-emotion", ".atom-progressive", ".atom-table", ".atom-source", ".atom-timeline", ".atom-transaction", ".atom-empty", ".atom-query", ".atom-script"]
  },
  {
    order: 60,
    id: "plugin-settings-contract-graph",
    source: "styles-src/60-plugin-settings-contract-graph.css",
    owner: "settings, contract, app graph, and diagnostics plugin shells",
    prefixes: [".atom-contract", ".atom-settings", ".atom-action", ".atom-app-graph"]
  },
  {
    order: 62,
    id: "shared-warning-bridge",
    source: "styles-src/62-shared-warning-bridge.css",
    owner: "shared warning selector extracted from plugin settings contract graph",
    prefixes: [".atom-warning"]
  },
  {
    order: 70,
    id: "responsive-compact",
    source: "styles-src/70-responsive-compact.css",
    owner: "source-order compact responsive overrides",
    prefixes: ["@media", "max-width: 640px"]
  },
  {
    order: 80,
    id: "plugin-builder-workflow",
    source: "styles-src/80-plugin-builder-workflow.css",
    owner: "card simulator, template workflow, Prism Builder, and quick action shells",
    prefixes: [".atom-card-simulator", ".atom-preview-source", ".atom-template", ".atom-prism-builder", ".atom-workflow", ".atom-quick-action"]
  }
];

export function sortedSourceModules() {
  return [...sourceModules].sort((left, right) => left.order - right.order);
}
