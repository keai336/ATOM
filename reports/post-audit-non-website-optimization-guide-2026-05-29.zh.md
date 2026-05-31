# Post-Audit 非官网优化报告与执行指导

日期：2026-05-29
分支：`codex/comprehensive-plugin-audit`
基线：`atom@1.3.0-rc.19`

## 0. 范围

本报告只覆盖插件本体和工程体系优化，不包含官网建设、官网内容、官网 smoke、官网截图、官网脚本与官网发布面。

覆盖范围：

- runtime 架构与状态管理
- parser 可维护性
- plugin UI/UX 内部模块化
- UICore / ViewKit / CSS 收敛
- projection compatibility 与 legacy mirror 退出准备
- dependency intent 与 dead code
- release/evidence 治理
- SDK/API 命名与扩展能力
- 自动化守门与版本管理

## 1. 当前非官网状态

本轮已完成的非官网收口：

- 工作区 clean。
- strict-unused 已从 653 条降到 0。
- `.codegraph/` 已加入 ignore。
- app graph overview 残留、死 CSS、过时测试和明显 unused 已清理。
- parser syntax warnings 已通过 SourceIndexer diagnostics 暴露，且保持非持久。
- CachedIndexStore 深 clone、IndexedDB 同源 batch coalescing 已加测试。
- `AtomRuntime` 已拆出 diagnostics assembly、startup rebuild decision、projection maintenance helper。
- `atom@1.3.0-rc.19` release evidence 已入库，测试与 release gate 证据完整。

仍需优化的核心问题：

- `AtomRuntime` 仍有 dirty flush、snapshot wiring、telemetry 等全局编排职责。
- `src/parser/markdown-parser.ts` 的主流程已拆出多轮 helper，list tree builder 也已拆出；parser integration 仍需小步维护。
- `PrismBuilderModal` 剩余职责清单已落到 M25.27，catalog helper 已落到 M25.28，semantic conflict helper 已落到 M25.29，preview orchestration helper 已落到 M25.31，HostAdapter 前置边界测试已落到 M25.32，HostAdapter source split 已落到 M25.33，preview execution helper 已落到 M25.34，preview renderer helper 已落到 M25.39，preview flow helper 已落到 M25.40，preview result controller helper 已落到 M25.41，preview catalog state helper 已落到 M25.42，host workflow helper 已落到 M25.43，legacy form renderer 已落到 M25.45，catalog option read helper 已落到 M25.46，object scope refresh helper 已落到 M25.47，preset binding helper 已落到 M25.48，pane scroll state helper 已落到 M25.54，DOM-bound scroll capture/restore helper 已落到 M25.55，pane shell renderer 已落到 M25.56；Extension SDK compatibility matrix 已落到 M25.35，SDK richer examples 已落到 M25.36，SDK naming no-alias decision 已落到 M25.38；CSS source modules build/parity 已落到 M25.30，owner-pure planning audit 已落到 M25.44，screenshot baseline 已落到 M25.49，三块 adjacent owner-family regroup 已落到 M25.50/M25.51/M25.52，mixed-module bridge stop audit 已落到 M25.53，`app-profile-finance-surfaces` docs-first source-segment proposal 已落到 M25.57，wider affected-surface screenshot prerequisite 已落到 M25.59，八文件 source-order preserving split 已落到 M25.60，bundle owner profile 已落到 M25.61，Chart.js boundary audit 已落到 M25.62，lazy local named-wrapper runtime spike 已落到 M25.63。当前 19 modules 中 6 个 mixed、12 个 owner-pure；Builder shell 窄拆分在 M25.56 暂停，`LifeOSUICore` 和 `ViewKit` 仍是 UI/工程维护热点。
- `IndexSnapshotManager.runtimeNotStartedDiagnostics()` 残留已由 M25.2 处理，runtime-not-started diagnostics 行为保持测试覆盖。
- `chartjs-plugin-annotation` 已由 M25.3 记录为 intentional dependency；后续只有决定移除或直接导入时才需要新切片。
- projection legacy mirror 退出仍处于 policy/evidence 阶段，不能直接删除。
- `LifeOS*` 内部命名仍存在；SDK alias/deprecation policy 已由 `docs/rfcs/sdk-naming-alias-deprecation-policy.md` 落到 M25.37，M25.38 已按用户方向明确当前 RC 线不兼容 `Atom*` alias。后续不做 additive alias；如确实要改名，只能另走 breaking rename proposal、consumer audit、migration/rollback plan、release note 与 release signoff。
- reports/evidence 可追溯性强，但长期会膨胀，需要保留策略。
- M25.49 已补 Prism Builder desktop config、mobile config、mobile preview fixture screenshot baseline；CSS owner-pure 与 pane shell 后续切片已有可重复的 browser-level 前置对照。
- M25.50 已抽出 adjacent `plugin-shell-foundation` owner-pure 模块；当前 10 modules、8 mixed、1 owner-pure、596/596 classified，M25.49/M25.50 三张 Prism Builder screenshots hashes 完全一致。
- M25.51 已把 standalone `.atom-warning` 抽入 adjacent `shared-warning-bridge`；retained `plugin-settings-contract-graph` 与新 bridge 都成为 owner-pure，当前 11 modules、7 mixed、3 owner-pure、596/596 classified，root `styles.css` byte-identical，M25.50/M25.51 三张 Prism Builder screenshots hashes 完全一致。
- M25.52 已把 `.atom-object-stat-label` 从 shared label declaration group 抽入 adjacent `app-label-bridge`；retained `shared-view-foundation` 与新 bridge 都成为 owner-pure，当前 12 modules、6 mixed、5 owner-pure、596/596 classified，declaration values 不变，M25.51/M25.52 三张 Prism Builder screenshots hashes 完全一致。
- M25.53 已新增 `audit:css-mixed-bridges`、owner-group JSON evidence 与 stop rule；remaining mixed modules 不授权继续机械 selector move，下一步优先 pane-shell / scroll-restoration boundary audit 或 docs-first source-segment split proposal。
- M25.54 已完成 Prism Builder pane-shell / scroll-restoration boundary 修复：新增 per-pane mobile outer content scroll state helper，固定移动端 tabs，并将 summary 下移到 `top: 48px` 避免 sticky 重叠；browser fixture `config -> preview -> config -> preview` round trip 9/9 pass。plugin UI/CSS source 进入 rc20 候选，不刷新 rc19 artifact。
- M25.55 已把 Prism Builder outer content、config pane 与 preview pane 的 DOM-bound `scrollTop` capture/restore 移入专用 helper；Modal 继续拥有同步、animation-frame 与 zero-delay 三阶段恢复顺序。browser fixture 9/9 pass，三张 screenshots bytes/SHA-256 与 M25.54 完全一致。plugin UI source 与 tracked root bundle 进入 rc20 候选，不刷新 rc19 artifact。
- M25.56 已把 Prism Builder 稳定 header、mobile tabs、layout、config/preview hosts 与 Markdown source host 移入 callback-only renderer；Modal 继续拥有 lifecycle、pane transition、DOM scroll、three-stage restore、footer workflow 与 preview scheduling。browser fixture 9/9 pass，三张 screenshots bytes/SHA-256 与 M25.55 完全一致。Builder shell 窄拆分在此暂停。
- M25.57 已新增 `audit:css-source-segments` 与 docs-first proposal，锁定 `app-profile-finance-surfaces` 的 8 个连续源码区段、129 条规则、99 个 selector 和唯一 `living-status-segmented-override` cross-owner 区段；planning-only，不移动 selector，不改变 `styles-src/`、generated `styles.css` 或 `main.js`。其 wider affected-surface screenshot fixture 已由 M25.59 补齐。
- M25.53/M25.57 曾两次观察到 `tests/contract-hot-swap.test.ts` teardown 后异步 `IndexStore is not open` 波动；两次都保持业务结果可通过，但暴露 runtime 生命周期尾部未统一收口。
- M25.58 已新增 runtime stopping barrier、initial scan 与 dynamic projection registration task tracking、in-flight vault event waiting、`SourceIndexer.stop()`、IndexedDB queued batch-write drain 和 snapshot second cancel。聚焦回归 35/35、hot-swap stress 连续 8 轮每轮 24/24、full suite 579/579 pass；该 teardown 波动已收口。
- M25.59 已新增 `capture:ui-affected-surfaces`、六类受影响表面 fixture 与 desktop/mobile 12 张 PNG；browser smoke 扩展为 11/11 pass。该切片满足 M25.57 screenshot prerequisite，但不授权 selector movement。
- M25.60 已把原 `app-profile-finance-surfaces` 机械拆为八个相邻 source modules；generated `styles.css` byte-identical，当前 19 modules、6 mixed、12 owner-pure、596/596 classified，M25.59/M25.60 12 张 affected-surface screenshot hashes 完全一致。
- 当前 source-ahead `main.js` 为 `804557` bytes：M25.63 后已低于 bundle budget 的 `800 KiB` warning 线，`npm run audit:bundle-budget` 为 `3/3 within budget`。下一次 rc20 artifact refresh 前仍应保留 bundle ownership/profile review，不把瘦身混入 release 签发提交。
- M25.61 已新增 `audit:bundle-profile`：profile build 与 tracked `main.js` 同为 `819578` bytes，260 inputs、22 owners。最大贡献为 `dependency:chart.js` `197854` bytes（24.14%）、`src/apps` `188289` bytes（22.97%）和 `src/view` `106528` bytes（13.00%）。metafile 只能定位贡献来源，不能证明语义重复；瘦身仍需独立切片。
- M25.62 已新增 `audit:chartjs-boundary`：确认原 `src/view/chart-adapter.ts` 是唯一 runtime `chart.js` import owner，annotation plugin 仍为 0 runtime imports，当前宏观图表只需要 `bar`、`doughnut`、`line`。lazy local named-wrapper standalone CJS probe 比 namespace dynamic import 少 `15206` bytes；该理论机会已由 M25.63 落实到 runtime source。
- M25.63 已落实 Chart.js lazy local named wrapper：新增 `src/view/chart-engine.ts`，`ChartAdapter` 改为 `await import("./chart-engine")`。tracked `main.js` 从 `819578` 降到 `804557` bytes，bundle budget 从 `2 pass / 1 warn / 0 fail` 变为 `3/3 within budget`；该切片改变 runtime source 与 tracked root bundle，进入 rc20 source-ahead 候选，不刷新 rc19 artifact。
- release screenshot strict audit 仍有独立证据刷新缺口：仓库外 `../reports/plugin-ui-parity/plugin/diagnostics-1-3-0-rc-19.json` 尚未归档。不要在 CSS regroup 中复制旧 companion；应另开 evidence-refresh/release 切片重新 export app output、归档 companion 并重跑 strict audit。

