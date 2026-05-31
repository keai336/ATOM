# UI CSS Owner-Pure Plan

Status: M25.49 browser screenshot prerequisite captured. This document records the current source-order baseline before any selector move.

## Boundary

- `npm run check:css-owner-pure-plan` classifies the `.atom-*` selectors in every `styles-src/` module through the shared ownership rules.
- This is an evidence-first planning gate. It does not authorize selector moves, source-module regrouping, or generated `styles.css` changes.
- Keep selector order unchanged until a dedicated owner-pure regrouping slice compares against the M25.49 browser screenshot baseline, performs CSS parity review, and completes release-gate review.
- `styles.css` remains the only packaged stylesheet.
- `scripts/css-ownership-rules.mjs` is the shared rule inventory consumed by both selector coverage and owner-pure planning checks.

## Current Inventory

The current modules preserve historical source order. They are not yet owner-pure modules.

| Source module | Classification | Atom selectors | Ownership rules |
| --- | --- | ---: | --- |
| `theme-tokens` | `token-only` | 0 | - |
| `shared-view-foundation` | `mixed` | 13 | `app-surfaces`, `plugin-shell`, `shared-view-shell` |
| `app-summary-surfaces` | `mixed` | 94 | `app-surfaces`, `shared-view-shell`, `uicore-primitives` |
| `uicore-filter-prism-roster` | `mixed` | 61 | `app-surfaces`, `query-script-prism`, `uicore-primitives` |
| `app-profile-finance-surfaces` | `mixed` | 99 | `app-surfaces`, `shared-view-shell`, `uicore-primitives` |
| `uicore-calendar-query-script` | `mixed` | 112 | `app-surfaces`, `query-script-prism`, `shared-view-shell`, `uicore-primitives` |
| `plugin-settings-contract-graph` | `mixed` | 107 | `plugin-shell`, `shared-view-shell` |
| `responsive-compact` | `mixed` | 31 | `app-surfaces`, `plugin-shell`, `shared-view-shell`, `uicore-primitives` |
| `plugin-builder-workflow` | `mixed` | 132 | `app-surfaces`, `plugin-shell`, `query-script-prism`, `shared-view-shell`, `uicore-primitives` |

The gate classifies 596/596 unique root `.atom-*` selectors. Module-local selector counts can exceed the root unique count because responsive and cross-surface rules reference selectors already present in earlier modules.

## Regrouping Preconditions

1. Compare against `docs/ui-css-browser-screenshot-baseline.md` and rerun `npm run capture:ui-css-baseline` before and after changing selector order.
2. Keep theme tokens first and responsive overrides late; responsive rules are an intentional overlay, not a candidate for forced single-owner extraction.
3. Move one ownership family at a time and review the generated `styles.css` diff separately from tooling changes.
4. Run `npm run check:css-source-modules`, `npm run check:css-ownership`, `npm run check:css-owner-pure-plan`, `npm run audit:bundle-budget`, focused UI tests, browser screenshot evidence, and release-gate review for each regrouping slice.
5. Do not combine CSS regrouping with runtime, parser, projection, PrismSpec, SDK naming, or alias changes.

## Version Boundary

M25.44 adds planning tooling, shared ownership-rule inventory, docs, tests, and evidence only. M25.49 adds fixture-level browser screenshot evidence only. Neither changes `styles-src/`, generated `styles.css`, runtime code, parser output, index schema, projection payload, PrismSpec schema, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated runtime/plugin source line and must bump to `1.3.0-rc.20`.
