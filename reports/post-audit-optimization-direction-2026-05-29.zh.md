# Post-Audit 后续优化方向报告

日期：2026-05-29
分支：`codex/comprehensive-plugin-audit`
基线：`atom@1.3.0-rc.19`
输入依据：

- `reports/current-plugin-full-worktree-and-architecture-audit-2026-05-29.zh.md`
- `reports/current-plugin-full-worktree-and-architecture-audit-2026-05-29-phrases/`
- `reports/current-line-evidence-index-2026-05-26.zh.md`

## 1. 当前判断

当前项目已经完成本轮 P0 收口：工作区 clean、strict-unused 为 0、官网 rc19 对齐、runtime/index/parser/UI 清理拆成独立提交、rc19 evidence 和官网源码均已落库。后续不建议继续做“一次性大重构”，而应按可回滚的小切片推进。

优先级判断：

1. 先补工程守门，防止刚清掉的 unused、报告污染、官网版本漂移回潮。
2. 再拆维护热点：`AtomRuntime` 剩余编排、parser 单文件、Prism Builder、UICore/ViewKit/CSS。
3. 最后推进长期兼容迁移：projection legacy mirror 退出、`LifeOS*` 命名迁移、外部 app package 兼容矩阵。

## 2. 优化原则

- 每个阶段只解决一种问题：runtime、parser、UI、release、website、docs 不混提交。
- 默认不提升 `PARSER_VERSION`、`INDEX_SCHEMA_VERSION`、projection versions 或 Prism schema；只有事实层输出、持久 schema 或 persisted payload 改变时才 bump。
- 官网源码不触发插件 zip 刷新；只有 runtime/source artifact 改变才走 release prepare。
- 报告和 evidence 要可追溯，但不能无限膨胀；当前 release line 必需证据优先，重复旧 RC 证据可归档。
- 先加 focused tests，再拆模块；拆完后跑最小相关测试，阶段收口再跑 full gates。

## 3. M25 建议路线

### M25.1 工程守门与回归防线

目标：把本轮清理成果固定成自动化约束。

建议改动：

- 新增脚本：`check:unused`，执行 `tsc --noEmit --noUnusedLocals --noUnusedParameters --pretty false`。
- 新增脚本：`check:worktree-hygiene`，静态检查 `.codegraph/`、`website/dist/`、release zip、临时截图不在 tracked set。
- 在 current-line evidence 中登记这些 guardrail，不改变 runtime 版本。
- 对报告目录建立保留规则：最新 release line evidence 入库，旧重复 JSON/MD 是否保留由 release policy 决定。

验收：

- `npm run check:unused`
- `npm run typecheck`
- `npm test`
- `git status --ignored --short` 只出现预期 ignored 目录。

版本边界：不 bump 插件版本，不刷新 zip。

### M25.2 清理残余 dead code 与依赖意图

目标：消除审计中剩下的“需要解释”的小债务。

建议改动：

- `IndexSnapshotManager.runtimeNotStartedDiagnostics()` 二选一：删除，或让 `AtomRuntime.indexSnapshotDiagnostics()` 复用它。
- `chartjs-plugin-annotation` 二选一：如果未来不直接使用，移除依赖和 lock；如果保留，写入明确依赖说明和 bundle 约束。
- 对 `package.json` dependency 做一次“已用、故意未用、可删”清单。

验收：

- `rg -n "runtimeNotStartedDiagnostics"` 结果符合预期。
- `npm run typecheck`
- `npm test`
- 如果改依赖：`npm install` 后检查 lock diff、`npm run build`、bundle budget。

版本边界：依赖变化若影响 packaged artifact，bump patch/RC 并刷新 release evidence；纯 docs 不 bump。

### M25.3 Runtime 剩余编排收敛

目标：继续降低 `AtomRuntime` 作为全局编排中心的复杂度，但不改变行为。

建议改动：

- 把 dirty foreground flush 的执行策略拆成 `RuntimeDirtyFlush` helper。
- 把 snapshot export/write/recovery wiring 进一步收敛到 `IndexSnapshotManager` 或独立 assembly helper。
- telemetry key 建集中常量或 typed helper，例如 `RuntimeTelemetryKeys`，先只迁 runtime-owned key。
- 保持 `AtomRuntime` 只负责 lifecycle、dependency wiring、extension API surface。

