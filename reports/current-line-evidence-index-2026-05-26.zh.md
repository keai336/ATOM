# Current Line Evidence Index

日期：2026-05-26

当前线：`atom@1.3.0-beta.10`

分支：`codex/prism-builder-v1`

索引性质：当前开发线证据导航，不代表 final release 签发。

## 1. 当前版本状态

| 项 | 当前值 | 证据 |
| --- | --- | --- |
| Runtime version | `1.3.0-beta.10` | `package.json` |
| Parser version | `PARSER_VERSION = 1.0.2` | `src/constants.ts` |
| Index schema version | `INDEX_SCHEMA_VERSION = 4` | `src/constants.ts` |
| Latest packaged runtime | `dist/atom-1.3.0-beta.10.zip` | workflow scroll fix beta.10 安装包 |
| Browser smoke | `reports/plugin-ui-browser-smoke-2026-05-26.md` | workflow scroll gate，9/9 pass |
| Bundle budget | `../reports/plugin-bundle-budget-1.3.0-beta.10.md` | strict budget audit |
| Release package audit | `../reports/plugin-release-package-1.3.0-beta.10.md` | static release package audit |
| Performance budget | `reports/plugin-performance-budget-1.3.0-beta.10.md` | performance budget gate，5/5 pass |
| UI screenshot audit | `../reports/plugin-ui-parity-screenshot-audit-2026-05-26.md` | strict screenshot audit |
| JS parity | `../reports/plugin-js-parity-1-3-0-beta-9.md` | M20.6 beta.9 gate，26 checks pass |
| App export | `../reports/plugin-app-output-2026-05-26.md` | current app export evidence |
| Release readiness | `reports/m20-release-readiness-2026-05-26.zh.md` | M20.7 final readiness |

说明：

- `1.3.0-beta.10` 是当前活跃 beta 线，不是 `v1.0.0 final`。
- `v1.0.0 final` 只能由独立 rc/final 证据线人工签发，不能由当前 beta 线自动推断。
- M19 主要是 guardrail、tooling、测试和内部拆分；没有刷新同版本 beta.8 artifact。
- M20 通过明确 release decision 把 M19 后源码交付为 `1.3.0-beta.9` 可安装 beta artifact。
- 当前 beta.10 线用于交付模板插入工作流滚动保持修复，parser/index schema 不变。

## 2. M18 当前线主证据

| 阶段 | 提交 | 证据文件 | 当前结论 |
| --- | --- | --- | --- |
| M18.1 全维度审计 | `5fe5884` | `reports/m18-current-codebase-detailed-audit-2026-05-26.zh.md` | 当前代码库可用，但需要补 browser smoke、UICore 拆分、extension schema、script trust 和证据索引 |
| M18.2 runtime 生命周期修复 | `1867fa6` | `docs/goals/M18-current-state-audit/M18.2-runtime-boundary-and-lifecycle-audit.md` | `cancelScheduledProjectionMaintenance()` 在 shutdown 中覆盖，runtime bump 到 `1.3.0-beta.8` |
| M18.3 UI budget guardrails | `c815085` | `docs/goals/M18-current-state-audit/M18.3-uicore-and-css-modularization.md` | bundle/CSS budget guard 已落地，不 bump |
| 路线报告 | `87a09c8` | `reports/m18-follow-up-improvement-roadmap-2026-05-26.zh.md` | 后续按 R1-R5 推进 |
| R1 Browser UI smoke | `7bf6012` | `reports/m18.4-browser-ui-smoke-2026-05-26.zh.md` | `npm run smoke:ui` 覆盖 Builder、Workflow、App Graph、Settings、Finance |
| R2 UICore calendar split | `56f3ea5` | `reports/m18.5-uicore-calendar-split-2026-05-26.zh.md` | 日历热力图实现移入内部模块，public `LifeOSUICore` facade 不变 |
| R3 Extension API schema | `bc18fa3` | `reports/m18.6-extension-api-schema-2026-05-26.zh.md` | Extension API stability docs 与 app package schema 已落地 |
| R4 Script trust model | `de672da` | `reports/m18.7-script-trust-model-2026-05-26.zh.md` | trusted-local 脚本边界、blocked host capabilities 和 review rule 已文档化 |
| R5 Evidence index | 当前提交 | `reports/m18.8-current-line-evidence-index-2026-05-26.zh.md` | 当前线证据集中索引，降低后续审计成本 |