## 2. 总体方向

后续优化应按“小切片、强门禁、可回滚”推进。不要继续做跨 runtime/parser/UI/release 的大提交。

优先级：

1. 先做工程守门：把本轮清理成果变成自动检查。
2. 再做低风险清债：dead code、依赖意图、telemetry key、line ending policy。
3. 再拆架构热点：runtime、parser、Prism Builder、UICore/ViewKit。
4. 最后做长期兼容迁移：projection legacy mirror、SDK 命名、外部 app package compatibility。

### 当前多维评分（2026-05-31，不含官网）

评分口径：100 表示该维度已经接近可长期产品化维护；80 表示工程基础稳定但仍有明确热点；70 表示可用但改动风险偏高；低于 70 表示需要优先治理。

| 维度 | 评分 | 当前依据 | 主要扣分点 |
| --- | ---: | --- | --- |
| 总体健康度 | 93/100 | full test suite 593 pass / 0 fail；strict-unused 0 diagnostics；worktree hygiene 19/19 pass；CSS ownership 596/596 selectors covered；M25.58 收口 runtime teardown 波动；M25.61 建立 bundle owner profile；M25.63 清除 bundle warning | projection legacy mirror 兼容债、`LifeOS*` 未来若改名需 breaking proposal、UICore/ViewKit 和 rc20 artifact 签发仍未完成 |
| 架构边界 | 84/100 | Core / parser / runtime / plugin UI / app packages / UICore 边界已经基本成形；M25.58 固定 shutdown ownership 与 producer-settle-before-store-close 顺序 | `AtomRuntime` 仍是生命周期、dirty、snapshot、telemetry 的集中编排层 |
| 职责划分与模块化 | 98/100 | M25.4-M25.55 已拆 runtime/parser 与 Prism Builder 多轮 helper；M25.56 已把稳定 pane shell DOM 移入 callback-only renderer；M25.60 把大型 CSS mixed file 拆为八个相邻 owner-focused modules | `LifeOSUICore`/`ViewKit` 仍是维护热点；Builder 当前应暂停细拆，避免过度模块化 |
| 数据流与状态管理 | 89/100 | indexer、dirty tracker、snapshot recovery、projection maintenance、Prism preview generation guard 均有测试保护；M25.58 把 runtime stop、vault event、indexer drain、snapshot write 和 IndexedDB batch write 串成显式停机顺序 | UI 层仍存在 modal-local state 和 DOM rerender/lifecycle timing 组合风险 |
| 测试与回归保护 | 96/100 | 593 项测试全绿；runtime/parser/projection/UI/release/hygiene/CSS、Builder helper、bundle profile 与 Chart.js boundary 覆盖面高，current-line evidence 可机检；M25.58 增加四条生命周期回归并完成 hot-swap stress 8 x 24/24；M25.59/M25.60 保持 11/11 browser smoke 与 12 张 affected-surface PNG hash parity | 真实 Obsidian 端到端和 release screenshot strict gate 仍需独立刷新 |
| 性能与预算 | 90/100 | perf budget、CSS ownership selector gate、CSS source modules build/parity gate、CSS owner-pure planning gate、IndexedDB batch coalescing、queued batch-write close drain、CachedIndexStore clone 行为已有证据；M25.63 后 source-ahead `main.js` 为 804557 bytes，bundle budget `3/3 within budget` | `src/apps` 与 `src/view` 仍是下一轮 owner 审计候选；rc20 artifact 尚未签发 |
| UI/UX 稳定性 | 88/100 | Prism、settings mobile、template mobile、UICore view specs 均有契约测试；M25.54-M25.56 固定 Builder pane-shell evidence；M25.59 新增 diary/profile/compass/wallet/living-cost/finance desktop/mobile 12 张截图并通过 11/11 browser smoke | Prism Builder 仍是复杂 modal；真实 Obsidian 端到端验证仍需加强 |
| 扩展能力 | 88/100 | app package loader、validator、extension API schema、external Prism presets、semantic preflight、SDK compatibility matrix、loader-compatible richer examples 与 naming no-alias/deprecation policy 已具备基础 | 外部脚本执行信任里程碑仍需独立规划；`LifeOS*` 若未来改名必须另走 breaking rename signoff |
| 版本与发布治理 | 90/100 | rc evidence、release package audit、install simulation、acceptance install、current-line index 与版本 bump 规则明确 | source 已 ahead rc19；下一次 artifact refresh 必须 bump rc20 并重新跑 release gates；仓库外 rc19 screenshot diagnostics companion 尚需独立刷新 |
| 依赖与配置卫生 | 89/100 | dependency intent、strict-unused、worktree hygiene、`.gitattributes` line-ending policy、CSS ownership gate 与 M25.62 Chart.js boundary audit 已落地 | `chartjs-plugin-annotation` 仍需最终取舍；历史文件如需批量 renormalize 必须单独切片处理 |
| 文档与可追溯性 | 89/100 | reports/evidence 丰富，决策边界记录细；CSS source module build/parity 边界已文档化 | 报告体系长期会膨胀，需要 retention policy 和 milestone 摘要机制 |
| 可维护性 | 93/100 | 小切片提交、模块拆分和测试门禁已经形成节奏；M25.58 固定 runtime shutdown boundary；M25.60 把 CSS 热点拆为 19-module live inventory 并保留 byte parity | 核心热点还没完全拆完，部分历史命名和兼容债需要长期计划 |

