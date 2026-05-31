# Prism Builder Pane Shell Renderer Boundary

Status: M25.56 behavior-preserving pane shell renderer extraction.

## Ownership

`src/plugin/prism-builder-pane-shell-renderer.ts` owns the stable shell DOM:

- Header title and `prism@1` source status.
- Mobile config/preview tabs and active class.
- Semantic summary callback placement.
- Config and preview pane layout hosts.
- Config facet options host.
- Preview metadata, result, and Markdown source hosts.

`PrismBuilderModal` still owns:

- Obsidian Modal lifecycle and `contentEl.empty()`.
- Pane state and `switchPrismBuilderPaneScrollTops()`.
- DOM scroll capture/restore and three-stage restoration timing.
- Semantic summary rendering and config control rendering callbacks.
- Footer workflow callbacks.
- Preview refresh scheduling and async preview execution.

The renderer only forwards `onPaneChange(pane)`. It does not mutate pane state or call scroll restoration.

## Browser Evidence

Run:

```sh
npm run capture:ui-pane-shell-renderer
```

The archived fixture evidence lives under `reports/plugin-ui-browser-baseline/m25.56-prism-builder-pane-shell-renderer/`.

The `9/9` gate proves:

- Desktop structural rerenders preserve inner config scroll.
- Desktop primary control changes preserve inner config scroll.
- Mobile tabs remain sticky and do not overlap the global summary.
- Mobile config and preview preserve independent outer content positions across round trips.
- Desktop/mobile surfaces remain horizontally bounded.
- All three M25.56 screenshot hashes remain identical to M25.55.

## Stop Point

The narrow Prism Builder shell series stops here. A later split requires a new responsibility audit and concrete duplication or change-risk evidence. Do not extract Modal lifecycle, three-stage restore scheduling, preview scheduling, or footer workflow merely to reduce line count.

Do not combine future Builder work with CSS regrouping, PrismSpec changes, parser/index/projection changes, release evidence refresh, SDK naming migration, or `Atom*` compatibility aliases.

## Version Boundary

M25.56 changes plugin UI source and regenerates tracked root `main.js`, so it enters the accumulated `1.3.0-rc.20` plugin artifact candidate. It does not refresh the signed `1.3.0-rc.19` zip artifact. `PARSER_VERSION` remains `1.0.2`; CSS, parser output, index schema, projection payload, PrismSpec, SDK naming policy, and release zip remain unchanged.
