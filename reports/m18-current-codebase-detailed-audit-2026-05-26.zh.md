# M18 当前代码库全维度完成度评估报告

日期：2026-05-26

对象：`atom` Obsidian 插件当前代码库

当前基线：`1.3.0-beta.8`

Parser 版本：`1.0.2`

基线提交：`c815085 Add UI budget guardrails`

报告性质：审计与完成度评估，不包含业务代码改动。

## 1. 本报告回答什么

这份报告不是“整体还行”的笼统判断，而是逐项回答：

- 当前系统各模块完成到什么程度。
- 哪些能力已经可视为可用、稳定或有证据支撑。
- 哪些只是能跑，但还缺少验证、边界或文档。
- 哪些 M18 backlog 已完成，哪些只是部分完成。
- 下一步应该先补验证、先拆代码，还是先补扩展/安全/发布证据。

完成度不是按代码行数计算，而是按“功能可用性 + 自动化验证 + 架构边界 + 未来变更安全性 + 发布证据”综合评估。分数是工程审计口径，不是产品承诺。

评分解释：

| 分数段 | 含义 |
| --- | --- |
| 90-100 | 能力完整，边界清晰，有自动化证据，短期只需维护。 |
| 80-89 | 主路径完成，可继续使用，但仍有局部架构或证据缺口。 |
| 70-79 | 功能可用，但后续扩展风险较明显，需要优先治理。 |
| 60-69 | 有基础能力，但边界、测试或文档不足，不适合继续叠复杂功能。 |
| 40-59 | 局部可用，但离稳定工程能力还有明显差距。 |
| 0-39 | 尚未真正落地，或只有人工/临时证据。 |

## 2. 撤回记录与当前基线

在本报告前，误做的 UICore 拆分 WIP 已撤回：

| 项目 | 状态 |
| --- | --- |
| `src/view/uicore.ts` | 已恢复到 `c815085` 基线 |
| `src/view/uicore-calendar.ts` | 已删除 |
| 撤回后 `git status --short` | 干净 |

当前未提交内容只包含报告文件，不包含业务代码改动。

## 3. 当前验证结果

撤回 WIP 后重新执行了核心验证：

| 验证项 | 当前结果 | 完成度意义 |
| --- | --- | --- |
| `npm run typecheck` | 通过 | TypeScript 静态类型主线稳定。 |
| `npm test` | 通过，200 tests / 31 suites | 当前自动化回归集全绿。 |
| `npm run build` | 通过 | 构建链路可用，`main.js` 可生成。 |
| `npm run audit:bundle-budget` | 通过，3/3 | bundle、CSS、release zip 均在预算内。 |
| `npm run export:app` | 通过 | 当前 app 输出可生成。 |
| `npm run parity:check` | 通过，26/26 | 插件输出与 legacy baseline 的关键业务指标一致。 |
| `npm run audit:ui-screenshots -- --strict` | 通过 | 桌面/平板/移动端截图矩阵完整。 |

关键尺寸：

| Artifact | 当前大小 | 预算 | 状态 |
| --- | ---: | ---: | --- |
| `main.js` | 765,502 bytes | 850 KiB max | 通过 |
| `styles.css` | 106,993 bytes | 130 KiB max | 通过 |
| `dist/atom-1.3.0-beta.8.zip` | 381,569 bytes | 450 KiB max | 通过 |

版本状态：

| 项目 | 当前值 | 结论 |
| --- | --- | --- |
| `package.json` | `1.3.0-beta.8` | 与 runtime 线一致 |
| `manifest.json` | `1.3.0-beta.8` | 与 package 一致 |
| `src/core/version.ts` | `1.3.0-beta.8` | 与 manifest/package 一致 |
| `PARSER_VERSION` | `1.0.2` | 当前变更未触及 parser 语义 |
| `INDEX_SCHEMA_VERSION` | `4` | 当前变更未触及 index schema |

## 4. 总体完成度

