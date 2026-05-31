# UI CSS Affected-Surface Screenshot Prerequisite

Status: M25.59 browser evidence gate for the planned `app-profile-finance-surfaces` source-segment split. This slice does not authorize selector movement.

## Command

```bash
npm run capture:ui-affected-surfaces
```

The command reuses `scripts/smoke-ui-browser.mjs`, runs the expanded `11/11` browser smoke suite, and writes fixture-level evidence under `reports/plugin-ui-browser-baseline/m25.59-css-affected-surface-prerequisite/`.

## Added Surface Evidence

The M25.59 fixture adds six representative surfaces:

| Surface | Representative CSS coverage |
| --- | --- |
| Diary | related items, dashboard KPI cards, diary columns |
| Profile | activity explanation chain, rule summary, sample records |
| Compass | shared module shell, distribution rows, birthday cards |
| Wallet | bill list, wallet links, income and expense rows |
| Living cost | segmented control override, category list, cumulative trend chart |
| Finance | segmented tabs, chart legend, ranking rows, drilldown summary |

Each surface is captured once at `1280x900` and once at `430x860`, for 12 affected-surface PNG files. The generated report records byte lengths and SHA-256 digests.

## Browser Boundary

- The project Playwright capture completed with `11/11` checks passing.
- The Codex in-app Browser plugin rejected the `file://` local target under its URL safety policy. No workaround was used.
- Generated desktop and mobile PNG files were visually inspected after capture. The narrow profile, living-cost, and finance screenshots remain readable and bounded.

## Stop Rule

M25.59 satisfies the wider screenshot prerequisite requested by the M25.57 proposal. It still does not authorize selector movement, generated `styles.css` changes, runtime changes, or release artifact refresh. Any implementation must be a separate source-order-preserving CSS slice with before/after capture, CSS parity gates, and release-boundary review.

M25.60 consumes this prerequisite in a separate eight-file source-order preserving split. Its `capture:ui-app-profile-finance-segmentation` evidence keeps all 12 affected-surface screenshot hashes identical to M25.59.

## Version Boundary

Keep `atom@1.3.0-rc.19`. This slice changes fixture evidence, browser smoke coverage, docs, tests, and reports only. The next plugin artifact refresh remains a separate `1.3.0-rc.20` candidate decision.