## 3. M19/M20 当前优化与发包线证据

| 阶段 | 提交 | 证据文件 | 当前结论 |
| --- | --- | --- | --- |
| M19 master goal | `0cad08a` | `docs/goals/M19-optimization/M19.1-post-m18-optimization-master-goal.md` | M19 一次性优化路线已定义，要求分切片提交与版本决策 |
| M19.1 baseline review | 当前提交 | `reports/m19.1-baseline-evidence-review-2026-05-26.zh.md` | beta.8 zip、bundle budget 与 current-line evidence 复核通过，不需要 release prepare 或版本 bump |
| M19.2 Builder smoke expansion | 当前提交 | `reports/m19.2-prism-builder-smoke-expansion-2026-05-26.zh.md` | Builder 主要配置控件 browser smoke 防跳顶覆盖已扩展到 9 个控件，`npm run smoke:ui` 为 8/8 pass |
| M19.3 UICore chart split | 当前提交 | `reports/m19.3-uicore-chart-split-2026-05-26.zh.md` | Chart shell/bar/doughnut/line/dual-axis 实现移入 `src/view/uicore-chart.ts`，public `LifeOSUICore` facade 不变 |
| M19.4 UICore list split | 当前提交 | `reports/m19.4-uicore-list-rank-split-2026-05-26.zh.md` | Rank/list/compass/record/bounded list primitives 移入 `src/view/uicore-list.ts`，public `LifeOSUICore` facade 不变 |
| M19.5 Performance budget guard | 当前提交 | `reports/m19.5-performance-budget-guard-2026-05-26.zh.md` | 新增 deterministic synthetic large-vault 性能预算门禁，5/5 checks pass，`npm test` 为 220/220 pass |
| M19.6 App graph boundary cleanup | 当前提交 | `reports/m19.6-app-graph-diagnostics-boundary-2026-05-26.zh.md` | App Graph model/layout/search/grouping helpers 移入 `src/apps/app-graph-model.ts`，renderer public entry 与 UI 行为不变 |
| M19.7 Extension package authoring UX | 当前提交 | `reports/m19.7-extension-package-authoring-2026-05-26.zh.md` | 新增 `npm run validate:app-package`、minimal example 和 validator tests，external loader/runtime 行为不变 |
| M19.8 Runtime lifecycle small slice | 当前提交 | `reports/m19.8-runtime-lifecycle-small-slice-2026-05-26.zh.md` | Runtime status listener/throttle/immediate-flush 逻辑移入 `src/core/runtime/RuntimeStatusNotifier.ts`，start/stop/dirty 语义不变 |
| M19.9 Beta readiness audit | 当前提交 | `reports/m19-beta-readiness-audit-2026-05-26.zh.md` | M19 全切片收口完成，最终门禁通过，保持 `1.3.0-beta.8` 且不刷新同版本 release artifact |
| M20.1 Release artifact delta audit | 当前提交 | `reports/m20.1-release-artifact-delta-audit-2026-05-26.zh.md` | 当前 `main.js` 与 beta.8 zip 内 `main.js` 不一致，beta.8 zip 不包含 M19 后全部源码构建结果 |
| M20.2 Release decision | 当前提交 | `reports/m20.2-release-decision-2026-05-26.zh.md` | 决定发下一 beta，目标版本 `1.3.0-beta.9` |
| M20.3 Version bump | 当前提交 | `reports/m20.3-version-bump-2026-05-26.zh.md` | Runtime version bump 到 `1.3.0-beta.9`，parser/index schema 不变，release zip 待 M20.4 生成 |
| M20.4 Release package prepare | 当前提交 | `reports/m20.4-release-package-prepare-2026-05-26.zh.md` | 已生成 `dist/atom-1.3.0-beta.9.zip`，bundle budget 3/3 pass，zip 内 manifest/package version 均为 beta.9 |
| M20.5 Release package static audit | 当前提交 | `reports/m20.5-release-package-static-audit-2026-05-26.zh.md` | 新增 `npm run audit:release-package`，真实 beta.9 zip 静态审计 10/10 pass |
| M20.6 Install-ready gate | 当前提交 | `reports/m20.6-install-ready-gate-2026-05-26.zh.md` | typecheck/test/build/smoke/bundle/release/perf/screenshot/export/parity/validator 全部通过 |
| M20.7 Release readiness | 当前提交 | `reports/m20-release-readiness-2026-05-26.zh.md` | M20 完成，latest packaged runtime 为 `dist/atom-1.3.0-beta.9.zip`，不是 final |
| Workflow scroll fix | 当前提交 | `src/plugin/template-insert-modal.ts` / `scripts/smoke-ui-browser.mjs` | 模板插入工作流 selection/work 滚动保存恢复，runtime bump 到 `1.3.0-beta.10` |

