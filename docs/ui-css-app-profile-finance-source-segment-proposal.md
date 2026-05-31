# UI CSS App Profile Finance Source-Segment Proposal

Status: M25.57 docs-first planning gate. No selector movement is authorized by this slice.

## Command

Run:

```bash
npm run audit:css-source-segments
```

The audit now reads the live `styles-src/40-app-diary-surfaces.css` through `styles-src/47-app-cost-finance-surfaces.css` sequence, classifies each source-order module through `scripts/css-ownership-rules.mjs`, and verifies the audited adjacency. It does not write CSS or change generated `styles.css`.

## Current Inventory

`app-profile-finance-surfaces` contains 795 source lines and 99 unique `.atom-*` selectors:

| Owner group | Selectors | Current role |
| --- | ---: | --- |
| `app-surfaces` | 87 | Diary, profile, activity, bill, birthday, living-cost, finance, and aggregate surfaces. |
| `shared-view-shell` | 6 | Generic `.atom-module*` shell consumed by ViewKit and app compass views. |
| `uicore-primitives` | 6 | Segmented controls and distribution layout primitives. |

## Proposed Source-Order Segments

| Segment | Lines | Owner group | Disposition |
| --- | ---: | --- | --- |
| `app-diary-surfaces` | 1-95 | `app-surfaces` | Candidate source segment. |
| `uicore-segmented-primitives` | 97-132 | `uicore-primitives` | Candidate adjacent primitive segment. |
| `living-status-segmented-override` | 134-142 | `app-surfaces`, `uicore-primitives` | Retain as scoped cross-owner override immediately after the primitive. |
| `app-profile-surfaces` | 144-313 | `app-surfaces` | Candidate source segment. |
| `shared-module-shell` | 315-348 | `shared-view-shell` | Candidate adjacent shared-shell segment. |
| `app-bill-birthday-surfaces` | 350-498 | `app-surfaces` | Candidate source segment. |
| `uicore-distribution-primitives` | 500-515 | `uicore-primitives` | Candidate adjacent primitive segment. |
| `app-cost-finance-surfaces` | 517-795 | `app-surfaces` | Candidate source segment. |

## Cascade Review

- Preserve the exact segment order. This proposal is source segmentation, not a selector reorder.
- Keep `living-status-segmented-override` directly after `uicore-segmented-primitives`; it intentionally scopes reusable controls for the living-cost surface.
- Keep `shared-module-shell` before bill and birthday rules. `ViewKit.renderModule()` and person/project compass views consume the generic shell.
- Keep `uicore-distribution-primitives` before cost and finance rules. Shared activity views and project/living-cost surfaces consume the primitive.
- Do not combine this proposal with `responsive-compact`, Builder shell, runtime, parser, projection, SDK naming, or release evidence changes.

## Screenshot Prerequisite

The Prism Builder baseline is insufficient for a future move. Before implementation, capture affected-surface evidence for:

- diary dashboard and related-item strip;
- project/person profile explanation and activity surfaces;
- person/project compass module shell and birthday list;
- wallet profile and wallet collection bill lists;
- living-cost list, distribution, and trend chart;
- finance dashboard, comparison, ranking, drilldown, and chart legends;
- desktop and mobile responsive variants where the moved selectors are visible.

M25.59 satisfies this prerequisite through `npm run capture:ui-affected-surfaces`, `docs/ui-css-affected-surface-screenshot-prerequisite.md`, and the archived desktop/mobile PNG set. It does not authorize implementation in the same slice.

## Stop Rule

M25.57 is planning-only. Do not move selectors until the wider screenshot fixture exists and the implementation can preserve source order byte-for-byte. If a future split changes generated `styles.css` bytes, review it as a separate CSS behavior-risk slice.

## M25.60 Implementation

M25.60 applies the exact audited split as eight adjacent source modules:

| Order | Source module |
| ---: | --- |
| 40 | `styles-src/40-app-diary-surfaces.css` |
| 41 | `styles-src/41-uicore-segmented-primitives.css` |
| 42 | `styles-src/42-living-status-segmented-override.css` |
| 43 | `styles-src/43-app-profile-surfaces.css` |
| 44 | `styles-src/44-shared-module-shell.css` |
| 45 | `styles-src/45-app-bill-birthday-surfaces.css` |
| 46 | `styles-src/46-uicore-distribution-primitives.css` |
| 47 | `styles-src/47-app-cost-finance-surfaces.css` |

The module concatenation remains byte-identical to the pre-split `styles.css`. The live audit keeps segment adjacency, owner groups, 129 rules, 99 selectors, and the scoped `living-status-segmented-override` boundary machine-verifiable.

## Version Boundary

M25.57 adds planning tooling, docs, tests, and evidence only. It does not change `styles-src/`, generated `styles.css`, runtime code, parser output, index schema, projection payload, PrismSpec schema, SDK naming policy, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh still belongs to the accumulated source-ahead line and must bump to `1.3.0-rc.20`.

M25.60 changes source-module file ownership only. Generated `styles.css`, runtime code, parser output, index schema, projection payload, PrismSpec schema, SDK naming policy, and release package contents remain unchanged.
