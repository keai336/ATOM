# UI CSS App Profile Finance Source-Segment Implementation

Status: M25.60 source-order preserving CSS module split. Generated `styles.css` remains byte-identical.

## Purpose

M25.60 converts the M25.57 proposal and M25.59 screenshot prerequisite into a live source-module boundary. It splits the former `styles-src/40-app-profile-finance-surfaces.css` file into eight adjacent files without reordering selectors or changing declarations.

## Source Order

| Order | Module | Classification |
| ---: | --- | --- |
| 40 | `app-diary-surfaces` | owner-pure `app-surfaces` |
| 41 | `uicore-segmented-primitives` | owner-pure `uicore-primitives` |
| 42 | `living-status-segmented-override` | scoped cross-owner override |
| 43 | `app-profile-surfaces` | owner-pure `app-surfaces` |
| 44 | `shared-module-shell` | owner-pure `shared-view-shell` |
| 45 | `app-bill-birthday-surfaces` | owner-pure `app-surfaces` |
| 46 | `uicore-distribution-primitives` | owner-pure `uicore-primitives` |
| 47 | `app-cost-finance-surfaces` | owner-pure `app-surfaces` |

The split raises the source-module inventory from 12 to 19 modules. The remaining inventory is 6 mixed, 12 owner-pure, 1 token-only, and 596/596 classified root selectors.

## Commands

```bash
npm run check:css-source-modules
npm run check:css-owner-pure-plan
npm run audit:css-mixed-bridges
npm run audit:css-source-segments
npm run capture:ui-app-profile-finance-segmentation
```

## Cascade Boundary

- Keep orders `40` through `47` adjacent.
- Keep `living-status-segmented-override` directly after `uicore-segmented-primitives`.
- Keep `shared-module-shell` before bill and birthday surfaces.
- Keep `uicore-distribution-primitives` before cost and finance surfaces.
- Treat any future generated `styles.css` byte change as a separate behavior-risk CSS slice.

## Version Boundary

M25.60 changes CSS source-module ownership only. It does not change generated `styles.css`, `main.js`, runtime code, parser output, index schema, projection payload, PrismSpec schema, SDK naming policy, or release package contents. Keep `atom@1.3.0-rc.19`; the next plugin artifact refresh remains a separate `1.3.0-rc.20` decision.
