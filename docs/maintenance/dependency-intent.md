# Dependency Intent

最后更新：2026-05-31

本文件记录“存在但不一定直接导入”的依赖意图。维护原则是：依赖要么被源码直接使用，要么有明确保留理由、风险边界和复核条件。

| Dependency | Kind | Used by | Intent | Bundle risk | Decision |
| --- | --- | --- | --- | --- | --- |
| `chart.js` | dependency | `src/view/uicore-chart.ts` and script chart facade | Runtime chart rendering. | Included in `main.js`; controlled by bundle budget. | Keep as runtime dependency. |
| `chartjs-plugin-annotation` | devDependency | Historical M3 Chart.js annotation design; not directly imported by current runtime source. | Reserve the official annotation plugin as a documented option for future threshold/waterline chart work while the runtime uses a lightweight local plugin. | Direct runtime import previously pushed `main.js` over the bundle gate; any future import must pass bundle budget and UI smoke gates. | Keep as intentional dev dependency; do not import until a runtime chart feature explicitly needs it and release evidence is refreshed. |
| `playwright-core` | devDependency | Browser smoke and website smoke scripts. | Browser automation without bundling browser binaries into the plugin package. | Not part of runtime bundle. | Keep as tooling dependency. |

## Review Rules

- A dependency that is neither imported nor listed here should be treated as removal candidate.
- Moving `chartjs-plugin-annotation` from intent to runtime usage requires `npm run build`, `npm run audit:bundle-budget`, `npm run smoke:ui`, and release evidence refresh.
- Removing `chartjs-plugin-annotation` is allowed only after updating historical docs that still describe it as intentionally installed but not imported.
- Run `npm run audit:chartjs-boundary` before changing Chart.js imports, registration, lazy loading, or annotation strategy.