结论：当前代码库不是“脏乱不可控”，而是“强测试和强证据保护下的中大型插件维护期”。短期不应扩功能，应继续做兼容债和剩余架构热点收口。当前总体可给 93/100；M25.58 已收口 runtime teardown 波动，M25.59 已补齐 wider affected-surface screenshot fixture，M25.60 已完成八文件 CSS source-order split，M25.63 已清除 source-ahead bundle warning。剩余主要门槛是 projection legacy mirror 退出、UICore/ViewKit 分段、rc20 artifact 签发，以及 `LifeOS*` 若未来确需改名时的 breaking rename signoff。

### 当前执行指导（排除官网）

短期最优路线：

1. M25.58 已完成 runtime test-stability 收口；后续新增 timer、detached promise 或 store-writing background task 时，必须按 `docs/runtime-shutdown-lifecycle-boundary.md` 纳入 cancel 或 await。
2. line ending policy 已落到 M25.21：`.gitattributes` 默认文本 LF、Windows scripts CRLF、binary artifacts 标记为 binary，并由 worktree hygiene gate 检查；不要把历史 renormalize 混入功能提交。
3. 回到 M25-D：`parser/list-context.ts` 已落到 M25.23，`parser/protocol-tokens.ts` 已落到 M25.24，`parser/list-tree-builder.ts` 已落到 M25.25；后续 parser 只做收益明确的小切片，必须证明 parser output 不变。
4. M25-C 暂不急着抽 `RuntimeScheduler`；先用重复度证据证明 delayed task 抽象有收益。
5. CSS source modules -> single `styles.css` build/parity 已落到 M25.30，owner-pure planning audit 已落到 M25.44，desktop/mobile fixture screenshot baseline 已落到 M25.49，三块 adjacent regroup 已落到 M25.50/M25.51/M25.52，mixed-module stop audit 已落到 M25.53，`app-profile-finance-surfaces` source-segment proposal 已落到 M25.57，wider affected-surface screenshots 已落到 M25.59，八文件 split 已落到 M25.60；当前 19 modules 中 6 mixed、12 owner-pure。暂停继续机械拆 CSS。
6. projection legacy mirror、`LifeOS*` 命名迁移、SDK compatibility matrix/examples/policy 分别开独立切片，不和 UI/parser 清债混在同一提交里。
7. 单独排期 evidence-refresh/release 切片：重新 export app output，归档仓库外 `diagnostics-1-3-0-rc-19.json`，再跑 `npm run audit:ui-screenshots -- --strict`。不要把这个动作混入 CSS 或 runtime 维护提交。
8. M25.60 已完成 source-order preserving segmentation。后续若触碰这组 CSS，必须保留 8 个连续区段顺序和 `living-status-segmented-override` 相对位置，并重跑 12 张截图。
9. M25.63 已完成 lazy local named-wrapper runtime spike 并清除 bundle warning。下一步若继续 bundle 瘦身，转向 `src/apps` / `src/view` owner audit；不要继续做 Chart.js import-shape micro-optimization。