当前代码库作为 `1.3.0-beta.8` 工程线，综合完成度约为 78/100。

这个分数的含义：

- 主路径功能已可用，自动化测试和发布工具链较完整。
- 架构方向正确，Core/App/UICore/ViewKit/Runtime controller 分层已经建立。
- 当前主要问题不是“不能用”，而是几个热点区域在继续扩展前需要更强的验证和拆分边界。
- 如果目标是继续推进 beta 功能线，当前状态可继续工作。
- 如果目标是 final 或长期第三方扩展生态，仍需要 M18.4-M18.7 补齐。

总览表：

| 维度 | 完成度 | 状态 | 主要判断 |
| --- | ---: | --- | --- |
| 构建与自动化验证 | 92 | 高 | typecheck、test、build、parity、screenshot、bundle budget 均通过。 |
| Parser / Index 基础 | 88 | 高 | Parser 语义稳定，IndexedDB 与 snapshot 恢复链路成熟。 |
| App/domain 功能 | 84 | 较高 | wallet、finance、living-cost、events、person/project/task 主路径成熟。 |
| 核心架构分层 | 82 | 较高 | 分层明确，但热点文件仍集中。 |
| Runtime lifecycle | 78 | 中高 | M18.2 修复了 shutdown gap，但 `AtomRuntime` 仍是协调热点。 |
| UI 系统与 UICore | 74 | 中高 | 共享 primitives 成熟，但 `uicore.ts` 过大，源码拆分未完成。 |
| Prism Builder / Workflow UX | 76 | 中高 | 功能完整，已修滚动问题，但缺 browser-level smoke。 |
| 移动端与响应式 | 80 | 较高 | 截图审计矩阵通过，但交互型 viewport 检查还不够自动化。 |
| 性能与体积预算 | 78 | 中高 | 当前预算通过，但缺 large-vault latency 和 render timing 门禁。 |
| 扩展 API / App Package | 72 | 中 | 能力可用，但缺正式 JSON Schema 与 API stability 分级。 |
| Script 安全边界 | 66 | 中 | 已有阻断与 timeout，但需要明确 trusted-local 模型并补更多测试。 |
| 发布与证据卫生 | 70 | 中 | release/parity/screenshot 工具可用，但证据分散，历史 artifact 容易混淆。 |
| Browser-level UI smoke | 35 | 低 | 这是最大短板，当前还没有一等自动化交互 smoke suite。 |

## 5. M18 Backlog 完成度

| M18 项 | 完成度 | 当前状态 | 证据 | 剩余缺口 |
| --- | ---: | --- | --- | --- |
| M18.1 当前代码库审计 | 100 | 已完成 | `docs/goals/M18-current-state-audit/M18.1...md` 已存在，本报告进一步细化。 | 无。 |
| M18.2 Runtime Boundary And Lifecycle Audit | 100 | 当前切片已完成 | `1.3.0-beta.8`，shutdown timer guard，contract-hot-swap regression。 | 不代表 runtime 已完全拆解，只代表 M18.2 审计/修复切片完成。 |
| M18.3 UICore And CSS Modularization | 45 | 部分完成 | CSS ownership index、bundle budget command、bundle-budget tests 已完成。 | `src/view/uicore.ts` source-file split 未做。 |
| M18.4 Browser-Level UI Smoke Suite | 10 | 未真正开始 | 只有人工/截图审计和既有 fixture；没有专门 smoke suite。 | Prism Builder、Workflow Shell、app graph、settings、finance tabs 交互检查待建。 |
| M18.5 Extension API Versioning And Package Schema | 25 | 有基础，无正式产物 | External manifest validation 已在代码和测试中存在。 | JSON Schema artifact、API capability stability 文档缺失。 |
| M18.6 Script Security And Trust Model | 35 | 有保护，文档不足 | script runner 有阻断、timeout、长度限制和测试。 | trusted-local 模型需要文档化，blocked capability tests 需要补全。 |
| M18.7 Release And Evidence Hygiene | 40 | 工具有，索引不足 | release、export、parity、screenshot、bundle budget 可用。 | current-line evidence index、legacy artifact 标注缺失。 |

