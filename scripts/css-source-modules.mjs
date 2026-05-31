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
    id: "app-diary-surfaces",
    source: "styles-src/40-app-diary-surfaces.css",
    owner: "built-in diary profile surfaces",
    prefixes: [".atom-diary"]
  },
  {
    order: 41,
    id: "uicore-segmented-primitives",
    source: "styles-src/41-uicore-segmented-primitives.css",
    owner: "reusable segmented control primitives",
    prefixes: [".atom-segmented", ".atom-segment"]
  },
  {
    order: 42,
    id: "living-status-segmented-override",
    source: "styles-src/42-living-status-segmented-override.css",
    owner: "living-cost scoped segmented control override",
    prefixes: [".atom-living-status-switch", ".atom-segmented", ".atom-segment"]
  },
  {
    order: 43,
    id: "app-profile-surfaces",
    source: "styles-src/43-app-profile-surfaces.css",
    owner: "built-in profile and activity surfaces",
    prefixes: [".atom-profile", ".atom-activity"]
  },
  {
    order: 44,
    id: "shared-module-shell",
    source: "styles-src/44-shared-module-shell.css",
    owner: "shared app module shell",
    prefixes: [".atom-module"]
  },
  {
    order: 45,
    id: "app-bill-birthday-surfaces",
    source: "styles-src/45-app-bill-birthday-surfaces.css",
    owner: "built-in bill and birthday surfaces",
    prefixes: [".atom-bill", ".atom-birthday"]
  },
  {
    order: 46,
    id: "uicore-distribution-primitives",
    source: "styles-src/46-uicore-distribution-primitives.css",
    owner: "reusable distribution layout primitives",
    prefixes: [".atom-distribution"]
  },
  {
    order: 47,
    id: "app-cost-finance-surfaces",
    source: "styles-src/47-app-cost-finance-surfaces.css",
    owner: "built-in cost, finance, and aggregate surfaces",
    prefixes: [".atom-cost", ".atom-finance", ".atom-aggregate"]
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