## 3. M25-A 工程守门与代码卫生

目标：防止 unused、脏文件、报告污染和 release 证据漂移回潮。

建议任务：

- 新增 `check:unused` 脚本，固定 strict-unused 命令。
- 新增 `check:worktree-hygiene` 脚本，检查 `.codegraph/`、`dist/`、coverage、临时日志、本地 release zip 不进入 tracked set。
- 新增 dependency intent 清单：`dependency`, `used-by`, `intent`, `bundle-risk`, `decision`。
- `.gitattributes` 已在 M25.21 落地，锁定文本、Windows scripts 与 binary artifact 策略。
- current-line evidence 登记这些 gate，但不改变 runtime 版本。

建议提交：

- `chore: add unused and worktree hygiene gates`
- `chore: document dependency intent`
- `chore: add line ending policy`（已由 M25.21 落地）

验收：

- `npm run check:unused`
- `npm run typecheck`
- `npm test`
- `git diff --check`
- `git status --short` 为空

版本边界：不 bump 插件版本，不刷新 zip。

## 4. M25-B 残余 dead code 与依赖取舍

目标：让“看起来无用但被保留”的东西都有明确解释。

建议任务：

- `IndexSnapshotManager.runtimeNotStartedDiagnostics()`：
  - 如果复用：让 `AtomRuntime.indexSnapshotDiagnostics()` 调用该 helper。
  - 如果删除：补测试确认 runtime-not-started diagnostics 行为仍在。
- `chartjs-plugin-annotation`：
  - 如果不再计划使用：移除依赖和 lock。
  - 如果保留：在 docs 或 dependency intent 中说明“故意未直接导入，因为 bundle gate”。
- 对 package dependencies 做一次静态 grep 和 bundle impact 检查。

验收：

- `rg -n "runtimeNotStartedDiagnostics"` 符合决策。
- `npm run typecheck`
- `npm test`
- 如果改依赖：`npm run build`、bundle budget、release package audit。

版本边界：依赖变更影响 artifact 时 bump RC 并刷新 release evidence；纯文档说明不 bump。

## 5. M25-C Runtime 剩余编排拆分

目标：继续把 `AtomRuntime` 从全局执行中心收敛为生命周期和依赖装配层。

建议拆分顺序：

1. `RuntimeTelemetry.ts`
   - 集中 telemetry key 常量。
   - 提供 typed setter/helper。
   - 保持现有 telemetry key 不变。
2. `RuntimeDirtyFlush.ts`
   - 承接 foreground dirty refresh、max files、scope path、missing source 处理。
   - 保持 `DirtySourceTracker` 为状态容器。
3. `RuntimeSnapshotRecovery.ts`
   - 把 startup recovery 中 snapshot comparison / source deletion / recovery selection 进一步收敛。
   - `IndexSnapshotManager` 继续负责 snapshot IO 和 diagnostics。
4. `RuntimeScheduler.ts`
   - 只在确有重复时收敛 delayed tasks、projection maintenance、snapshot write timer。

进度注记（2026-05-29）：`RuntimeTelemetry.ts`、`RuntimeDirtyFlush.ts` 与 `RuntimeSnapshotRecovery.ts` 已分别落到 M25.4/M25.5/M25.6；下一步如继续 M25-C，应先确认 delayed task 重复度，再决定是否进入 `RuntimeScheduler.ts`，避免为了抽象而抽象。

不建议：

- 不要把 store、parser、projection engine 再包一层“大 RuntimeContext”。
- 不要在拆分时改 event names、telemetry key、cache invalidation reason。

验收：

- `node --test --import tsx tests/contract-hot-swap.test.ts tests/dirty-source-tracker.test.ts tests/index-snapshot-manager.test.ts tests/runtime-diagnostics.test.ts tests/startup-reconciliation.test.ts tests/projection-maintenance.test.ts`
- `npm run typecheck`
- `npm test`

版本边界：只拆模块不改行为时可作为 runtime maintenance；如果刷新 artifact，必须跑 release gates。

## 6. M25-D Parser 纯函数拆分

目标：降低 parser 单文件修改风险，保持事实层输出不变。

建议拆分顺序：

1. `parser/frontmatter.ts`
   - frontmatter parse、malformed fallback、frontmatter object config。
2. `parser/list-tree.ts`
   - list item scan、parent/child relation、indent level。
3. `parser/value-lines.ts`
   - bill/event numeric value line classification。
4. `parser/protocol-tokens.ts`
   - 中立 token extraction，不解释业务语义。
5. `parser/display-links.ts`
   - display text、wiki links、tags extraction。
6. `parser/syntax-warnings.ts`
   - 非持久 warnings：missing amount、multiple value lines、malformed value line。

进度注记（2026-05-31）：`parser/frontmatter.ts` 已落到 M25.7，`parser/value-lines.ts` 已落到 M25.8，`parser/syntax-warnings.ts` 与共享 `parser/markdown-text.ts` 已落到 M25.9，`parser/display-links.ts` 已落到 M25.10，`parser/list-context.ts` 已落到 M25.23，`parser/protocol-tokens.ts` 已落到 M25.24，`parser/list-tree-builder.ts` 已落到 M25.25，分别保留 parser 输出、atom id、link role、display text/tag extraction、diagnostics、list ancestor context、neutral protocol provenance 或 list tree parent relation 语义不变；下一步如继续 M25-D，应只做收益明确的小切片，优先转向 CSS owner family regroup 或 pane shell/scroll evidence，避免为了拆而拆。

硬约束：

- 每拆一块都要证明 parser output 不变。
- 不把 wallet/project/person/task 等 app 业务语义移进 parser。
- 不改变 atom id、object identity、link role、tag extraction。
- 不 bump `PARSER_VERSION`，除非事实层输出改变。

验收：

- `node --test --import tsx tests/parser-contract.test.ts tests/source-indexer.test.ts tests/parser-protocol-token-provenance.test.ts tests/parser-provenance-persistence.test.ts`
- strict-unused
- `npm run typecheck`