验收：

- focused runtime tests：`tests/contract-hot-swap.test.ts`、`tests/dirty-source-tracker.test.ts`、`tests/index-snapshot-manager.test.ts`、新增 helper tests。
- `npm run typecheck`
- `npm test`

版本边界：如果只拆代码不改事实输出和 artifact 行为，可作为 rc 后续 runtime maintenance；刷新 zip 前必须跑 release gates。

### M25.4 Parser 纯函数拆分

目标：降低 `src/parser/markdown-parser.ts` 单文件变更风险。

建议拆分顺序：

1. `parser/frontmatter.ts`：frontmatter parse/fallback。
2. `parser/list-tree.ts`：list block/tree 构造。
3. `parser/value-lines.ts`：bill/event value line 分类。
4. `parser/protocol-tokens.ts`：LIFE、SOURCE、BILL 等中立 token extraction。
5. `parser/syntax-warnings.ts`：非持久 warning 规则。

约束：

- 每一刀必须证明 parser 输出快照不变。
- 不新增 app 业务语义到 parser；只做中立事实识别。
- 不 bump `PARSER_VERSION`，除非 atom/object/link/tag 输出实际变化。

验收：

- `node --test --import tsx tests/parser-contract.test.ts tests/source-indexer.test.ts tests/parser-protocol-token-provenance.test.ts`
- `npm run typecheck`
- strict-unused

### M25.5 Prism Builder 与 UI 模块化

目标：拆 `PrismBuilderModal` 和 UI 巨型文件，降低后续交互改动风险。

建议拆分：

- `PrismBuilderState`：builder state、preset merge、existing block parse。
- `PrismConditionEditor`：condition/rule/group UI。
- `PrismFacetInputs`：tag/link/native token inputs。
- `PrismPreviewController`：debounce、preview query、error state。
- `PrismPersistence`：insert/replace block、user preset persistence。

UICore/ViewKit 方向：

- 保持 `LifeOSUICore` 作为现有 public facade，先不要改 public symbol。
- 将内部实现按 list/timeline/chart/heatmap/exports 拆文件。
- `styles.css` 按 ownership 建源目录，build 成 Obsidian 单 stylesheet；不要让多个 CSS 入口进入插件包。

验收：

- `node --test --import tsx tests/prism-builder-ui.test.ts tests/prism-condition-builder.test.ts tests/prism-view-renderer.test.ts tests/settings-mobile-ui.test.ts`
- `npm run audit:ui-screenshots -- --strict`，必要时再跑 browser smoke。
- 移动端截图或 smoke 不得出现横向溢出。

### M25.6 Website 与官网证据治理

目标：让官网成为可持续发布面，而不是一次性静态站。

建议改动：

- `website/src/site-content.mjs` 中版本、artifact、SHA、evidence 尽量从 manifest/current-line/generated JSON 读取。
- 官网 smoke 截图建立策略：当前 release 必需截图入库，临时调试截图 ignored。
- `website/scripts/check.mjs` 增加“无真实 vault 敏感词”检查，覆盖截图 alt/caption、示例 Markdown、site data。
- 官网 docs 与插件 docs 建 cross-link，但不复制长内容。

验收：

- `npm run website:build`
- `npm run website:check`
- `npm run website:smoke`
- `node --test --import tsx tests/website-official.test.ts`

版本边界：不 bump 插件 runtime，不刷新插件 zip。

### M25.7 Projection legacy mirror 退出准备

目标：为长期移除 legacy flattened mirror 建立证据，而不是直接删除。

前置条件：

- consumer audit：列出所有读取 flattened payload 的调用点。
- adapter coverage：证明 public/default read path 可以读 owned projection payload。
- deprecation window：文档写清旧 API 保留期和 fallback。
- rollback plan：保留旧 zip、升级/降级 install evidence。

禁止事项：

- 不得在没有 consumer audit 和 release signoff 时移除 persisted mirror。
- 不得把 warning 伪装成 pass；compatibility warning 应继续登记。

