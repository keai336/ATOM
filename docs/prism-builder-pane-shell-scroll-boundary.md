# Prism Builder Pane Shell and Scroll Boundary

Status: M25.54 mobile pane scroll fix and M25.55 DOM helper follow-up evidence.

## Current Boundary

`PrismBuilderModal` still owns the Obsidian modal lifecycle, DOM rebuild, pane buttons, and the three-stage restoration timing:

1. Restore synchronously after `render()`.
2. Restore again in `requestAnimationFrame()`.
3. Restore again in `setTimeout(..., 0)`.

Desktop and mobile use different scroll containers:

| Surface | Active scroll container | Reason |
| --- | --- | --- |
| Desktop | `.atom-prism-builder-config` and `.atom-prism-builder-preview` | Both panes are bounded with `overflow-y: auto`. |
| Mobile | `.atom-prism-builder-content` | The responsive overlay makes both inner panes `overflow: visible` and shows one pane at a time. |

## M25.54 Fix

Before M25.54, switching from a long mobile config pane to a shorter preview pane could clamp the outer content scroll position to zero. Returning to config then lost the previous position.

M25.54 adds:

- `src/plugin/prism-builder-pane-scroll-state.ts` for independent `config` and `preview` outer content positions.
- Sticky mobile pane tabs so the switch remains reachable while the outer content scrolls.
- A `48px` mobile summary offset so sticky tabs and the sticky global summary do not overlap.
- A fixture browser gate for `config -> preview -> config -> preview` round trips.

## Browser Evidence

Run:

```sh
npm run capture:ui-pane-shell-boundary
```

The archived fixture evidence lives under `reports/plugin-ui-browser-baseline/m25.54-pane-shell-scroll-boundary/`.

The gate proves:

- Desktop structural rerenders preserve inner config scroll.
- Desktop primary control changes preserve inner config scroll.
- Mobile tabs remain sticky and do not overlap the global summary.
- Mobile config scroll returns to `160` after a preview round trip.
- Mobile preview state remains independent from config scroll.
- Desktop/mobile surfaces remain horizontally bounded.

## M25.55 Follow-up

M25.55 moves DOM-bound `scrollTop` capture/restore into `src/plugin/prism-builder-dom-scroll-state.ts`. `PrismBuilderModal.renderPreservingScroll()` keeps the synchronous, animation-frame, and zero-delay restoration order. `npm run capture:ui-dom-scroll-helper` archives a fresh `9/9` browser report and three screenshots with hashes identical to M25.54.

## M25.56 Follow-up

M25.56 moves stable header, mobile tabs, config/preview layout, and preview host DOM into `src/plugin/prism-builder-pane-shell-renderer.ts`. `PrismBuilderModal` keeps lifecycle, pane state transitions, scroll restoration timing, footer workflow, and preview scheduling. `npm run capture:ui-pane-shell-renderer` archives a fresh `9/9` browser report and three screenshots with hashes identical to M25.55.

## Future Split Rules

The narrow pane-shell split series stops after M25.56. Any later Builder split requires a new responsibility audit and concrete duplication or change-risk evidence.

Do not combine the next pane-shell cut with:

- CSS owner-family regrouping.
- PrismSpec, parser, index, or projection schema changes.
- Host workflow, preset schema, or preview execution changes.
- SDK naming migration or `Atom*` compatibility aliases.
- Release evidence refresh.

## Version Boundary

M25.54 changes plugin UI source and responsive CSS behavior, and regenerates tracked root `main.js`, so it enters the accumulated `1.3.0-rc.20` plugin artifact candidate. It does not refresh the signed `1.3.0-rc.19` zip artifact. `PARSER_VERSION` remains `1.0.2`; parser output, index schema, projection payload, PrismSpec, SDK naming policy, and release zip remain unchanged.

M25.55 changes plugin UI source and regenerates tracked root `main.js`, but does not change CSS or user-visible behavior. It remains part of the same accumulated `1.3.0-rc.20` plugin artifact candidate and does not refresh the signed `1.3.0-rc.19` zip artifact.

M25.56 changes plugin UI source and regenerates tracked root `main.js`, but does not change CSS or user-visible behavior. It remains part of the same accumulated `1.3.0-rc.20` plugin artifact candidate and does not refresh the signed `1.3.0-rc.19` zip artifact.