版本边界：输出不变不 bump；输出改变必须 bump parser version、更新 docs、刷新 affected evidence。

## 7. M25-E Plugin UI 内部模块化

目标：降低插件 UI 维护成本，不改变用户工作流。

### Prism Builder

建议拆分：

- `PrismBuilderState`
  - preset merge、existing block parse、dirty state、selected field state。
- `PrismFacetInputs`
  - tag/link token input、include/exclude chips、match mode。
- `PrismConditionEditor`
  - rule/group editor、operator selection、empty operator。
- `PrismPreviewController`
  - debounce、preview query、error/empty/loading state。
- `PrismBlockPersistence`
  - insert new block、replace existing block、save user preset。

保留约束：

- live preview 仍只读。
- existing block edit 不丢 source range。
- scroll state 不因结构重渲染丢失。
- mobile compact pane switch 不退化。

进度注记（2026-05-31）：`src/plugin/prism-builder-state.ts` 已落到 M25.11，承接默认参数、初始状态、app/user 预设合并、source label、dirty reset、用户预设创建与删除 fallback；`src/plugin/prism-builder-preview-controller.ts` 已落到 M25.12，承接 preview debounce timer、cancelScheduled 与 generation stale guard；`src/plugin/prism-builder-facet-inputs.ts` 已落到 M25.13，承接 selected chips、candidate filtering、token text、token updates、include toggle、remove 与 has-value 纯逻辑；`src/plugin/prism-builder-condition-state.ts` 已落到 M25.14，承接 condition params read/write、conditionLogic 推断、filter flatten 与 advanced JSON fallback 纯逻辑；`src/plugin/prism-builder-condition-editor.ts` 已落到 M25.15，承接 operator switch、value fallback、single/range input type 与 date/number/path input display/storage conversion 纯逻辑；`src/plugin/prism-builder-persistence.ts` 已落到 M25.16，承接 params-to-Markdown、user preset create/update/replace/delete 纯编排；`src/plugin/prism-builder-footer.ts` 已落到 M25.17，承接 footer action button specs 与 renderer；`src/plugin/prism-builder-condition-renderer.ts` 已落到 M25.18，承接 condition row/value DOM、multi-value chip/datalist 与 remove button renderer；`src/plugin/prism-builder-preview-semantics.ts` 已落到 M25.19，承接 preview step counts、execution flow/warning notes 与 sample trace renderer；`src/plugin/prism-builder-facet-renderer.ts` 已落到 M25.20，承接 facet token input row、chip、datalist、suggestion button 与 keyboard active suggestion renderer；`docs/prism-builder-modal-responsibilities.md` 已落到 M25.27，登记 `PrismBuilderModal` 剩余 Notice/prompt/confirm、Markdown editor insert/replace、live preview execution、field/facet/object catalog update、semantic conflict label helpers、scroll restore 和 existing block edit 工作流；`src/plugin/prism-builder-catalogs.ts` 已落到 M25.28，承接 field/facet/object catalog 纯计算、protocol tag suggestions、link stable value 与 object scope suggestion merge；`src/plugin/prism-builder-semantic-conflicts.ts` 已落到 M25.29，承接 semantic conflict key normalization、kind filtering、owner sorting 与 chip wording；`src/plugin/prism-builder-preview-orchestration.ts` 已落到 M25.31，承接 field/facet catalog rerender 与 render-preview continuation 的 preview result action decision；`docs/prism-builder-host-adapter-boundary.md` 与 `tests/prism-builder-host-boundary.test.ts` 已落到 M25.32，覆盖 Notice、prompt/confirm、settings save、active editor insert、existing block replace 与 modal close 的 HostAdapter 前置边界；`src/plugin/prism-builder-host-adapter.ts` 已落到 M25.33，承接 Notice、prompt/confirm、settings save、active editor insert 与 existing block replace host effects；`src/plugin/prism-builder-preview-execution.ts` 已落到 M25.34，承接 preview params parse、Markdown source serialization 与 read-only `executePrism()` input assembly；`src/plugin/prism-builder-preview-renderer.ts` 已落到 M25.39，承接 preview host reset、Markdown source write、successful preview render continuation 与 error block rendering；`src/plugin/prism-builder-preview-flow.ts` 已落到 M25.40，承接 preview reset/source/execute/stale/result/error sequencing；`src/plugin/prism-builder-preview-result-controller.ts` 已落到 M25.41，承接 result callback/state continuation；`src/plugin/prism-builder-preview-catalog-state.ts` 已落到 M25.42，承接 field/facet/object catalog state container 与 signature-based apply helpers；`src/plugin/prism-builder-host-workflow.ts` 已落到 M25.43，承接 user preset update/save-as/delete 与 Markdown commit ordering；`src/plugin/prism-builder-form-renderer.ts` 已落到 M25.45，承接 section/select/text/datalist DOM rendering；`src/plugin/prism-builder-catalog-options.ts` 已落到 M25.46，承接 field catalog fallback reads、selected-field retention、field labels、default fields 与 visual-specific sort choices；`src/plugin/prism-builder-object-scope-refresh.ts` 已落到 M25.47，承接 optional indexed object query fallback 与 catalog state apply；`src/plugin/prism-builder-preset-bindings.ts` 已落到 M25.48，承接 app/user preset option assembly、selection loading、clear-state transitions 与 source-label fallback；`src/plugin/prism-builder-pane-scroll-state.ts` 已落到 M25.54，承接移动端 config/preview per-pane outer content scroll state；`src/plugin/prism-builder-dom-scroll-state.ts` 已落到 M25.55，承接 outer content、config pane 与 preview pane 的 DOM-bound capture/restore。下一步如继续 M25-E，只评估 pane shell renderer，并重跑 desktop/mobile browser evidence。

M25.49 更新：`npm run capture:ui-css-baseline` 已归档 Prism Builder desktop config、mobile config 与 mobile preview 三张 fixture 级 PNG，并记录 bytes/SHA-256。下一步如拆 pane shell/scroll restoration，应在同一独立切片中重跑这组 browser evidence。

M25.54 更新：`npm run capture:ui-pane-shell-boundary` 已把移动端 sticky tabs、summary offset 与 `config -> preview -> config -> preview` outer scroll round trip 固定为 9/9 browser gate。下一步如抽 DOM-bound capture/restore helper，必须继续保留同步、animation-frame 与 zero-delay 三阶段恢复顺序。