验收：

- `tests/projection-payload-compatibility-*.test.ts`
- `npm run audit:semantic-boundary`
- fresh/upgrade/rollback install simulation

版本边界：一旦改变 persisted projection writer 或默认 compatibility surface，必须 bump 相关 projection versions，并刷新 release package。

### M25.8 命名与 SDK 化

目标：处理 `LifeOS*` 历史命名，但不制造破坏性迁移。

建议策略：

- 当前 RC 线不兼容 `Atom*` alias；不得新增 `AtomUICore`、`AtomConsumers`、`AtomApplicationContractDefinition` 或 `AtomDataset` 兼容导出。
- `LifeOS*` 继续作为当前 supported names；如产品未来明确要求改名，先写 breaking rename proposal。
- breaking rename proposal 必须包含 public/internal symbol inventory、consumer audit、migration examples、rollback plan、release note、deprecation window 与 release signoff。
- 文档可以先说明 no-alias boundary；代码符号迁移必须最后做，且只能在 breaking rename 签发后做。

验收：

- extension API docs 说明 no-alias boundary 和当前 supported names。
- source/type barrel 不导出 `Atom*` compatibility alias。
- 不一次性改动所有历史文档，只改当前入口和 SDK 文档。

## 4. 推荐提交顺序

1. `chore: add guardrails for unused and worktree hygiene`
2. `chore: resolve residual dead code and dependency intent`
3. `runtime: split dirty flush and telemetry helpers`
4. `parser: extract syntax warning helpers`
5. `parser: extract value and protocol parsing helpers`
6. `ui: split prism builder state and editors`
7. `ui: split uicore internals behind existing facade`
8. `website: derive release metadata for official site`
9. `docs: add projection mirror deprecation plan`
10. `docs: define atom sdk naming migration`

每个提交都应满足：

- 只触碰一个边界。
- 有 focused tests。
- `git diff --check` pass。
- 提交信息描述行为边界，不写“misc cleanup”。

## 5. 阶段门禁矩阵

| 阶段 | 最小门禁 | 额外门禁 |
| --- | --- | --- |
| guardrail/docs | `npm run typecheck`, strict-unused | `npm test` |
| runtime | focused runtime tests, `npm run typecheck` | `npm test`, release prepare |
| parser | parser/source-indexer tests, strict-unused | semantic boundary |
| UI | Prism/settings/view tests | screenshot/browser smoke |
| website | website build/check/test | website smoke |
| release | build, release package, install, acceptance, perf | semantic boundary, bundle budget |

## 6. 风险清单

- Parser 拆分最容易产生“看似等价但事实输出微变”的问题，必须先写输出不变测试。
- UI 拆分最容易造成移动端溢出和 scroll state 丢失，必须保留现有 mobile/static/screenshot gates。
- Projection compatibility 是长期风险，不能和普通 runtime cleanup 混提交。
- reports 目录会持续膨胀，必须尽快决定“连续 RC 全留”还是“latest + milestone 留”的策略。
- line ending 目前仍由 `core.autocrlf` 影响，若要加 `.gitattributes`，必须单独提交，不能混进源码改动。

## 7. 近期 2 周建议

第一周：

1. 做 M25.1 guardrail。
2. 做 M25.2 dead code/dependency intent。
3. 做 M25.3 的 telemetry key 常量化小切片。

第二周：

1. 拆 parser syntax warnings。
2. 拆 parser value/protocol helpers。
3. 做 Prism Builder state/preview 第一刀。
4. 官网 metadata derivation 只做版本/artifact/SHA，不改视觉。

## 8. 结论

后续优化的关键不是继续扩大功能，而是把已经成型的系统变得更容易长期维护：把守门自动化、把热点模块拆成可测试小单元、把 release/website/evidence 的版本纪律固化。短期最值得做的是 guardrail、残余 dead code、runtime telemetry/dirty flush、parser warning/value 拆分；中期再处理 Prism Builder 和 UICore/CSS；长期再碰 projection legacy mirror 和 `LifeOS*` 命名迁移。
