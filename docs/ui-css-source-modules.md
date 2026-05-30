# UI CSS Source Modules Plan

This document defines the source-module plan for eventually splitting the current root `styles.css` while still shipping one Obsidian stylesheet.

Status: M25.26 planning guardrail. The root `styles.css` remains the canonical packaged stylesheet. Do not create partial generated CSS output or multiple plugin CSS entries until a full module build is added and verified.

## Output Rule

- `styles.css` is the only packaged stylesheet accepted by release and install audits.
- Future source files must build into that same root `styles.css`.
- Source modules must live under `styles-src/`.
- The first build implementation must be all-or-nothing: either every planned source module exists and rebuilds `styles.css`, or no `styles-src/` directory is present.
- Generated `styles.css` changes require `npm run check:css-source-modules`, `npm run check:css-ownership`, `npm run audit:bundle-budget`, UI-focused tests, and release gate review.

## Planned Module Order

| Order | Module id | Future source | Owner | Prefix / scope |
| ---: | --- | --- | --- | --- |
| 0 | `theme-tokens` | `styles-src/00-theme-tokens.css` | shared theme tokens | `:root`, `--atom-*` |
| 10 | `shared-view-shell` | `styles-src/10-shared-view-shell.css` | shared view shell | `.atom-view`, `.atom-section`, `.atom-panel`, `.atom-module`, `.atom-card-grid`, `.atom-metrics`, `.atom-empty`, `.atom-warning`, `.atom-source`, `.atom-debug` |
| 20 | `plugin-shell` | `styles-src/20-plugin-shell.css` | plugin shell | `.atom-status-bar`, `.atom-settings`, `.atom-template`, `.atom-workflow`, `.atom-action`, `.atom-contract`, `.atom-app-graph`, `.atom-diagnostics` |
| 30 | `uicore-primitives` | `styles-src/30-uicore-primitives.css` | UICore / ViewKit primitives | `.atom-uicore`, `.atom-calendar`, `.atom-heatmap`, `.atom-rank`, `.atom-timeline`, `.atom-table`, `.atom-progressive`, `.atom-filterbar`, `.atom-segment`, `.atom-roster`, `.atom-chart-grid`, `.atom-doughnut`, `.atom-distribution`, `.atom-dual-axis`, `.atom-horizontal-bar`, `.atom-microbar` |
| 40 | `query-script-prism` | `styles-src/40-query-script-prism.css` | query, script, and Prism renderers | `.atom-query`, `.atom-script`, `.atom-prism` |
| 50 | `app-surfaces` | `styles-src/50-app-surfaces.css` | built-in app surfaces | `.atom-wallet`, `.atom-finance`, `.atom-living`, `.atom-cost`, `.atom-bill`, `.atom-transaction`, `.atom-card-simulator`, `.atom-object`, `.atom-person`, `.atom-project`, `.atom-profile`, `.atom-birthday`, `.atom-diary`, `.atom-emotion`, `.atom-activity`, `.atom-aggregate`, `.atom-suite`, `.atom-quick-action` |
| 90 | `responsive-compat` | `styles-src/90-responsive-compat.css` | cross-surface responsive and compatibility rules | `@media`, compatibility glue, source-order overrides |

## Guardrail

`npm run check:css-source-modules` runs `scripts/check-css-source-modules.mjs`.

The checker currently verifies:

- the package script exists;
- this document records every planned module id and future source path;
- `styles.css` remains the only packaged stylesheet;
- no partial `styles-src/` split exists without a complete future build setup.

When the real split starts, add `scripts/build-css-modules.mjs` and a `build:css-modules` script in the same change that creates `styles-src/`. Do not land partial module files without a rebuild path and parity evidence.

## Version Boundary

M25.26 only adds docs, tooling, and tests. It does not change `styles.css`, runtime code, parser output, index schema, projection payload, PrismSpec schema, or release package contents. Keep `atom@1.3.0-rc.19` and refresh the plugin artifact only when a future CSS build or runtime/UI source change is productized.