M25.55 更新：`src/plugin/prism-builder-dom-scroll-state.ts` 已承接 outer content、config pane 与 preview pane 的 DOM-bound `scrollTop` capture/restore；`PrismBuilderModal` 继续拥有同步、animation-frame 与 zero-delay 三阶段恢复顺序。`npm run capture:ui-dom-scroll-helper` 为 9/9 pass，三张 screenshots bytes/SHA-256 与 M25.54 完全一致。下一步如继续 M25-E，只评估 pane shell renderer。

M25.56 更新：`src/plugin/prism-builder-pane-shell-renderer.ts` 已承接稳定 header、mobile tabs、layout、config/preview hosts 与 Markdown source host；renderer 只接收回调，`PrismBuilderModal` 继续拥有 lifecycle、pane transition、DOM scroll、three-stage restore、footer workflow 与 preview scheduling。`npm run capture:ui-pane-shell-renderer` 为 9/9 pass，三张 screenshots bytes/SHA-256 与 M25.55 完全一致。Builder shell 窄拆分在此暂停，下一步转向 docs-first source-segment proposal。

M25.57 更新：`scripts/audit-css-source-segment-proposal.mjs` 与 `docs/ui-css-app-profile-finance-source-segment-proposal.md` 已锁定 `app-profile-finance-surfaces` 的 8 个连续区段、129 条规则、99 个 selector 和唯一 `living-status-segmented-override` cross-owner 区段。planning-only，不移动 selector。下一步先补 wider affected-surface screenshot fixture。

M25.58 更新：`docs/runtime-shutdown-lifecycle-boundary.md` 已固定 runtime 停机 owner 和 producer-settle-before-store-close 顺序；`AtomRuntime.stop()`、`VaultEventController.stop()`、`SourceIndexer.stop()` 与 `IndexedDbIndexStore.close()` 已共同收口 initial scan、dynamic projection registration、vault delete/rename、debounce/drain、snapshot 和 queued batch-write 生命周期。聚焦回归 35/35、hot-swap stress 8 x 24/24、full suite 579/579 pass。

M25.59 更新：`npm run capture:ui-affected-surfaces` 已归档 diary、profile explanation、compass、wallet、living-cost、finance 六类表面的 desktop/mobile 12 张 PNG，并把 browser smoke 扩展为 11/11 pass。M25.57 的 wider affected-surface screenshot prerequisite 已满足；下一步若继续 CSS，只评估 source-order preserving segmentation。

M25.60 更新：原 `styles-src/40-app-profile-finance-surfaces.css` 已机械拆为 `40` 到 `47` 八个相邻 source modules；generated `styles.css` byte-identical，当前 19 modules、6 mixed、12 owner-pure、596/596 classified。`npm run capture:ui-app-profile-finance-segmentation` 为 11/11 pass，12 张 affected-surface screenshot hashes 与 M25.59 完全一致。暂停继续机械拆 CSS。

### UICore / ViewKit

建议拆分：

- 保留 `LifeOSUICore` public facade，内部实现拆成 list/timeline/record/chart/heatmap/rank/export modules。
- ViewKit 只保留低层 DOM primitives；上层业务视图优先走 UICore。
- `src/view/views/shared.ts` 按 profile/filter/chart/export helper 分拆。

### CSS

建议：

- 建 `src/styles/` 或 `styles/` 源目录，按 ownership 拆：core、settings、builder、views、apps、mobile。
- build 时输出单个 Obsidian `styles.css`。
- CSS 拆分必须配合 static selector tests，避免死 selector 回潮。M25.22 已新增 `check:css-ownership`，当前覆盖 596/596 `.atom-*` selectors。
- 进度注记（2026-05-31）：M25.26 已新增 `docs/ui-css-source-modules.md`、`scripts/check-css-source-modules.mjs`、`tests/css-source-modules.test.ts` 与 `check:css-source-modules` planned-only gate；M25.30 已新增 `styles-src/`、`scripts/css-source-modules.mjs`、`scripts/build-css-modules.mjs` 与 `build:css-modules`，并把 check 升级为 root `styles.css` generated parity gate；M25.44 已新增共享 `scripts/css-ownership-rules.mjs`、`docs/ui-css-owner-pure-plan.md`、`check:css-owner-pure-plan` 与聚焦测试，锁定 9 modules、8 mixed、0 owner-pure、596/596 classified 基线。当前 CSS selector order/rule semantics 不变；后续如做 owner-pure 重组必须单独切片并补截图/视觉 parity。
- M25.49 已新增 `docs/ui-css-browser-screenshot-baseline.md`、`capture:ui-css-baseline`、三张 Prism Builder fixture PNG 与静态门禁。后续 owner-pure 重组必须逐 owner family 单独切片，并在变更前后重跑 baseline、CSS parity 与 release boundary review。
- M25.50 已新增 adjacent `styles-src/12-plugin-shell-foundation.css`，只抽出 `.atom-diagnostics` 与 `.atom-status-bar` rules；当前 10 modules、8 mixed、1 owner-pure、596/596 classified，after-screenshot hashes 与 M25.49 完全一致。
- M25.51 已新增 adjacent `styles-src/62-shared-warning-bridge.css`，只抽出 standalone `.atom-warning` rule；当前 11 modules、7 mixed、3 owner-pure、596/596 classified，root `styles.css` byte-identical，after-screenshot hashes 与 M25.50 完全一致。
- M25.52 已新增 adjacent `styles-src/11-app-label-bridge.css`，只抽出 `.atom-object-stat-label` selector；当前 12 modules、6 mixed、5 owner-pure、596/596 classified，declaration values 不变，after-screenshot hashes 与 M25.51 完全一致。
- M25.53 已新增 `scripts/audit-css-mixed-module-bridges.mjs`、`docs/ui-css-mixed-module-bridge-audit.md`、JSON evidence 与 npm script；锁定 remaining mixed-module stop point，不改变 CSS。
- M25.57 已新增 `scripts/audit-css-source-segment-proposal.mjs`、`docs/ui-css-app-profile-finance-source-segment-proposal.md`、JSON evidence 与 npm script；锁定 `app-profile-finance-surfaces` source-order segmentation proposal，不改变 CSS。
- M25.59 已新增 `docs/ui-css-affected-surface-screenshot-prerequisite.md`、`capture:ui-affected-surfaces`、六类受影响表面 fixture 与 desktop/mobile 12 张 PNG；满足截图前置条件，不改变 CSS。
- M25.60 已新增 `docs/ui-css-app-profile-finance-source-segment-implementation.md`、八个相邻 source modules 与 `capture:ui-app-profile-finance-segmentation`；generated `styles.css` byte-identical，当前 19 modules、6 mixed、12 owner-pure、596/596 classified。