M18 总体完成度约为 51/100。原因很明确：M18.1-M18.3 guardrails 已推进，但 M18.4-M18.7 仍主要是待办。

## 6. 架构分层完成度

完成度：82/100。

已完成：

- `src/main.ts` 已经是薄 Obsidian shell，主要负责插件生命周期、settings、workspace views、commands、status bar、modal 入口。
- Core 层负责 parser、index、projection、consumer、runtime、extension contract。
- App packages 负责业务域：events、person、project、task、wallet、living-cost、finance、finance-suite。
- UICore/ViewKit 分层已建立：UICore 面向 app/query/script/Prism，ViewKit 更偏低层 DOM/helper。
- Runtime controller 已抽出 `DirtySourceTracker`、`IndexSnapshotManager`、`VaultEventController`。

证据：

- `src/main.ts` 没有直接承载 parser/index/projection 逻辑。
- `src/core/AtomRuntime.ts` 使用 runtime controllers。
- `src/apps/**` 承载大量 app-owned docs/templates/views/actions。
- `tests/app-packages.test.ts`、`tests/external-app-loader.test.ts`、`tests/app-actions.test.ts` 都在保护 app package 边界。

未完成：

- `AtomRuntime` 仍集中持有 startup、store setup、source indexing、dirty refresh、projection maintenance、contract hot-swap、snapshot recovery、diagnostics、status notification。
- `src/view/uicore.ts`、`src/view/views/diagnostics.ts`、`src/plugin/prism-builder-modal.ts` 都是明显热点。
- app graph 和 diagnostics 的数据整理与 DOM 渲染仍混合较多。

风险：

- 后续如果直接在热点文件加功能，会让回归面越来越难估计。
- 若没有 browser-level smoke，UI 热点拆分很容易漏掉真实交互问题。

建议：

- 不做大爆炸式重构。
- 每次只选一个 cohesive group 拆。
- 所有拆分必须保持 public facade 和 imports 稳定。

## 7. Runtime / 生命周期完成度

完成度：78/100。

已完成：

- IndexedDB / memory backend 切换成熟。
- Startup rebuild 判断基于 schema/parser/contract metadata。
- Dirty source、snapshot、vault events 已拆到 controller。
- M18.2 已修复 projection maintenance shutdown timer 漏洞。
- Runtime status、trace、diagnostics 有基础。

证据：

- `tests/contract-hot-swap.test.ts` 955 行，覆盖 hot-swap、dirty recovery、projection maintenance shutdown。
- `tests/runtime.test.ts` 覆盖 DirtySourceTracker 与 runtime 支撑行为。
- `npm test` 全量 200/200 通过。
- M18.2 文档记录 `stop()` 取消 projection maintenance timer 并等待 running task。

未完成：

- `AtomRuntime` 仍是最大 lifecycle 协调器。
- Runtime telemetry 还没有性能预算断言。
- projection maintenance / dirty refresh / startup recovery 的复杂交互仍需要针对性测试。

风险：

- 生命周期代码一旦新增异步路径，容易引入 stop 后继续工作、store close 后访问、重复 rebuild、status 抖动等问题。

建议：

- 后续 runtime 改动必须先写 shutdown/concurrency regression。
- 只有修改具体 lifecycle path 时才抽 controller。

## 8. Parser / Index / Projection 完成度

完成度：88/100。

已完成：

- Markdown 仍是 source of truth。
- Parser 输出、atom id、index schema 当前稳定。
- IndexedDB store、snapshot manifest、dirty recovery 已有覆盖。
- Projection engine rebuild 有测试覆盖。
- Parser contract 覆盖 bill/event/frontmatter/link-only/malformed/LIFE/repayment 等核心场景。

证据：

