# Prism Builder DOM Scroll Helper Boundary

Status: M25.55 behavior-preserving DOM scroll helper extraction.

## Ownership

`src/plugin/prism-builder-dom-scroll-state.ts` owns only DOM-bound scroll reads and writes:

- Capture `.atom-prism-builder-content` outer `scrollTop`.
- Capture `.atom-prism-builder-config` inner `scrollTop`.
- Capture `.atom-prism-builder-preview` inner `scrollTop`.
- Restore the same three values when matching pane nodes exist.
- Fall back to zero for absent inner panes during capture.

`PrismBuilderModal.renderPreservingScroll()` still owns the lifecycle sequence:

1. Capture before `render()`.
2. Restore synchronously after `render()`.
3. Restore again in `requestAnimationFrame()`.
4. Restore again in `setTimeout(..., 0)`.

M25.55 does not generalize the helper into Template workflow code. That surface has a separate selector set and remains outside this cut.

## Browser Evidence

Run:

```sh
npm run capture:ui-dom-scroll-helper
```

The archived fixture evidence lives under `reports/plugin-ui-browser-baseline/m25.55-prism-builder-dom-scroll-helper/`.

The `9/9` gate proves:

- Desktop structural rerenders preserve inner config scroll.
- Desktop primary control changes preserve inner config scroll.
- Mobile tabs remain sticky and do not overlap the global summary.
- Mobile config and preview preserve independent outer content positions across round trips.
- Desktop/mobile surfaces remain horizontally bounded.
- All three M25.55 screenshot hashes remain identical to M25.54.

## M25.56 Follow-up

M25.56 moves pane button and layout rendering into `src/plugin/prism-builder-pane-shell-renderer.ts`. It keeps:

- Modal-owned lifecycle timing.
- DOM helper ownership.
- Mobile per-pane outer content state.
- Sticky tabs and summary offset.
- The same desktop/mobile browser gate with M25.55/M25.56 screenshot hash parity.

The narrow Builder shell series stops after M25.56. A later split requires a new responsibility audit and concrete change-risk evidence.

Do not combine that cut with CSS regrouping, PrismSpec changes, parser/index/projection changes, release evidence refresh, SDK naming migration, or `Atom*` compatibility aliases.

## Version Boundary

M25.55 changes plugin UI source and regenerates tracked root `main.js`, so it enters the accumulated `1.3.0-rc.20` plugin artifact candidate. It does not refresh the signed `1.3.0-rc.19` zip artifact. `PARSER_VERSION` remains `1.0.2`; CSS, parser output, index schema, projection payload, PrismSpec, SDK naming policy, and release zip remain unchanged.
