# UI CSS Browser Screenshot Baseline

Status: M25.49 CSS owner-pure regrouping and pane-shell maintenance prerequisite.

## Purpose

- Capture the current Prism Builder fixture appearance before selector regrouping or pane-shell work.
- Keep screenshot generation separate from the default `npm run smoke:ui` behavior.
- Provide a small, reviewable desktop/mobile evidence set without changing CSS, runtime, schema, or release artifacts.

## Command

```bash
npm run capture:ui-css-baseline
```

The command reuses `scripts/smoke-ui-browser.mjs`, runs the full browser smoke suite, and writes the baseline under `reports/plugin-ui-browser-baseline/m25.49-css-pane-prerequisite/`.

## Captures

| Screenshot | Viewport | State |
| --- | --- | --- |
| `prism-builder-desktop-config.png` | `1280x640` | Desktop Builder config pane before the scroll regression check |
| `prism-builder-mobile-config.png` | `430x860` | Mobile Builder config pane before pane switching |
| `prism-builder-mobile-preview.png` | `430x860` | Mobile Builder preview pane after pane switching |

Each generated report records the source smoke check, phase, viewport, byte length, and SHA-256 digest.

## Boundary

- This is fixture-level browser evidence. It does not replace `npm run audit:ui-screenshots -- --strict`, which audits the stored release screenshot inventory.
- The M25.49 baseline does not authorize CSS selector movement by itself. Each owner-family regrouping slice must regenerate screenshots, inspect visual parity, run CSS parity gates, and review release boundaries.
- Pane-shell or scroll-restoration maintenance must keep the same browser-level evidence precondition.
- Do not combine screenshot baseline refresh with runtime, parser, projection, PrismSpec, SDK naming, alias, or release artifact changes.

## M25.54 Continuation

`npm run capture:ui-pane-shell-boundary` archives the M25.54 pane-shell / scroll-restoration continuation under `reports/plugin-ui-browser-baseline/m25.54-pane-shell-scroll-boundary/`. It extends the fixture gate with sticky mobile tabs, a non-overlapping summary offset, and `config -> preview -> config -> preview` outer content scroll round-trip evidence.

## M25.55 Continuation

`npm run capture:ui-dom-scroll-helper` archives the behavior-preserving M25.55 DOM scroll helper extraction under `reports/plugin-ui-browser-baseline/m25.55-prism-builder-dom-scroll-helper/`. It reruns the same `9/9` browser gate and keeps all three screenshot hashes identical to M25.54.

## M25.56 Continuation

`npm run capture:ui-pane-shell-renderer` archives the behavior-preserving M25.56 pane shell renderer extraction under `reports/plugin-ui-browser-baseline/m25.56-prism-builder-pane-shell-renderer/`. It reruns the same `9/9` browser gate and keeps all three screenshot hashes identical to M25.55.

## M25.59 Continuation

`npm run capture:ui-affected-surfaces` archives the M25.59 wider affected-surface prerequisite under `reports/plugin-ui-browser-baseline/m25.59-css-affected-surface-prerequisite/`. It expands the browser smoke gate to `11/11` checks and stores desktop/mobile fixture evidence for diary, profile, compass, wallet, living-cost, and finance surfaces. This satisfies the M25.57 screenshot prerequisite but does not authorize selector movement.

## M25.60 Continuation

`npm run capture:ui-app-profile-finance-segmentation` archives the M25.60 eight-file source-segment implementation under `reports/plugin-ui-browser-baseline/m25.60-css-app-profile-finance-segmentation/`. It reruns the `11/11` browser gate and must keep the 12 affected-surface screenshot hashes identical to M25.59 because generated `styles.css` remains byte-identical.