- `PARSER_VERSION = 1.0.2`，当前 M17/M18 变更未触及 parser 语义。
- `INDEX_SCHEMA_VERSION = 4`。
- `tests/parser-contract.test.ts`、`tests/m5-coverage.test.ts`、`tests/projection-engine.test.ts`、`tests/contract-hot-swap.test.ts` 全量通过。
- parity 26/26 通过，覆盖 sourceFiles、objects、atoms、wallet、finance、livingCost、person、project、task、activity 等关键输出。

未完成：

- large-vault query/indexing 性能没有硬预算。
- parser 未来如果扩展多语义，需要 migration note 和 snapshot recovery 证据。

风险：

- Parser 是高影响区，任何“看似小”的解析变化都会影响 atom identity、stored stats、projection rows、parity。

建议：

- Parser 变更必须单独 milestone，不能混入 UI/refactor。
- Parser 行为变化必须评估 `PARSER_VERSION` bump。

## 9. UICore / ViewKit / CSS 完成度

完成度：74/100。

已完成：

- UICore 已承载 list、record list、timeline、rank list、bounded/progressive list、chart shell、line/doughnut/dual-axis chart、calendar heatmap、roster、source/openable text 等共享能力。
- ViewKit 作为低层 DOM/helper 仍存在，部分 legacy wrapper 会调用 UICore。
- CSS ownership index 已补齐。
- Bundle/CSS budget command 已补齐。

证据：

- `tests/uicore-view-specs.test.ts` 覆盖 bounded list、record list、timeline、compass list、rank list、empty state、CSV naming。
- `tests/script-runner.test.ts` 验证 script views list/timeline/heatmap/chart facade backed by UICore。
- `tests/query.test.ts` 验证 query list/timeline 走 UICore。
- `docs/ui-css-ownership.md` 已记录 selector prefix ownership。
- `npm run audit:bundle-budget` 通过。

未完成：

- `src/view/uicore.ts` 仍有 2,233 行，是最大可维护性热点。
- CSS 仍是单文件集中式 stylesheet。
- UICore source-file split 还没开始，M18.3 只完成了 guardrails。

风险：

- 后续 app UI 容易在 UICore 旁边再造局部 UI 框架。
- 单文件 UICore 容易发生 merge 冲突、review 漏读、private helper 意外耦合。

建议：

- 在 M18.4 smoke suite 之后，再拆 UICore。
- 首个候选：calendar heatmap helpers，但必须保持 `LifeOSUICore.renderCalendarHeatmap()` public facade。

## 10. Prism Builder / Prism View 完成度

完成度：76/100。

已完成：

- Prism V1 支持 tag/direct-link facets、value filters、sorting、evidence options、single-series heatmap。
- Prism Builder 支持 app presets、user presets、in-place edit、field catalog、条件摘要、预览、Markdown 输出。
- 已修复 Builder 内部滚动跳顶问题。
- Prism renderer 使用 UICore rank/list/record/timeline/heatmap/chart 能力。

证据：

- `tests/prism-builder-ui.test.ts` 覆盖 recipe、facets、filters、sorting/evidence、presets、edit、bounded/mobile、scroll preservation。
- `tests/prism-executor.test.ts` 覆盖 facets、linked scope、value filters、OR groups、sorting。
- `tests/prism-view.test.ts` 覆盖 tag aggregation、heatmap、evidence panel、selected measure、edit callback。
- M17.4 报告记录 Builder scroll stability：`聚合维度` 等结构重渲染控件已经修复为保存并恢复外层 modal、配置 pane、预览 pane 的 scrollTop。
- `src/plugin/prism-builder-modal.ts` 当前实现包含 `captureScrollState()`、`restoreScrollState()`，并在结构重渲染时同步、`requestAnimationFrame`、`setTimeout(0)` 三次恢复滚动位置。

未完成：

