# UI CSS Mixed-Module Bridge Audit

Status: M25.53 planning stop point after the three narrow M25.50-M25.52 owner-family regroups.

## Command

Run:

```bash
npm run audit:css-mixed-bridges
```

The audit reads `styles-src/`, `scripts/css-source-modules.mjs`, and the shared `scripts/css-ownership-rules.mjs` inventory. It groups every module-local `.atom-*` selector by owner without moving selectors or changing generated `styles.css`.

## Current Inventory

M25.60 leaves 19 source modules: 6 mixed, 12 owner-pure, 1 token-only, and 596/596 classified root selectors.

| Mixed source module | Owner groups | Next decision |
| --- | --- | --- |
| `app-summary-surfaces` | `shared-view-shell=10`, `uicore-primitives=21`, `app-surfaces=63` | Defer. Shared and primitive clusters are distributed through app surface rules. |
| `uicore-filter-prism-roster` | `query-script-prism=7`, `app-surfaces=14`, `uicore-primitives=40` | Candidate only after source-order cluster review. Do not move the Prism cluster together with app or roster rules. |
| `living-status-segmented-override` | `app-surfaces=1`, `uicore-primitives=2` | Retain. This is the intentional living-cost scoped override immediately after reusable segmented primitives. |
| `uicore-calendar-query-script` | `shared-view-shell=5`, `query-script-prism=14`, `app-surfaces=40`, `uicore-primitives=53` | Defer. The smallest shared group spans source refs, numeric cells, and empty states. |
| `responsive-compact` | `shared-view-shell=2`, `app-surfaces=4`, `uicore-primitives=6`, `plugin-shell=19` | Exclude from direct owner-pure extraction. This is an intentional responsive overlay. |
| `plugin-builder-workflow` | `shared-view-shell=1`, `uicore-primitives=1`, `app-surfaces=25`, `plugin-shell=30`, `query-script-prism=75` | Defer. The one-selector groups are embedded preview-source styling and a Builder-scoped UICore descendant override. Review with pane-shell work, not as a mechanical move. |

## Stop Rule

The M25.50-M25.52 adjacent bridge series stops here. A follow-up CSS regroup requires all of:

1. A contiguous owner family or an explicit source-segment split.
2. A reviewed placement that preserves cascade intent.
3. Screenshot evidence for every affected surface, not only the Prism Builder fixture when the moved rules reach shared UICore or app surfaces.
4. A separate commit from Builder pane-shell, runtime, parser, projection, SDK naming, and release evidence refresh work.

## Next Slice

M25.54-M25.56 completed the Prism Builder pane-shell and scroll-restoration boundary series. M25.57 adds the docs-first `app-profile-finance-surfaces` source-segment proposal and a repeatable audit. M25.59 adds the wider affected-surface screenshot fixture and desktop/mobile evidence. M25.60 implements the exact eight-file source-order split and keeps generated `styles.css` byte-identical. Do not directly move the remaining one-selector Builder overrides or the retained living-cost scoped override.

## Version Boundary

M25.53 adds planning tooling, docs, tests, and evidence only. It does not change source CSS, generated `styles.css`, runtime code, parser output, index schema, projection payload, PrismSpec schema, SDK alias policy, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated runtime/plugin/CSS source line and must bump to `1.3.0-rc.20`.

M25.57 adds the docs-first source-segment audit for `app-profile-finance-surfaces`. It remains planning-only and does not change CSS bytes.

M25.60 upgrades that proposal into a live eight-file source-module boundary. Generated `styles.css` remains byte-identical, and runtime, parser, index, projection, PrismSpec, SDK naming, and release artifacts remain unchanged.
