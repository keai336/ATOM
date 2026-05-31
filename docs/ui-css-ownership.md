# UI And CSS Ownership

This document records the current ownership boundaries for `styles.css` and the related UI TypeScript modules. It is a guardrail for M18.3 and M25.22: new UI work should add styles under an existing feature prefix or explicitly extend this index before adding a new prefix.

## Layer Rule

| Layer | Owner | Rule |
| --- | --- | --- |
| ViewKit | `src/view/view-kit.ts` | Low-level DOM helpers, source links, generic tables, formatting, and mechanical progressive-list helpers. |
| UICore | `src/view/uicore.ts`, `src/view/uicore-calendar.ts`, `src/view/uicore-chart.ts`, `src/view/uicore-list.ts` | Public reusable UI primitives consumed by apps, query, script, and Prism. `uicore.ts` remains the facade; split modules stay internal. |
| App views | `src/apps/**/views/**` | App-owned business layout and copy. Prefer UICore primitives before custom DOM. |
| Plugin shell | `src/plugin/**`, `src/settings/**` | Obsidian commands, modals, workspace views, settings, and status bar. |

ViewKit stays below UICore. App, script, query, and Prism-facing surfaces should not call low-level ViewKit progressive helpers directly unless the exception is documented in the relevant goal.

## CSS Prefix Ownership

| Prefix / selector group | Owner | Notes |
| --- | --- | --- |
| `:root`, `--atom-*` | shared theme tokens | Keep token additions small and reusable. |
| `.atom-view`, `.atom-section-*`, `.atom-panel`, `.atom-metrics`, `.atom-metric-*` | shared view shell | General view composition only. |
| `.atom-status-bar` | plugin status bar | Obsidian status surface. |
| `.atom-wallet-*` | wallet app | Wallet profile and collection surfaces. |
| `.atom-finance-*` | finance app / finance suite | Finance analysis, category, comparison, transaction, and collection bars. |
| `.atom-living-cost-*` | living-cost app | Subscription/living-cost views and collection navigation. |
| `.atom-calendar-*` | UICore calendar heatmap and legacy parity views | Keep generic heatmap rules in UICore-compatible form. |
| `.atom-uicore-*` | UICore primitives | Reusable list, record, rank, chart, heatmap, legend, bounded list, and layout modules. |
| `.atom-query-*` | atom-query renderer | Query DSL output. |
| `.atom-script-*` | atom-script renderer | Script facade output and script error panels. |
| `.atom-prism-*` | Prism renderer and Prism Builder | Declarative Prism blocks, evidence panels, Builder modal, and preset surfaces. |
| `.atom-template-*`, `.atom-workflow-*`, `.atom-action-*`, `.atom-contract-*` | insert/create workflow shell | Shared insert/create, action picker, contract template preview, and execution controls. |
| `.atom-settings-*` | settings tab | Settings, contract catalog, and app graph host surfaces. |
| `.atom-app-graph-*` | app graph renderer | Application map, workflow graph, inspector, and graph action list. |
| `.atom-diagnostics*` | diagnostics views | Runtime diagnostics, contract inventory, package inventory, and trace surfaces. |

## Selector Ownership Gate

`npm run check:css-ownership` runs `scripts/check-css-ownership.mjs` against `styles.css` and this document. It fails when a `.atom-*` selector is not covered by one of the ownership rules below, or when this document no longer records the rule id and prefix used by the checker. The shared machine-readable rule inventory lives in `scripts/css-ownership-rules.mjs`.

| Rule id | Owner | Prefixes |
| --- | --- | --- |
| `shared-view-shell` | shared view shell | `.atom-view`, `.atom-section`, `.atom-subsection`, `.atom-panel`, `.atom-module`, `.atom-card-grid`, `.atom-metrics`, `.atom-metric`, `.atom-empty`, `.atom-warning`, `.atom-number`, `.atom-property`, `.atom-source`, `.atom-preview-source`, `.atom-debug` |
| `plugin-shell` | plugin shell | `.atom-status-bar`, `.atom-settings`, `.atom-template`, `.atom-workflow`, `.atom-action`, `.atom-contract`, `.atom-app-graph`, `.atom-diagnostics` |
| `uicore-primitives` | UICore / ViewKit primitives | `.atom-uicore`, `.atom-calendar`, `.atom-heatmap`, `.atom-rank`, `.atom-timeline`, `.atom-table`, `.atom-progressive`, `.atom-filterbar`, `.atom-segment`, `.atom-segmented`, `.atom-roster`, `.atom-chart-grid`, `.atom-doughnut`, `.atom-distribution`, `.atom-dual-axis`, `.atom-horizontal-bar`, `.atom-microbar` |
| `query-script-prism` | query, script, and Prism renderers | `.atom-query`, `.atom-script`, `.atom-prism` |
| `app-surfaces` | built-in app surfaces | `.atom-wallet`, `.atom-finance`, `.atom-living`, `.atom-cost`, `.atom-bill`, `.atom-transaction`, `.atom-card-simulator`, `.atom-object`, `.atom-person`, `.atom-project`, `.atom-profile`, `.atom-birthday`, `.atom-diary`, `.atom-emotion`, `.atom-activity`, `.atom-aggregate`, `.atom-suite`, `.atom-quick-action` |

## Source Module Build

M25.30 promotes the M25.26 source module plan into an actual parity build. `docs/ui-css-source-modules.md` defines the `styles-src/` source-order modules, `npm run build:css-modules` rebuilds root `styles.css`, and `npm run check:css-source-modules` verifies that module concatenation matches the packaged stylesheet. CSS ownership still comes from `npm run check:css-ownership`; the first real module split intentionally preserves source order instead of reordering selectors by owner.

M25.44 adds `docs/ui-css-owner-pure-plan.md` and `npm run check:css-owner-pure-plan`. The planning audit classifies each source-order module through the shared ownership rules before any selector move. It is evidence-first: the current mixed-module inventory does not authorize CSS regrouping or generated stylesheet changes.

## Budget Rule

Run `npm run audit:bundle-budget` after build or release preparation when changing UI, styles, build output, or large app surfaces.

Current M18.3 budgets:

| Artifact | Warn | Max |
| --- | ---: | ---: |
| `main.js` | 800 KiB | 850 KiB |
| `styles.css` | 120 KiB | 130 KiB |
| `dist/atom-${version}.zip` | 420 KiB | 450 KiB |

The release zip check is optional when the zip has not been generated yet, but it is enforced once the artifact exists.

## Change Checklist

- Add new reusable UI behavior to UICore, not app-specific copies.
- Keep feature-specific CSS under a unique `.atom-<feature>-*` prefix.
- Avoid generic selectors that affect arbitrary Obsidian content.
- Update this ownership index before introducing a new prefix.
- Run `npm run audit:bundle-budget` and include the report path in release evidence for runtime/UI changes.