- Prism Builder 仍是 955 行 dense modal。
- 当前已有 unit/source contract 和 M17.4 浏览器视口复核证据，但还缺一个可重复执行的 browser-level smoke suite。
- 已修复的 scroll restoration 需要纳入自动化防回归；Preview debounce、pane switch、footer actions 也需要可重复浏览器脚本验证。

风险：

- 这是最容易出现“测试绿但实际 UI 闪动/跳滚动/按钮错位”的区域。

建议：

- M18.4 第一批 smoke 必须覆盖 Prism Builder。

## 11. Workflow Shell / Template / Actions 完成度

完成度：80/100。

已完成：

- 插入/创建流程已共享 Workflow Shell。
- selection pane / work pane / mobile pane switch 已有测试。
- App action templates 覆盖 create、record、view、Prism preset actions。
- Direct create route 已明确。

证据：

- `tests/template-workflow-shell.test.ts` 通过。
- `tests/template-insert-mobile-ui.test.ts` 通过。
- `tests/app-actions.test.ts`、`tests/app-recipes.test.ts`、`tests/app-action-templates.test.ts` 通过。
- screenshot audit 新 feature desktop/tablet/mobile 4/4。

未完成：

- Browser-level action flow smoke 仍缺。
- 复杂 modal focus、scroll、实际 Obsidian editor insertion 仍主要依赖手工/间接测试。

风险：

- UI shell 改动可能导致移动端只看截图没问题，但实际 pane/action 流程不可用。

建议：

- M18.4 smoke 加 Workflow Shell：pane switch、action availability、no horizontal overflow、preview/action button 可用。

## 12. App/domain 功能完成度

完成度：84/100。

已完成：

- Wallet：profile、collection、balance、transactions、repayment/installment 语义成熟。
- Finance：overview、daily/category/comparison/transaction/wallet tabs 已有主路径。
- Living-cost：expected/actual daily cost、summary、profile semantics 已覆盖。
- Events/person/project/task：对象与事件关系、profile/compass/timeline 具备主路径。
- App graph：overview、focused graph、workflow map、inspector、search、diagnostics warnings 已有测试。

证据：

- parity 26/26 覆盖 wallet、finance、livingCost、person、project、task、activity。
- `tests/finance-view-ui.test.ts` 覆盖 finance UI 主路径。
- `tests/app-graph-renderer.test.ts` 覆盖 app overview/focused graph/search/provenance/warnings。
- `tests/project-metadata.test.ts` 覆盖 project metadata/projection。

未完成：

- Finance analysis 文件 835 行，继续扩展会成为 app-owned UI 热点。
- App graph renderer 787 行，数据与 DOM 渲染耦合。
- 真实 browser interaction smoke 仍不足。

风险：

- App-owned surface 如果持续增大，可能绕开 UICore 的 shared primitives。

建议：

- 新 app UI 必须优先复用 UICore。
- Finance/app graph 后续改动要配 browser smoke 或至少 DOM interaction test。

## 13. 扩展 API / 外部 App Package 完成度

完成度：72/100。

已完成：

- `getAPI()` 暴露 consumers、readonly store、application contracts、app packages、registration hooks、rebuild、diagnostics。
- External app package loader 支持 manifest、docs、scripts declarations、actions、Prism presets。
- Manifest validation 会拒绝 malformed ids、unsafe paths、invalid action ids、invalid Prism presets、missing declared files。
- 第三方 register/unregister contract path 有测试。

证据：

- `tests/external-app-loader.test.ts` 376 行。
- `tests/app-packages.test.ts` 覆盖 package graph、templates、actions、external action declarations。
- `tests/application-contracts.test.ts` 覆盖 third-party contract registration。

未完成：

- 没有正式 JSON Schema artifact。
- Extension API capability 没有 stable/experimental/readonly/admin 分级文档。
- 外部 executable package code 当前不支持，也没有能力模型。

风险：

- 如果第三方扩展开始增长，没有 schema 和 capability version 会导致兼容性成本上升。

建议：

- M18.5 优先输出 schema 和 API stability docs。

## 14. Script 安全与能力边界完成度

