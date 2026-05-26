# M19 Beta Readiness Audit

日期：2026-05-26

当前线：`atom@1.3.0-beta.8`

分支：`codex/prism-builder-v1`

阶段：M19.9 Beta Readiness Audit

## 1. 总结论

M19.1 到 M19.8 已按独立切片完成并提交。当前 beta 线从“已有 M18 guardrails”推进到“Builder 防跳顶覆盖更完整、UICore 热点继续拆分、性能预算可重复、App Graph/runtime 边界更清楚、extension package authoring 有本地验证入口”的状态。

版本结论：

- Runtime version：保持 `1.3.0-beta.8`
- Parser version：保持 `1.0.2`
- Index schema：保持 `4`
- Release package：不刷新 `dist/atom-1.3.0-beta.8.zip`

原因：M19 没有改变 parser 输出、atom id、index schema、Prism executor 语义、external loader runtime 行为或用户可见 runtime lifecycle 行为。M19 中触及 `main.js` 的变更均为内部 source split / helper extraction，并由回归测试覆盖。为了避免同版本 release artifact 含义混淆，本轮不运行 `npm run release:prepare`。

## 2. 切片提交

| 阶段 | 提交 | 报告 | 结论 |
| --- | --- | --- | --- |
| M19.1 | `4367489` | `reports/m19.1-baseline-evidence-review-2026-05-26.zh.md` | current-line evidence 和 beta.8 release artifact 复核通过 |
| M19.2 | `cb5f9fc0` | `reports/m19.2-prism-builder-smoke-expansion-2026-05-26.zh.md` | Builder 9 个主要控件防跳顶 browser smoke 覆盖 |
| M19.3 | `2aee06e` | `reports/m19.3-uicore-chart-split-2026-05-26.zh.md` | Chart helpers 移入 `src/view/uicore-chart.ts` |
| M19.4 | `1d2cbb9` | `reports/m19.4-uicore-list-rank-split-2026-05-26.zh.md` | List/rank/record primitives 移入 `src/view/uicore-list.ts` |
| M19.5 | `b42a87c` | `reports/m19.5-performance-budget-guard-2026-05-26.zh.md` | 新增 `npm run audit:perf-budget` |
| M19.6 | `ee8176a` | `reports/m19.6-app-graph-diagnostics-boundary-2026-05-26.zh.md` | App Graph model/layout/search helper 模块化 |
| M19.7 | `e80c077` | `reports/m19.7-extension-package-authoring-2026-05-26.zh.md` | 新增 app package validator、示例包和测试 |
| M19.8 | `2d51865` | `reports/m19.8-runtime-lifecycle-small-slice-2026-05-26.zh.md` | Runtime status notifier 小切片抽出 |

## 3. 当前结构状态

| 文件 | 行数 | 状态 |
| --- | ---: | --- |
| `src/view/uicore.ts` | 1,098 | 继续作为 public facade |
| `src/view/uicore-calendar.ts` | 510 | 内部 calendar/heatmap module |
| `src/view/uicore-chart.ts` | 417 | 内部 chart module |
| `src/view/uicore-list.ts` | 349 | 内部 list/rank/record module |
| `src/apps/app-graph-renderer.ts` | 467 | DOM renderer |
| `src/apps/app-graph-model.ts` | 346 | App Graph model/layout/search helpers |
| `src/core/AtomRuntime.ts` | 744 | Runtime orchestrator |
| `src/core/runtime/RuntimeStatusNotifier.ts` | 61 | Runtime status notification helper |

## 4. 最终验证

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm test` | 通过，231/231 tests passed |
| `npm run build` | 通过 |
| `npm run smoke:ui` | 通过，8/8 checks passed |
| `npm run audit:bundle-budget` | 通过，3/3 within budget |
| `npm run audit:perf-budget` | 通过，5/5 within budget，177ms total |
| `npm run audit:ui-screenshots -- --strict` | 通过，screenshot audit COMPLETE |
| `npm run export:app` | 通过，刷新 `reports/plugin-app-output-2026-05-26.json` |
| `npm run parity:check` | 通过，26 checks passed |
| `npm run validate:app-package -- examples\app-package\minimal\atom-app.json` | 通过 |
| `npm run release:prepare` | 未运行，原因是没有 runtime version bump，不刷新同版本 release artifact |

说明：`npm run audit:perf-budget` 曾在与全量测试并行时出现一次 `parse-index` 超预算；单独重跑作为最终性能证据时 5/5 通过。性能预算门禁应按独占/低负载方式判定。

## 5. 当前证据

| 证据 | 当前值 |
| --- | --- |
| Browser smoke | `reports/plugin-ui-browser-smoke-2026-05-26.md`，8/8 pass |
| Performance budget | `reports/plugin-performance-budget-1.3.0-beta.8.md`，5/5 pass |
| Bundle budget | `../reports/plugin-bundle-budget-1.3.0-beta.8.md`，3/3 pass |
| UI screenshot audit | `reports/plugin-ui-parity-screenshot-audit-2026-05-26.md`，COMPLETE |
| App export | `reports/plugin-app-output-2026-05-26.json` |
| JS parity | `../reports/plugin-js-parity-1-3-0-beta-8.md`，26 checks pass |

Bundle budget 当前值：

| Artifact | 当前大小 | Max | 状态 |
| --- | ---: | ---: | --- |
| `main.js` | 766,171 bytes | 850 KiB | pass |
| `styles.css` | 106,993 bytes | 130 KiB | pass |
| `dist/atom-1.3.0-beta.8.zip` | 381,569 bytes | 450 KiB | pass |

## 6. 后续建议

M19 当前目标已完成。下一步如果继续推进，建议单独开 M20，优先级如下：

1. Release artifact decision：如果要把 M19 内部重构作为可安装包交付，应 bump 到下一 beta 后运行 `npm run release:prepare`。
2. Runtime lifecycle：只选择 startup recovery decision 或 projection maintenance scheduler 其中一个继续小切片，不做横向大搬迁。
3. App package validator：后续可以把 CLI 报告接入 CI 或 docs 生成，但不要扩大 external script execution 能力。