## 4. R1-R5 交付物索引

| 类型 | 文件 |
| --- | --- |
| 后续路线 | `reports/m18-follow-up-improvement-roadmap-2026-05-26.zh.md` |
| Browser smoke 脚本 | `scripts/smoke-ui-browser.mjs` |
| Browser smoke fixture | `scripts/fixtures/prism-ui-evidence.html` |
| Browser smoke 静态测试 | `tests/ui-browser-smoke.test.ts` |
| Browser smoke 报告 | `reports/plugin-ui-browser-smoke-2026-05-26.md` / `reports/plugin-ui-browser-smoke-2026-05-26.json` |
| UICore calendar 内部模块 | `src/view/uicore-calendar.ts` |
| UICore public facade | `src/view/uicore.ts` |
| UICore split 静态测试 | `tests/uicore-source-split.test.ts` |
| UI/CSS ownership | `docs/ui-css-ownership.md` |
| Extension API 文档 | `docs/extension-api.md` |
| App package JSON Schema | `schemas/atom-app-package.schema.json` |
| Extension API schema 测试 | `tests/extension-api-schema.test.ts` |
| Script trust model 文档 | `docs/script-trust-model.md` |
| Script trust model 静态测试 | `tests/script-trust-model.test.ts` |
| Script runner blocked capability 测试 | `tests/script-runner.test.ts` |
| Current line evidence index | `reports/current-line-evidence-index-2026-05-26.zh.md` |
| Release package audit 脚本 | `scripts/audit-release-package.mjs` |
| Release package audit 测试 | `tests/release-package-audit.test.ts` |

## 5. 当前推荐验证门禁

日常变更至少运行：

| 命令 | 目的 |
| --- | --- |
| `npm run typecheck` | TypeScript 类型边界 |
| `npm test` | 全量 Node test suite |
| `npm run smoke:ui` | browser-level 高风险 UI 交互防回归 |
| `npm run audit:bundle-budget` | runtime bundle、stylesheet、release zip 预算 |
| `npm run audit:release-package` | release zip 必需文件、版本一致和开发材料排除 |
| `npm run audit:perf-budget` | parse/index、projection、consumer、Prism、UICore render 性能预算 |
| `npm run audit:ui-screenshots -- --strict` | UI screenshot/parity strict audit |

发布或证据刷新时额外运行：

| 命令 | 目的 |
| --- | --- |
| `npm run export:app` | 生成 app output 当前证据 |
| `npm run parity:check` | 生成 JS parity 当前证据 |
| `npm run validate:app-package -- examples/app-package/minimal/atom-app.json` | Extension package authoring 示例验证 |
| `npm run release:prepare` | 仅在确实要生成新 release package 时运行 |