完成度：66/100。

已完成：

- `atom-script` 有长度限制、timeout、blocked patterns。
- 阻断 imports、`require`、`eval`、`Function`、`fetch`、`XMLHttpRequest`、`navigator.sendBeacon`。
- 不暴露 raw Obsidian app。
- 不暴露 low-level ViewKit。
- Script views 走 UICore facade。

证据：

- `src/script/script-runner.ts` 有 precheck 与 timeout。
- `tests/script-runner.test.ts` 覆盖 import SecurityViolation、SyntaxError、Timeout、length error、empty script、no raw app、no low-level ViewKit。

未完成：

- trusted-local 而非 hard sandbox 的定位需要在用户/开发者文档中更明确。
- blocked browser/network/import capabilities 测试还可以更系统。
- 如果未来加入网络、文件写、插件访问，需要 opt-in capability model。

风险：

- 用户可能误以为它是安全沙盒。
- Regex prechecks 无法作为严格 sandbox 边界。

建议：

- M18.6 必须先文档化 trust model，再讨论任何 script capability 扩展。

## 15. UI / 移动端 / 视觉证据完成度

完成度：80/100。

已完成：

- Screenshot audit strict 模式通过。
- Plugin desktop/tablet/mobile required 覆盖完整。
- New feature desktop/tablet/mobile 覆盖 4/4。
- Legacy desktop/tablet/mobile required 覆盖完整。
- Settings、status bar、app graph、diagnostics、finance、wallet、events、Prism、Workflow Shell 都有视觉证据。

证据：

- `npm run audit:ui-screenshots -- --strict` 输出 COMPLETE。
- workspace-level `../reports/plugin-ui-parity-screenshot-audit-2026-05-26.md/json` 存在。

未完成：

- Screenshot 能证明“画面存在且矩阵完整”，不能充分证明交互正确。
- 对 scroll preservation、pane switching、dropdown/action availability 的自动化覆盖不足。

风险：

- 之前出现过“改一个控件值导致滚动跳头部”的问题，该具体 bug 已在 M17.4 修复；这里的剩余风险是缺少可重复 browser smoke 防止同类交互回归。

建议：

- M18.4 browser smoke 是当前 UI 质量最大的缺口。

## 16. 性能与体积完成度

完成度：78/100。

已完成：

- Bundle/CSS/release zip budget 已有命令和测试。
- 当前体积均在 hard max 内。
- UICore progressive rendering 已覆盖列表、记录、timeline、rank list 等。
- Chart lifecycle 集中到 `ChartAdapter`，有清理逻辑。
- Dirty source/index snapshot/status notification 有 coalescing/throttle。

证据：

- `npm run audit:bundle-budget` 通过。
- `tests/bundle-budget.test.ts` 覆盖 command、budget report、ownership doc。
- `tests/uicore-view-specs.test.ts` 覆盖 progressive primitives。
- runtime tests 覆盖 dirty/status coalescing。

未完成：

- 没有 large-vault query latency budget。
- 没有 browser render timing budget。
- Chart repeated mount/unmount 不是一等 smoke。

风险：

- 随着 UI 和 app package 增长，性能问题可能先以交互卡顿形式出现，而不是 bundle 超限。

建议：

- 先补 interaction smoke；后续对 finance/app graph/diagnostics 加可重复性能样本。

## 17. 发布与证据卫生完成度

完成度：70/100。

已完成：

- `release:prepare`、`export:app`、`parity:check`、`audit:ui-screenshots`、`audit:bundle-budget` 都可用。
- M18.2 已完成 root/dist/vault hash 对齐与 acceptance vault sync。
- 当前版本线 `1.3.0-beta.8` 与 manifest/package/core version 一致。
- docs-only/report-only 不 bump runtime 的规则清晰。

证据：

- M18.2 文档记录 release prepare、acceptance vault sync、hash 对齐。
- 当前审计重新跑了 build/export/parity/screenshot/bundle。

未完成：

