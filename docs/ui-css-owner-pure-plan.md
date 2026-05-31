# UI CSS Owner-Pure Plan

Status: M25.52 app label bridge regroup. M25.49 captured the browser screenshot prerequisite before selector movement.

## Boundary

- `npm run check:css-owner-pure-plan` classifies the `.atom-*` selectors in every `styles-src/` module through the shared ownership rules.
- This is an evidence-first planning gate. Every selector move requires a dedicated regrouping slice, M25.49 browser screenshot comparison, CSS parity review, and release-gate review.
- M25.50 is the first narrow regrouping slice: `.atom-diagnostics` and `.atom-status-bar` move from `shared-view-foundation` into the adjacent owner-pure `plugin-shell-foundation` module.
- M25.51 is the second narrow regrouping slice: standalone `.atom-warning` moves from `plugin-settings-contract-graph` into adjacent owner-pure `shared-warning-bridge`, making the retained plugin shell module owner-pure without changing generated `styles.css` bytes.
- M25.52 is the third narrow regrouping slice: `.atom-object-stat-label` moves from a shared label declaration group into adjacent owner-pure `app-label-bridge`, making retained `shared-view-foundation` owner-pure while keeping declaration values equivalent.
- M25.53 adds `docs/ui-css-mixed-module-bridge-audit.md` and `npm run audit:css-mixed-bridges`. Remaining mixed modules are not authorized for mechanical selector moves.
- M25.57 adds `docs/ui-css-app-profile-finance-source-segment-proposal.md` and `npm run audit:css-source-segments`. It locks eight source-order segments and requires wider affected-surface screenshot evidence before implementation.
- M25.59 adds `docs/ui-css-affected-surface-screenshot-prerequisite.md` and `npm run capture:ui-affected-surfaces`. It archives the required diary/profile/compass/wallet/living-cost/finance desktop/mobile fixture evidence without authorizing selector movement.
- M25.60 implements the exact eight-file `app-profile-finance-surfaces` source-order split. Generated `styles.css` remains byte-identical; `living-status-segmented-override` remains the only scoped cross-owner module in this family.
- `styles.css` remains the only packaged stylesheet.
- `scripts/css-ownership-rules.mjs` is the shared rule inventory consumed by both selector coverage and owner-pure planning checks.

## Current Inventory

The current modules now include twelve owner-pure modules. The remaining mixed modules preserve historical grouping until a dedicated follow-up slice moves another owner family.

| Source module | Classification | Atom selectors | Ownership rules |
| --- | --- | ---: | --- |
| `theme-tokens` | `token-only` | 0 | - |
| `shared-view-foundation` | `owner-pure` | 10 | `shared-view-shell` |
| `app-label-bridge` | `owner-pure` | 1 | `app-surfaces` |
| `plugin-shell-foundation` | `owner-pure` | 2 | `plugin-shell` |
| `app-summary-surfaces` | `mixed` | 94 | `app-surfaces`, `shared-view-shell`, `uicore-primitives` |
| `uicore-filter-prism-roster` | `mixed` | 61 | `app-surfaces`, `query-script-prism`, `uicore-primitives` |
| `app-diary-surfaces` | `owner-pure` | 12 | `app-surfaces` |
| `uicore-segmented-primitives` | `owner-pure` | 3 | `uicore-primitives` |
| `living-status-segmented-override` | `mixed` | 3 | `app-surfaces`, `uicore-primitives` |
| `app-profile-surfaces` | `owner-pure` | 24 | `app-surfaces` |
| `shared-module-shell` | `owner-pure` | 6 | `shared-view-shell` |
| `app-bill-birthday-surfaces` | `owner-pure` | 18 | `app-surfaces` |
| `uicore-distribution-primitives` | `owner-pure` | 3 | `uicore-primitives` |
| `app-cost-finance-surfaces` | `owner-pure` | 32 | `app-surfaces` |
| `uicore-calendar-query-script` | `mixed` | 112 | `app-surfaces`, `query-script-prism`, `shared-view-shell`, `uicore-primitives` |
| `plugin-settings-contract-graph` | `owner-pure` | 106 | `plugin-shell` |
| `shared-warning-bridge` | `owner-pure` | 1 | `shared-view-shell` |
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

M25.44 adds planning tooling, shared ownership-rule inventory, docs, tests, and evidence only. M25.49 adds fixture-level browser screenshot evidence only. M25.50 moves disjoint early plugin-shell CSS rules into an adjacent owner-pure source module and rebuilds generated `styles.css`. M25.51 moves the standalone shared warning bridge into its own adjacent source module and keeps generated `styles.css` byte-identical. M25.52 splits the app label bridge from a shared declaration group into its own adjacent source module; generated CSS changes structurally but declaration values remain equivalent. These slices do not change runtime code, parser output, index schema, projection payload, PrismSpec schema, SDK alias policy, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated runtime/plugin source line and must bump to `1.3.0-rc.20`.

M25.53 adds a repeatable bridge audit and explicit stop point. It does not move selectors or change generated `styles.css`.

M25.57 adds a repeatable docs-first segment proposal for `app-profile-finance-surfaces`. It does not move selectors or change generated `styles.css`.

M25.59 archives the wider affected-surface screenshot prerequisite. M25.60 applies the exact audited eight-file source-order split and keeps generated `styles.css` byte-identical. It does not change runtime code, parser output, index schema, projection payload, PrismSpec schema, SDK alias policy, or release package contents.
