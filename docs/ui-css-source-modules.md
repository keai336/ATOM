# UI CSS Source Modules

This document defines the actual source-module build for the root `styles.css` while still shipping one Obsidian stylesheet.

Status: M25.30 source-module parity gate. The root `styles.css` remains the only packaged stylesheet, but it is now rebuildable from `styles-src/` with generated-output parity.

## Output Rule

- `styles.css` is the only packaged stylesheet accepted by release and install audits.
- Source files live under `styles-src/`.
- `npm run build:css-modules` concatenates the source modules into the root `styles.css`.
- `npm run check:css-source-modules` verifies every module is documented, every source file exists, `build:css-modules` is registered, and the module concatenation matches `styles.css`.
- `npm run check:css-owner-pure-plan` records which ownership families still share each source-order module before any regrouping.
- `npm run audit:css-mixed-bridges` groups the remaining mixed modules by owner and records the M25.53 stop point before any broader source-segment split.
- `npm run audit:css-source-segments` verifies the M25.57 docs-first `app-profile-finance-surfaces` contiguous segment proposal without moving selectors.
- `npm run capture:ui-affected-surfaces` archives the M25.59 desktop/mobile fixture prerequisite for diary, profile, compass, wallet, living-cost, and finance surfaces.
- The first actual split is source-order preserving. Do not reorder selectors in the same change as a module move; generated output may clean blank-line whitespace only when parity is rechecked.
- Generated `styles.css` changes require `npm run check:css-source-modules`, `npm run check:css-ownership`, `npm run audit:bundle-budget`, UI-focused tests, and release gate review.

## Source Module Order

| Order | Module id | Source | Owner | Prefix / scope |
| ---: | --- | --- | --- | --- |
| 0 | `theme-tokens` | `styles-src/00-theme-tokens.css` | shared theme tokens | `:root`, `--atom-*` |
| 10 | `shared-view-foundation` | `styles-src/10-shared-view-foundation.css` | shared view foundation | `.atom-view`, `.atom-section`, `.atom-metrics`, `.atom-panel` |
| 11 | `app-label-bridge` | `styles-src/11-app-label-bridge.css` | app label selector extracted from shared view foundation | `.atom-object-stat-label` |
| 12 | `plugin-shell-foundation` | `styles-src/12-plugin-shell-foundation.css` | early plugin shell selectors extracted from shared view foundation | `.atom-diagnostics`, `.atom-status-bar` |
| 20 | `app-summary-surfaces` | `styles-src/20-app-summary-surfaces.css` | source-order app summary and shared debug surfaces | `.atom-wallet`, `.atom-finance`, `.atom-living`, `.atom-suite`, `.atom-object`, `.atom-rank`, `.atom-debug` |
| 30 | `uicore-filter-prism-roster` | `styles-src/30-uicore-filter-prism-roster.css` | filter, UICore, Prism view, and roster surfaces | `.atom-filterbar`, `.atom-uicore`, `.atom-person`, `.atom-project`, `.atom-prism`, `.atom-roster` |
| 40 | `app-profile-finance-surfaces` | `styles-src/40-app-profile-finance-surfaces.css` | built-in app profile, bill, cost, and finance surfaces | `.atom-diary`, `.atom-profile`, `.atom-activity`, `.atom-module`, `.atom-bill`, `.atom-birthday`, `.atom-cost`, `.atom-finance`, `.atom-aggregate` |
| 50 | `uicore-calendar-query-script` | `styles-src/50-uicore-calendar-query-script.css` | calendar, timeline, table, query, and script surfaces | `.atom-heatmap`, `.atom-calendar`, `.atom-emotion`, `.atom-progressive`, `.atom-table`, `.atom-source`, `.atom-timeline`, `.atom-transaction`, `.atom-empty`, `.atom-query`, `.atom-script` |
| 60 | `plugin-settings-contract-graph` | `styles-src/60-plugin-settings-contract-graph.css` | settings, contract, app graph, and diagnostics plugin shells | `.atom-contract`, `.atom-settings`, `.atom-action`, `.atom-app-graph` |
| 62 | `shared-warning-bridge` | `styles-src/62-shared-warning-bridge.css` | shared warning selector extracted from plugin settings contract graph | `.atom-warning` |
| 70 | `responsive-compact` | `styles-src/70-responsive-compact.css` | source-order compact responsive overrides | `@media`, `max-width: 640px` |
| 80 | `plugin-builder-workflow` | `styles-src/80-plugin-builder-workflow.css` | card simulator, template workflow, Prism Builder, and quick action shells | `.atom-card-simulator`, `.atom-preview-source`, `.atom-template`, `.atom-prism-builder`, `.atom-workflow`, `.atom-quick-action` |

## Guardrail

`npm run check:css-source-modules` runs `scripts/check-css-source-modules.mjs`.

The checker verifies:

- the package scripts exist;
- this document records every source module id, source path, owner, and prefix scope;
- every `styles-src/` module exists;
- root `styles.css` exists and remains the only packaged stylesheet;
- concatenating the modules in source order matches `styles.css`.

`npm run build:css-modules` runs `scripts/build-css-modules.mjs` and rebuilds the root stylesheet from the modules. Use `node scripts/build-css-modules.mjs --check` for a direct parity-only check.

`docs/ui-css-owner-pure-plan.md` records the current mixed-module inventory. M25.50 performs the first narrow owner-family regroup: `.atom-diagnostics` and `.atom-status-bar` move into the adjacent owner-pure `plugin-shell-foundation` module without touching responsive overlays. M25.51 moves the standalone `.atom-warning` rule into adjacent `shared-warning-bridge`, making `plugin-settings-contract-graph` owner-pure while preserving generated `styles.css` byte parity. M25.52 splits `.atom-object-stat-label` from its shared label declaration group into adjacent `app-label-bridge`, making `shared-view-foundation` owner-pure while preserving declaration semantics.

`docs/ui-css-mixed-module-bridge-audit.md` records the M25.53 stop point. Remaining mixed modules require source-order segmentation, broader surface screenshots, or pane-shell review; do not keep moving selectors mechanically.

`docs/ui-css-app-profile-finance-source-segment-proposal.md` records the M25.57 planning-only follow-up: eight contiguous source-order segments and one intentional living-cost scoped override. M25.59 satisfies its wider affected-surface screenshot prerequisite through `docs/ui-css-affected-surface-screenshot-prerequisite.md`; neither slice authorizes CSS movement.

## Version Boundary

M25.30 adds the actual `styles-src/` source modules and build/parity scripts. M25.50 performs the first narrow owner-family regroup by moving disjoint early plugin-shell rules into an adjacent source module. M25.51 moves the standalone shared warning bridge into its own adjacent module and keeps generated `styles.css` byte-identical. M25.52 splits the app label bridge from a shared declaration group into its own adjacent module; generated `styles.css` changes structurally but declarations remain equivalent. M25.53 adds the mixed-module bridge planning audit and stop point without changing CSS. M25.57 adds the docs-first `app-profile-finance-surfaces` segment proposal without changing CSS. These slices do not change runtime code, parser output, index schema, projection payload, PrismSpec schema, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated runtime/plugin source line and must bump to `1.3.0-rc.20`.