- 证据分散在 repo `reports/`、workspace-level `../reports/`、goal docs、dist artifact。
- 历史 `lifeos-indexeddb-runtime*` artifact 容易混淆。
- 还没有 current-line evidence index。

风险：

- 后续审计者需要跨多个目录和历史 goal 才能确认当前线。

建议：

- M18.7 添加当前线证据索引，明确 active vs historical artifacts。

## 18. 文档完成度

完成度：76/100。

已完成：

- Goal 历史完整。
- User/developer/app/concept docs 有覆盖。
- M18.1/M18.2/M18.3 goal 文档已存在。
- CSS/UI ownership doc 已补。

证据：

- `docs` 当前约 134 个文件。
- M18 current-state audit 与 master goal 已更新。
- `docs/ui-css-ownership.md` 明确 prefix ownership 与预算规则。

未完成：

- 当前线入口仍分散，master goal 过长。
- Extension API stability、external package JSON Schema、script trust model 文档不足。
- 报告与验证证据尚未形成统一索引。

建议：

- M18.5/M18.6/M18.7 分别补 API/schema、script trust、release evidence index。

## 19. 当前最短板排序

按“对后续变更安全性的影响”排序：

1. Browser-level UI smoke：完成度 35。最影响 Prism Builder、Workflow Shell、app graph、settings、finance 后续改动。
2. UICore source split：M18.3 只完成 guardrails，源码拆分未做。
3. Extension API/schema：外部 package 能力已有，但正式 schema 和 capability level 不足。
4. Script trust model：安全边界存在，但文档和系统性测试不足。
5. Release evidence index：工具链有，但证据分散。

## 20. 推荐下一步

第一优先级：M18.4 Browser-Level UI Smoke Suite。

理由：

- 它补的是当前最低分维度。
- 它保护后续 UICore 拆分、Prism Builder 修改、Workflow Shell 修改。
- 它把 M17.4 已修复的滚动跳顶问题纳入自动化防回归，而不是把该问题当作未修复 bug。

建议 M18.4 首批 smoke 覆盖：

| 目标 | 必测行为 |
| --- | --- |
| Prism Builder | 防回归验证：改聚合维度后仍保持滚动位置；preview 更新；保存/插入按钮仍可用；mobile pane switch 不溢出。 |
| Workflow Shell | selection/work pane 切换；移动端单 pane；action buttons 可用。 |
| App graph | 搜索、节点点击、inspector 更新、无横向溢出。 |
| Settings | tab 切换、health strip、app graph host 不溢出。 |
| Finance tabs | tab 切换、长列表 progressive、移动端无横向溢出。 |

第二优先级：M18.3 UICore source split。

建议只在 M18.4 有基本保护后执行。首个拆分候选仍是 calendar heatmap，因为内聚度高、对外 facade 单一。

第三优先级：M18.5/M18.6/M18.7。

- M18.5：JSON Schema + Extension API stability。
- M18.6：script trusted-local trust model + blocked capability tests。
- M18.7：current-line release evidence index。

## 21. 结论

当前系统不是“未完成”，而是处在 beta 工程线后段：主功能、数据、runtime、UI 和发布工具链已经可用，并且有较多自动化证据。综合完成度约 78/100。

但如果按 M18 这个“全面审视后补齐工程短板”的目标看，M18 总体只完成约 51/100。原因是 M18.1/M18.2/M18.3 guardrails 已完成，真正决定后续安全性的 M18.4-M18.7 仍未落地。

一句话判断：

当前代码库可以继续作为 `1.3.0-beta.8` 基线使用；但在继续做大 UI/refactor 前，应先补 M18.4 browser-level UI smoke，否则会继续依赖人工发现交互回归。

版本结论：

- 本报告是 docs/report-only。
- Runtime 保持 `1.3.0-beta.8`。
- `PARSER_VERSION` 保持 `1.0.2`。
- 不需要 release package。
- 不需要 acceptance-vault sync。