验收：

- `node --test --import tsx tests/prism-builder-preview-orchestration.test.ts tests/prism-builder-facet-renderer.test.ts tests/prism-builder-preview-semantics.test.ts tests/prism-builder-condition-renderer.test.ts tests/prism-builder-footer.test.ts tests/prism-builder-persistence.test.ts tests/prism-builder-condition-editor.test.ts tests/prism-builder-condition-state.test.ts tests/prism-builder-facet-inputs.test.ts tests/prism-builder-preview-controller.test.ts tests/prism-builder-state.test.ts tests/prism-builder-ui.test.ts tests/prism-condition-builder.test.ts tests/prism-view-renderer.test.ts tests/settings-mobile-ui.test.ts tests/template-insert-mobile-ui.test.ts`
- `npm run audit:ui-screenshots -- --strict`
- `npm run build`

版本边界：UI 结构改变但 runtime schema 不变，通常 bump plugin RC 并刷新 artifact。

## 8. M25-F Projection Compatibility 与 Legacy Mirror

目标：为移除 legacy flattened mirror 做准备，但不直接删除。

当前原则：

- `queryProjections()` 默认兼容 surface 不能突然变。
- `queryOwnedProjections()` 是更明确的 owned payload path。
- compatibility warning 不能伪装成 pass。

准备步骤：

1. Consumer audit
   - 列出所有读取 flattened projection payload 的 runtime、consumer、view、script、query 调用点。
2. Adapter proof
   - 证明每个 consumer 都能通过 owned projection read path 读取同等字段。
3. Deprecation policy
   - 明确旧 default flattened surface 的保留期、warning 口径和移除条件。
4. Release/rollback evidence
   - fresh install、upgrade、rollback、旧 zip 恢复路径。
5. Version decision
   - persisted writer 或 default public surface 改变时 bump projection versions。

验收：

- `node --test --import tsx tests/projection-payload-compatibility-policy.test.ts tests/projection-payload-runtime-compatibility-adapter.test.ts tests/projection-payload-legacy-compatibility-proof.test.ts`
- `npm run audit:semantic-boundary`
- install/acceptance/perf gates

版本边界：这是高风险迁移，必须单独 goal、单独 branch、单独 release signoff。

## 9. M25-G App Package / Extension SDK

目标：让扩展能力从“内部强”走向“外部可维护”。

建议任务：

- 为 external app package 增加 compatibility matrix（已由 M25.35 落地）：
  - manifest schema version
  - supported action declarations
  - supported Prism preset schema
  - semantic definition preflight rules
  - unsupported script execution boundary
- 增加 examples（已由 M25.36 落地）：
  - minimal app
  - read-only dashboard app
  - app-owned Prism preset
  - semantic preflight shadow warning
- API 稳定等级写入 extension docs：
  - stable
  - experimental
  - internal
  - naming compatibility boundary

进度注记（2026-05-30）：`docs/extension-sdk-compatibility-matrix.md` 已落到 M25.35，并由 `tests/extension-sdk-compatibility-matrix.test.ts` 机检当前 schema enums、loader non-execution boundary、Extension API stability levels、minimal example coverage 与 required gates；`examples/app-package/read-only-dashboard`、`examples/app-package/prism-preset`、`examples/app-package/semantic-shadow` 与 `tests/app-package-examples.test.ts` 已落到 M25.36，验证 loader-compatible richer examples 可被 validator 接受、可被 external loader 发现，且 semantic shadow 只产生 warning 不阻塞加载；`docs/rfcs/sdk-naming-alias-deprecation-policy.md` 与 `tests/sdk-naming-policy.test.ts` 已落到 M25.37，锁定 `LifeOS*` -> `Atom*` naming policy；M25.38 已按用户方向明确当前 RC 线不支持 `Atom*` compatibility alias。本阶段只改 docs/examples/test/report，不改变 loader、schema、runtime、parser、index、projection、CSS、PrismSpec 或 release artifact。下一步如继续 M25-G，应优先补 external app package developer guide 或 script trust model milestone；如继续 M25-H，只能先写 breaking rename proposal，不能补 additive alias。

验收：

- `node --test --import tsx tests/app-package-examples.test.ts tests/app-package-validator.test.ts tests/external-app-loader.test.ts tests/extension-api-schema.test.ts tests/application-contracts.test.ts`
- `npm run validate:app-package -- examples/app-package/minimal`
- `npm run validate:app-package -- examples/app-package/read-only-dashboard`
- `npm run validate:app-package -- examples/app-package/prism-preset`
- `npm run validate:app-package -- examples/app-package/semantic-shadow`

版本边界：外部 manifest contract 改变时更新 schema/docs；若 loader 行为改变，bump plugin RC。

## 10. M25-H `LifeOS*` 命名迁移

目标：处理历史命名债，但不破坏现有内部和外部调用。

建议策略：

1. 先出 RFC，不直接改全局 symbol。
2. 分类：
   - public exported API
   - internal-only symbol
   - docs-only legacy wording
   - no-alias compatibility boundary
3. 当前 RC 线不新增 `Atom*` compatibility alias：
   - 不导出 `AtomUICore`
   - 不导出 `AtomConsumers`
   - 不导出 `AtomApplicationContractDefinition`
   - 不导出 `AtomDataset`
4. 如产品未来明确要求 `Atom*` 命名，先写 breaking rename proposal，并补 consumer audit、migration examples、rollback plan、release note 与 release signoff。
5. 文档继续使用当前 `LifeOS*` supported names，不重写历史报告。

