# Chart.js Bundle Boundary

`npm run audit:chartjs-boundary` records the current Chart.js runtime boundary and runs standalone esbuild probes for future slimming decisions.

## Current Runtime

- `src/view/chart-adapter.ts` is the only runtime file that imports `chart.js`.
- `ChartAdapter` uses `await import("chart.js")` and registers only the Arc, Bar, Doughnut, and Line components required by current macro charts.
- The release target is a single CommonJS `main.js`, so the dynamic import still remains inside the one packaged bundle.
- `src/view/uicore-chart.ts` owns macro `bar`, `doughnut`, and `line` primitives.
- Heatmaps, rank rows, distribution rows, and micro bars stay on DOM/CSS primitives.
- `chartjs-plugin-annotation` remains an intentional dev dependency. Runtime thresholds use the local `atomThresholds` plugin.

## Probe Boundary

The audit compares:

1. Current-style dynamic namespace import.
2. Static named import.
3. Lazy local named wrapper.

The lazy local named-wrapper result is a theoretical opportunity only. It is not a measured `main.js` reduction and does not authorize a runtime change.

## Next Spike Gate

A separate runtime spike may test a lazy local named wrapper. Before merge it must prove:

- tracked `main.js` rebuild and bundle profile improvement;
- existing chart lifecycle tests still pass;
- desktop and mobile Obsidian chart rendering still works;
- threshold lines, doughnut charts, bar charts, line charts, theme updates, and teardown remain correct;
- release package static audit still passes.

ESM chunk splitting remains out of scope until Obsidian desktop/mobile plugin loading, relative chunk paths, and release zip layout are explicitly validated.

## Boundary

M25.62 adds tooling, tests, docs, and evidence only. It does not change runtime source, tracked `main.js`, ChartAdapter behavior, parser output, atom identity, index schema, projection persisted payload, PrismSpec, CSS, SDK naming policy, or the signed `atom@1.3.0-rc.19` artifact.

Do not add `Atom*` compatibility aliases; `LifeOS*` remain the current supported names.