## 6. 版本决策摘要

| 阶段 | Runtime version | Parser version | Release package | 原因 |
| --- | --- | --- | --- | --- |
| M18.2 | bump 到 `1.3.0-beta.8` | 保持 `1.0.2` | 需要 | runtime lifecycle 行为修复 |
| M18.3 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/tooling/test guardrail |
| R1 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | browser smoke、fixture、测试和报告 |
| R2 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 内部 source split，public facade 和行为不变 |
| R3 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/schema/test-only |
| R4 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/test-only |
| R5 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/test-only evidence hygiene |
| M19.1 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | docs/evidence review-only |
| M19.2 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | smoke test/fixture/report-only |
| M19.3 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 内部 chart source split，public facade 和行为不变 |
| M19.4 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 内部 list/rank/record source split，public facade 和行为不变 |
| M19.5 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | 新增性能预算 tooling/test/evidence，runtime/parser/index 语义不变 |
| M19.6 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | App Graph 内部 model/renderer 边界拆分，public render entry 和 UI 行为不变 |
| M19.7 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | app package validator/docs/examples/test-only，loader/runtime 行为不变 |
| M19.8 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | Runtime status notifier 内部 helper extraction，lifecycle 行为由 regression 覆盖且不变 |
| M19.9 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | readiness audit/docs/evidence-only；未运行 release prepare，避免同版本 artifact 混淆 |
| M20.1 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | release artifact delta audit，证明 beta.8 zip 与当前 main.js 不一致 |
| M20.2 | 保持 `1.3.0-beta.8` | 保持 `1.0.2` | 不需要 | release decision-only，决定发下一 beta |
| M20.3 | bump 到 `1.3.0-beta.9` | 保持 `1.0.2` | M20.4 生成 | runtime beta version bump，parser/index schema 语义不变 |
| M20.4 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | 需要 | 生成 `dist/atom-1.3.0-beta.9.zip`，bundle budget 通过 |
| M20.5 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | 保持 beta.9 zip | release package static audit tooling/test/evidence，真实 zip 10/10 pass |
| M20.6 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | 保持 beta.9 zip | install-ready gate 全部通过，性能预算单独运行 5/5 pass |
| M20.7 | 保持 `1.3.0-beta.9` | 保持 `1.0.2` | latest packaged runtime | release readiness/docs/evidence-only，M20 收口完成 |
| Workflow scroll fix | bump 到 `1.3.0-beta.10` | 保持 `1.0.2` | 需要 | 修复模板插入工作流选择后跳顶，生成 `dist/atom-1.3.0-beta.10.zip` |

Parser bump 规则：

- 只有 parser 输出、atom id、index schema 或可重建事实语义改变时，才评估 `PARSER_VERSION` bump。
- 当前 workflow scroll fix 没有改变 Markdown 解析输出、atom identity、index schema 或 PrismSpec executor 语义。

## 7. 历史材料边界

以下材料是历史证据，不应被误认为当前 release candidate：

- `dist/atom-1.1.0-*`、`dist/atom-1.2.0-*`、`dist/atom-1.3.0-beta.1` 到 `dist/atom-1.3.0-beta.8`
- `../reports/*alpha*`
- `../reports/*v1.0.0-rc.1*`
- `../reports/legacy-js-*`
- `docs/goals/v1.0-master.md` 中的旧阶段记录

这些文件可用于追溯，但当前线判断应优先看本索引、M20 报告和 `1.3.0-beta.10` 证据。

## 8. 后续维护规则

每次出现以下情况之一，应更新本索引：

- runtime version bump
- parser/index schema bump
- 新 release zip 生成
- parity、app export、screenshot audit 或 bundle budget 证据刷新
- 新增或移除当前线关键 guardrail
- 对 R1-R5 已列交付物做结构性迁移

更新时必须同步说明版本决策，避免只改代码不更新证据口径。