进度注记（2026-05-30）：`docs/rfcs/sdk-naming-alias-deprecation-policy.md` 已落到 M25.37，分类 `LifeOSConsumers`、`LifeOSUICore`、`LifeOSApplicationContractDefinition`、`LifeOSDataset`、`LifeOSSettings` 与 `LifeOSChartTheme`；M25.38 已按用户方向改为 no-alias compatibility decision，并由 `tests/sdk-naming-policy.test.ts` 机检 policy 链接、分类、no-go 边界、Extension API docs 和 source/type barrel 不导出 `Atom*` alias。下一步如继续 M25-H，不做 alias compatibility；只在产品明确要求改名时，先补 breaking rename proposal。

验收：

- extension API docs 声明 no-alias boundary。
- source/type barrel 不导出 `Atom*` compatibility alias。
- no breaking type exports。
- `npm run typecheck`
- `npm test`

版本边界：no-alias docs/test decision 不 bump 版本、不刷新 artifact；若 public API 未来改名或移除旧名，必须走 breaking rename proposal、deprecation/release signoff 和完整 release gates。

## 11. M25-I Release / Evidence 治理

目标：保留强证据链，同时控制仓库膨胀。

建议策略：

- 当前 release line 必需 evidence 入库：
  - release package audit
  - install simulation
  - acceptance install
  - perf budget
  - semantic boundary
  - bundle budget
- 中间 RC 重复 evidence：
  - 保留 milestone 报告。
  - JSON 是否全留需要 policy 决策。
- ignored `dist/` 继续不入库。
- release zip 只作为本地产物或外部 release asset，不进入 git。
- 报告写明 artifact hash、size、gate result，不复制过长 machine output。

验收：

- current-line evidence 能索引所有 R1-R5 必需证据。
- `tests/current-line-evidence-index.test.ts` pass。
- `git status --ignored --short` 中 release artifacts 只出现在 ignored 或外部 archive。

版本边界：release evidence 提交可和 version bump 同提交；纯 evidence policy 可单独 docs commit。

## 12. 推荐提交顺序

1. `chore: add non-website hygiene gates`
2. `chore: resolve snapshot diagnostics helper`
3. `chore: document dependency intent`
4. `runtime: centralize telemetry keys`
5. `runtime: split dirty flush orchestration`
6. `parser: extract syntax warning helpers`
7. `parser: extract value line classification`
8. `parser: extract protocol token helpers`
9. `ui: split prism builder state`
10. `ui: split prism builder preview controller`
11. `ui: split uicore internals behind facade`
12. `build: generate stylesheet from owned css sources`
13. `docs: add projection mirror removal plan`
14. `docs: define extension sdk compatibility matrix`
15. `docs: define atom naming migration rfc`

## 13. 阶段门禁

| 阶段 | 必跑 | 视情况加跑 |
| --- | --- | --- |
| hygiene/docs | `git diff --check`, typecheck, strict-unused | full `npm test` |
| dependency | typecheck, build, bundle budget | release package audit |
| runtime | focused runtime tests, typecheck | full `npm test`, release prepare |
| parser | parser/source-indexer tests, strict-unused | semantic boundary |
| plugin UI | Prism/settings/mobile tests | screenshot audit, browser smoke |
| projection compatibility | compatibility tests, semantic boundary | install/acceptance/perf |
| SDK/app package | app package validator/loader/schema tests | docs examples validation |
| release evidence | current-line evidence test | full release gates |

## 14. 两周执行建议

第一周：

1. M25.58 已收口 runtime test-stability；后续 runtime 调度改动先按 shutdown lifecycle boundary 证明 cancel/await ownership。
2. line ending policy 已由 M25.21 固定；若要历史 renormalize，单独开切片并只做机械换行变更。
3. 复核 `chartjs-plugin-annotation`：保留则写清 intent，移除则单独跑 build/bundle/release static audit。
4. 基于 `docs/prism-builder-modal-responsibilities.md` 继续拆 preview orchestration 或 host adapter，不碰 Markdown commit、scroll restore 或保存语义。

第二周：

1. 保留 parser 小步维护节奏，但不继续为了拆而拆；下一步更适合转向 CSS owner-pure 重组或 pane shell/scroll evidence，或仅在产品明确要求时先写 `LifeOS*` breaking rename proposal。
2. 只在重复度足够时设计 `RuntimeScheduler`，否则保留现有 runtime helper 分层。
3. M25.60 已完成 `app-profile-finance-surfaces` 八文件 source-order preserving segmentation。M25.61 已完成 bundle profile，M25.62 已完成 Chart.js boundary audit，M25.63 已完成 lazy local named-wrapper runtime spike；后续优先做 `src/apps` owner 审计、`src/view`/UICore/ViewKit 边界审计或 rc20 release evidence refresh。
4. 写 projection mirror removal plan，不实际移除 mirror。

## 15. 结论

非官网部分的后续优化重点是维护性，不是功能扩张。当前最值得优先推进的是：守住工程门禁、只在证据充分时继续 runtime 调度拆分、保留 parser 小步维护节奏，并在收益明确时继续 CSS owner-pure 重组或 pane shell/scroll evidence。`Atom*` alias compatibility 当前明确不做；projection legacy mirror 和 `LifeOS*` 旧名改名/移除属于长期兼容工程，必须在 breaking RFC、consumer audit、migration/rollback plan、deprecation window 和 release signoff 完整后再执行。

M25.49 已把 CSS/pane-shell 的 screenshot 前置条件落为可重复命令和归档证据，M25.50/M25.51/M25.52 已完成三块 adjacent owner-pure extraction，M25.53 已锁定 remaining mixed-module stop point，M25.54 已修复移动端 pane scroll retention并新增 round-trip gate，M25.55 已抽出 DOM-bound capture/restore helper，M25.56 已抽出 callback-only pane shell renderer，且连续保持 screenshot hash parity。M25.57 已完成 `app-profile-finance-surfaces` source-segment proposal，M25.58 已收口 runtime teardown 波动，M25.59 已补齐六类受影响表面的 desktop/mobile 12 张截图，M25.60 已完成八文件 source-order split 且保持截图 hash parity，M25.61 已把 bundle warning 收口为可重复 owner profile，M25.62 已确认 Chart.js lazy local named-wrapper 的理论机会，M25.63 已落实该 runtime spike 并清除 bundle warning。Builder shell 与 CSS 机械拆分均暂停；下一工程优先项是 `src/apps` owner 审计、`src/view`/UICore/ViewKit 边界审计或 rc20 release evidence refresh。
