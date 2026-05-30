# lifeos-plugin / atom 综合源码与工作区审计报告

日期：2026-05-29
审计分支：`codex/comprehensive-plugin-audit`
起点提交：`798e94b Complete M23 product readiness gates`
当前插件版本线：`1.3.0-rc.19`
拆分阅读目录：`reports/current-plugin-full-worktree-and-architecture-audit-2026-05-29-phrases/`
状态口径：本报告保留审计初始发现，同时标注 `codex/comprehensive-plugin-audit` 分支上的已处理项和仍待拆分提交项。

## 1. 结论摘要

当前项目已经从单一 Obsidian 插件演进为本地优先的 Markdown 语义运行时：Markdown 是事实源，IndexedDB 是可重建缓存，`atom/object/link/tag/extension/projection` 是索引事实层，应用包和 application contract 负责业务语义，Prism/Query/Script/UICore 负责读取与展示。这个方向清晰，核心运行时、索引、投影、应用包、视图注册和扩展 API 已有较完整的自动化覆盖。

本轮验证结果显示运行时代码总体健康。当前工作区在本报告更新时的门禁状态如下：

| Gate | 结果 |
| --- | --- |
| `npm run typecheck` | pass |
| `npm test` | 371 tests / 76 suites / 0 fail |
| `npm run website:check` | pass，16 pages / 6 screenshots / plugin `1.3.0-rc.19` |
| `npx tsc --noEmit --noUnusedLocals --noUnusedParameters --pretty false` | pass，0 条 unused diagnostics |
| rc19 性能证据 | `reports/plugin-performance-budget-1.3.0-rc.19.md`，5/5 pass |
| rc19 安装模拟 | `reports/plugin-install-simulation-1.3.0-rc.19.md`，19/19 pass |
| rc19 acceptance vault 安装 | `reports/plugin-acceptance-vault-install-1.3.0-rc.19.md`，12/12 pass |

最高优先级问题不是功能失败，而是工程卫生、发布叙事和版本管理边界。审计初始发现与当前状态如下：

1. `website:*` 审计初始状态仍以 rc13 为官网基线；当前工作区已对齐 rc19 并通过 `website:check`，但官网源码/资产仍需作为独立 website/docs 提交。
2. app graph overview 删除后的 `.atom-app-overview-*` CSS、过时静态测试和未用 import 已由 `8efe166 Remove dead view code and unused leftovers` 清理。
3. 严格 unused 检查初始暴露 653 条诊断；当前已降到 0，应把 strict-unused 作为后续 focused gate 防回归。
4. 工作区仍混有 runtime split、官网源码、发布证据、截图和版本文件，需要继续按边界拆分提交，不能一把梭。

## 2. 架构理解

### 2.1 核心理念

- Markdown 是唯一长期事实源。
- IndexedDB / memory store 是本地可重建缓存。
- Parser 只产出基础事实：source file、object、atom、link、tag。
- Contract 读取 atom/object 并生成 extension。
- Projection 负责跨文件聚合和可缓存业务视图。
- Consumer / Prism / Query / Script 只读 store 和 projection。
- App package/application contract 拥有业务语义、模板、资源、视图、动作和文档。
- UICore/ViewKit 提供通用 UI primitives，业务语义应留在 app 层。

### 2.2 入口与生命周期

主入口在 `src/main.ts`：

- `onload()` 读取设置、构造 `AtomRuntime`、注册 Obsidian workspace views、commands、Markdown code block processors、status bar，并在 layout ready 后启动 runtime。
- `onunload()` 停止 status bar 和 runtime。
- `insertRenderedAppAction()` / `insertRenderedContractTemplate()` 把 app action 或 contract template 渲染到 editor/new note/clipboard。
- `getAPI()` 暴露 extension API。

运行时核心在 `src/core/AtomRuntime.ts`：

- `startOnce()` 创建 store、snapshot manager、vault event controller、consumers、projection engine、source indexer、default views，并决定 startup rebuild / recovery。
- `rebuildAll()` 全量重建 source index 和 projection。
- `ensureFresh()` 刷新 dirty source，保证 query/view/script 前读到较新结果。
- `registerAtomType()` / `registerObjectType()` / `registerProjection()` / `registerContract()` / `registerApplicationContract()` 形成扩展面。
- 新拆出的 `src/core/runtime/RuntimeDiagnostics.ts`、`StartupReconciliation.ts`、`ProjectionMaintenance.ts` 降低了 `AtomRuntime` 的装配复杂度，但 `AtomRuntime` 仍是 700+ 行的全局编排中心。

### 2.3 数据流

```mermaid
flowchart LR
  A["Obsidian Markdown vault"] --> B["SourceAdapter"]
  B --> C["SourceIndexer"]
  C --> D["MarkdownParserRuntime"]
  D --> E["Atom/Object/Link/Tag records"]
  E --> F["ContractRegistry.apply()"]
  F --> G["Extension records"]
  E --> H["IndexStore: IndexedDB or memory"]
  G --> H
  H --> I["ProjectionEngine"]
  I --> J["Projection records"]
  H --> K["Consumers / Query / Prism / Script"]
  J --> K
  K --> L["ViewRegistry + UICore / app views"]
```

关键行为：

- `ObsidianSourceAdapter` 排除 `.obsidian/` 私有路径，避免 app package README/template 被业务索引。
- `SourceIndexer` 使用 debounce、batch queue、content hash、schema/parser/contract fingerprint 判断是否跳过解析。
- `IndexedDbIndexStore` 已有按 sourcePath 批写合并，降低 burst 写入成本。
- `CachedIndexStore` 用 generation 缓存读查询，并深拷贝返回值，避免调用方污染缓存。
- `DirtySourceTracker` 将 vault create/modify/rename/delete 转为 dirty source，并支持前台按 scope 刷新。

### 2.4 状态管理

运行时状态主要在四处：

| 状态 | 所在模块 | 作用 |
| --- | --- | --- |
| plugin settings | `src/settings/*` | batch size、background index、debug、external app package path、user prism presets |
| runtime lifecycle | `AtomRuntime` | started、startTask、queryGeneration、telemetry、trace、pending tasks |
| indexing queue | `SourceIndexer` / `IndexQueue` | pending/running/completed/failed/errors/warnings |
| persisted cache | `IndexStore` | source files、atoms、objects、extensions、projections、meta |

状态管理整体可控，尤其是 `startTask` coalescing、status notifier throttle、snapshot delayed write、dirty foreground refresh 都有测试。主要风险是全局 `telemetry` 是松散 string-key map，长期会变成隐式 API；建议给核心 telemetry key 建轻量类型或集中常量。

### 2.5 UI 交互

UI 面由四层组成：

- Obsidian commands：创建页面、插入内容、插入 Prism、打开 app map、诊断、重建索引、系统维护。
- Markdown code block processors：`atom-view`、`atom-query`、`atom-script`。
- Workspace views：diagnostics 和 contract explorer。
- Settings tab/status bar：普通/高级/开发者模式、应用能力地图、运行状态。

优点：

- 普通路径和开发者路径已分层。
- `atom-script` 不暴露 raw app，文档承认 trusted-local 边界。
- `PrismBuilderModal` 功能完整，支持条件、预览、现有 block 编辑。
- UICore 已覆盖 list/timeline/heatmap/rank/chart，移动端有测试。

风险：

- `src/plugin/prism-builder-modal.ts` 1816 行，是当前最大 UI 单文件。
- `src/view/view-kit.ts` 917 行、`src/view/uicore.ts` 999 行，仍是通用 UI helper 和 facade 热点。
- `styles.css` 4643 行 / 110019 bytes，仍有历史选择器残留。

## 3. 模块划分评估

| 模块 | 状态 | 评价 |
| --- | --- | --- |
| `src/main.ts` | 清晰 | Obsidian 插件入口职责明确，但 template/action 插入逻辑也在此处，可后续下沉到 command service。 |
| `src/core` | 边界改善中 | runtime 子模块拆分方向正确；`AtomRuntime` 仍承担装配、生命周期、重建、dirty flush、projection maintenance、diagnostics 入口。 |
| `src/source` | 清晰 | SourceAdapter 抽象有效，测试可替换源，Obsidian 私有路径过滤合理。 |
| `src/index` | 较好 | Store 接口清楚，IndexedDB/memory/cached 分层合理；当前已补 CachedIndexStore 深拷贝和 IndexedDB batch coalescing 覆盖。 |
| `src/parser` | 高风险热点 | Parser 语义集中、正则密集、中文/英文协议混合，测试强但维护成本高。 |
| `src/contracts` | 成熟但大 | application contract metadata 功能完整，文件较大，适合作为后续 registry/validation/template renderer 拆分候选。 |
| `src/projection` | 方向正确 | payload V2 + legacy compatibility 策略清楚，剩余风险集中在 legacy mirror 退出。 |
| `src/apps` | 规模最大 | app package 方向正确，但 view 文件机械复制和 shared destructuring 残留严重。 |
| `src/view` | 功能强但沉重 | UICore/ViewKit 形成可复用层，但 CSS 和 helper 仍需继续收敛。 |
| `website` | 独立方向正确 | 应作为官网源码独立提交；当前工作区已对齐 rc19 并通过 `website:check`，但仍未进入独立提交。 |

## 4. 重点发现

### P0-1 官网 rc13 基线与 rc19 项目状态冲突

当前状态：

- 审计初始发现成立；当前工作区已把官网检查口径对齐 `1.3.0-rc.19`，`npm run website:check` 已通过。
- 官网源码、截图、测试和 M24 goal 文件仍是未跟踪/未拆分提交状态，需要单独形成 website/docs commit。

审计初始证据：

- `package.json`、`manifest.json`、`src/core/version.ts` 已是 `1.3.0-rc.19`。
- `reports/current-line-evidence-index-2026-05-26.zh.md` 记录 latest packaged runtime 为 `dist/atom-1.3.0-rc.19.zip`。
- 审计初始快照中，`website/scripts/check.mjs:20` 强制 `version === "1.3.0-rc.13"`。
- 审计初始快照中，`website/src/site-content.mjs` 多处文案仍写 rc13。
- 审计初始运行 `npm run website:check` 失败：`website goal must not bump plugin runtime during M24.1; got 1.3.0-rc.19`。

影响：

- 官网发布面无法作为当前 rc19 的可信入口。
- `website:smoke` 也硬编码 rc13 文本和安装包路径，后续运行大概率失败或生成误导报告。
- 当前用户面对 README/user guide 看到 rc19，但官网看到 rc13，会削弱 release trust。

建议：

- 采用“官网跟随当前插件 release line”的口径，把当前 website 变更单独提交。
- 后续减少手写版本字符串，尽量从插件 metadata 或生成输入中读取当前版本，避免 rc13/rc19 再次漂移。

### P0-2 App graph overview 删除后遗留 CSS 和测试

当前状态：

- 已由 `8efe166 Remove dead view code and unused leftovers` 删除死 CSS、过时静态测试和未用 import。
- 当前 `npm test`、`npm run typecheck`、strict-unused 均通过。

审计初始证据：

- `src/apps/app-graph-renderer.ts` 已删除 `renderAppGraphOverview()`。
- 审计初始快照中，`styles.css` 仍有 `.atom-app-overview-*` 选择器，集中在 3089-3319、3939、3968、3974、4000、4004。
- 审计初始快照中，`tests/settings-mobile-ui.test.ts` 仍静态断言 `.atom-settings-app-surface .atom-app-overview-toolbar input[type="search"]`。
- 审计初始快照中，`src/apps/app-graph-renderer.ts:15` 仍导入 `appGraphSearchText`，但不再使用。

影响：

- 样式表有明确死 CSS。
- 测试在保护已经不存在的 UI。
- CSS budget 虽然通过，但真实维护面被历史选择器污染。

建议：

- 保留 `8efe166` 作为独立清理提交，不再把该类 UI 残留混进后续 runtime/website 提交。
- 后续删除 UI surface 时同步搜索 CSS、静态测试和文档引用。

### P1-1 视图文件存在大规模机械残留

当前状态：

- 审计初始 strict-unused 为 653 条；当前已由 `8efe166` 清理到 0 条。
- 这说明问题主要是机械残留，不是功能依赖；后续风险在于防回归。

审计初始证据：

审计初始 strict-unused 共 653 条诊断。最高集中点：

| 文件 | unused diagnostics |
| --- | ---: |
| `src/view/views/diagnostics.ts` | 54 |
| `src/apps/project/views/project-compass.ts` | 51 |
| `src/view/views/event-stream.ts` | 50 |
| `src/apps/person/views/person-profile.ts` | 49 |
| `src/apps/project/views/project-profile.ts` | 49 |
| `src/apps/task/views/task-compass.ts` | 47 |
| `src/apps/task/views/task-profile.ts` | 47 |
| `src/apps/collections/finance/finance/views/finance-analysis.ts` | 46 |
| `src/apps/collections/finance/living-cost/views/living-cost.ts` | 46 |
| `src/view/views/object-profile.ts` | 46 |

根因模式：

- 多个 app view 文件从 `Shared` 解构几十个 helper/type，只实际使用少数几个。
- 这是历史视图拆分/迁移后的机械复制，不是业务需求。

影响：

- 新人难以判断真正依赖。
- tree shaking 对静态分析有帮助，但源码可读性和 review 成本显著变差。
- 容易掩盖真正的未用逻辑和死函数。

建议：

- 把 strict-unused 命令保留为维护门禁，至少在大规模 UI/view 变更后运行。
- 后续继续按 app 逐个收敛 shared import，只引入实际使用的 helper/type。
- 对 `src/view/views/shared.ts` 进一步按功能拆成 `profile`, `filters`, `charts`, `exports` 等小模块。

### P1-2 明确 dead code / 可疑依赖

当前状态：

- IndexedDB dead private helpers 已由 `8efe166` 删除。
- `runtimeNotStartedDiagnostics()` 仍存在且未接入，需要后续决定删除还是复用。
- `chartjs-plugin-annotation` 仍是有历史说明但未直接导入的依赖，需要产品/发布体积取舍。

审计初始证据：

- `src/index/indexeddb-index-store.ts` 中 `deleteByIndexValue()`、`deleteFromStore()`、`matchIndexedRecord()` 未被任何调用方使用。
- `src/core/runtime/IndexSnapshotManager.ts:106` 的 `runtimeNotStartedDiagnostics()` 未被使用；`AtomRuntime.indexSnapshotDiagnostics()` 自己构造了 runtime-not-started 对象。
- `package.json` 中 `chartjs-plugin-annotation` 未在源码/脚本中导入。历史文档说明它“已安装但未直接导入”，因为直接导入会超过 bundle gate。

建议：

- 删除 `runtimeNotStartedDiagnostics()` 或改为 `AtomRuntime` 调用它。
- `chartjs-plugin-annotation` 二选一：如果未来不用，移除依赖和 lock；如果保留为有意不用，移到明确文档/注释中并避免被当作无用依赖。

### P1-3 Parser 单文件复杂度仍高

证据：

- `src/parser/markdown-parser.ts` 约 691 行。
- 文件同时处理 frontmatter、list tree、bill/event 判定、value line、protocol token、display text、links/tags、warnings。
- 测试覆盖强，但变更影响面大。

建议：

- 不急于重写 parser。
- 优先拆纯函数文件：frontmatter、value/protocol classification、display/link extraction、syntax warnings。
- 每拆一块保持 `PARSER_VERSION = 1.0.2` 不变，除非输出事实层变化。

### P1-4 版本与证据体系强，但报告目录正在膨胀

证据：

- 已跟踪 `reports/` 204 个文件。
- 未跟踪又新增 rc14-rc19 performance/install/acceptance JSON+MD、多份 M24 报告、官网 smoke PNG/JSON/MD。
- `dist/` ignored 中有大量历史 zip 和 legacy `lifeos-indexeddb-runtime*` 本地包。

影响：

- release evidence 可追溯性强，但工作区持续膨胀。
- 人工选择 release artifact 时容易误选旧 zip。
- 审计初始 `.gitignore` 没有覆盖 `.codegraph/`；当前已由 `abe0414 Ignore local codegraph cache` 加入 ignore。官网 smoke screenshot、临时浏览器产物仍需要明确策略。

建议：

- 明确 reports 保留策略：当前 release line 必需证据保留，旧重复 JSON 可归档或只保留最新 major gate。
- ignored `dist/` 保持不入库，但本地可移动到 repo 外归档。
- `.codegraph/` 已加入 `.gitignore`；后续重点是官网截图和重复 evidence 的保留策略。

### P2-1 命名债仍存在

证据：

- `LifeOSConsumers`、`LifeOSUICore`、`LifeOSDataset`、`LifeOSApplicationContractDefinition` 等内部类型仍保留。
- 文档中对历史 `lifeos-*` 的说明很多，其中大部分是迁移记录或历史证据。

判断：

- 当前用户面已经以 `atom` 为主，不是阻塞。
- 内部 API 若要对外 SDK 化，应先确认当前 no-alias 边界；`Atom*` compatibility alias 当前不做，未来若改名只能走 breaking rename proposal、consumer audit、migration/rollback plan、release note 与 release signoff。

## 5. Git 工作区分类

当前分支：`codex/comprehensive-plugin-audit`

### 5.1 已在本分支拆分提交

- `8efe166 Remove dead view code and unused leftovers`：清理 app graph overview 残留、strict-unused 机械残留、部分 dead helpers。
- `abe0414 Ignore local codegraph cache`：根 `.gitignore` 加 `.codegraph/`。
- `f432ac7 Surface parser syntax warnings in diagnostics`：parser 非持久 warning 与 SourceIndexer diagnostics。
- `ab9e1a6 Harden index store caching and batch writes`：CachedIndexStore 深拷贝、IndexedDB 同源 batch coalescing 与测试。

### 5.2 仍未提交的已跟踪修改

应继续保留并拆分提交：

- 版本与发布产物：`package.json`、`package-lock.json`、`manifest.json`、`src/core/version.ts`、`main.js`。
- runtime/settings 变更：`src/core/AtomRuntime.ts`、`src/core/runtime/DirtySourceTracker.ts`、`src/settings/SettingsTab.ts`。
- 文档与 evidence 更新：`README.md`、`CHANGELOG.md`、`docs/*`、`reports/current-line-evidence-index-2026-05-26.zh.md`。
- 对应测试更新：`tests/current-line-evidence-index.test.ts`、`tests/dirty-source-tracker.test.ts`。

注意：Git diff 多次提示 LF 将被 CRLF 替换，`core.autocrlf=true` 且缺少 `.gitattributes`。建议后续单独加 line-ending 策略，不要混进功能提交。

### 5.3 未跟踪但应保留候选

运行时拆分源码和测试：

- `src/core/runtime/ProjectionMaintenance.ts`
- `src/core/runtime/RuntimeDiagnostics.ts`
- `src/core/runtime/StartupReconciliation.ts`
- `tests/projection-maintenance.test.ts`
- `tests/runtime-diagnostics.test.ts`
- `tests/startup-reconciliation.test.ts`

这些文件已被 `npm test` 覆盖，建议进入 runtime hardening 提交。

M24 官网源码候选：

- `website/src/site-content.mjs`
- `website/src/site.css`
- `website/scripts/*.mjs`
- `website/public/assets/*`
- `tests/website-official.test.ts`
- `docs/goals/M24-official-website/*`

这些应单独提交；当前 `website:check` 已通过，提交时仍需保持官网与 runtime version discipline 分离。

发布/验收 evidence 候选：

- `reports/m24.*.zh.md`
- `reports/plugin-*-1.3.0-rc.19.*`
- 视需要保留 rc14-rc18 的连续证据。

### 5.4 应清理或忽略

- `.codegraph/`：已被根 `.gitignore` 覆盖，本机 cache 不应提交。
- `website/dist/`：已被 `dist/` ignore，不应提交；可由 `npm run website:build` 重建。
- `dist/` 下历史 zip 和 legacy source 包：ignored，本地可归档到 repo 外，避免人工误选。

### 5.5 需要确认

- `reports/website-official-home-*.png`：如果官网 smoke evidence 要可追溯，可以保留；否则应视为生成截图，放到 ignored artifacts 或外部归档。
- rc14-rc18 的 install/performance/acceptance JSON+MD：如果需要完整 release chain，保留；如果只需要 latest line，归档旧版本。
- `chartjs-plugin-annotation`：历史上有意安装但不导入。是否继续保留取决于后续是否计划恢复 annotation 插件。

## 6. 清理工作区方案

### Phase 0：备份与冻结

1. 保留当前分支 `codex/comprehensive-plugin-audit`。
2. 生成备份 patch：`git diff > ..\lifeos-plugin-2026-05-29-tracked.patch`。
3. 生成未跟踪清单：`git status --porcelain=v1 -uall > ..\lifeos-plugin-2026-05-29-status.txt`。
4. 对未跟踪但重要的 `website/`、`reports/` 可先复制到 repo 外临时归档目录。
5. 所有删除动作先执行 `git clean -ndX` / `git clean -nd` 预演，不直接清理。

### Phase 1：提交拆分建议

| Commit | 内容 |
| --- | --- |
| 已提交 `ui: remove dead view code and unused leftovers` | `8efe166`：app graph overview 残留、strict-unused、部分 dead helpers |
| 已提交 `parser: surface non-persistent syntax warnings` | `f432ac7`：parser warnings、SourceIndexer warnings、相关 tests |
| 已提交 `index: harden cached and IndexedDB stores` | `ab9e1a6`：runtime/index/cache tests |
| 已提交 `chore: ignore local codegraph cache` | `abe0414`：`.gitignore` |
| 待提交 `runtime: split diagnostics startup and projection maintenance` | `AtomRuntime` 拆分、新 runtime modules、dirty tracker/current-line tests |
| 待提交 `release: bump atom to 1.3.0-rc.19 and refresh evidence` | version files、main.js、CHANGELOG、rc19 reports、current-line evidence |
| 待提交 `website: add official site source` | website source/assets/scripts/tests/docs；当前 `website:check` 已通过 |
| 待提交 `docs: add current audit report phrases` | 本报告和 phrase 拆分目录 |

### Phase 2：删除/归档顺序

安全可删：

- `.codegraph/` 本机 cache 已被 ignore，可按需删除本地目录
- `website/dist/`，因为可重建且已 ignored

谨慎归档：

- ignored `dist/atom-*.zip` 历史包：移动到 repo 外 release archive，只保留当前 rc19 和少量必要历史包在本地。
- `reports/website-official-home-*.png`：确认是否要作为官网 smoke evidence 入库。
- rc14-rc18 repeated evidence：确认 release chain 需求后再删。

不建议删除：

- rc19 install/performance/acceptance evidence。
- M24 runtime split reports。
- 新 runtime modules 和对应 tests。

### Phase 3：回滚方案

- 回滚单个文件：`git restore -- <path>`，仅对明确属于本轮变更的 tracked 文件使用。
- 回滚未跟踪文件：先从备份目录恢复；未备份前不要 `git clean -fd`。
- 回滚整个审计分支：切回原分支 `codex/m24-official-website` 或 `codex/m23-product-readiness`，当前分支保留作参考。
- 回滚 release artifact：用 `dist/atom-1.3.0-rc.18.zip` 或已记录前一版本作为安装回退源，acceptance 报告显示 rc19 是从 rc18 升级。

## 7. 性能与发布风险

当前 rc19 evidence 显示性能裕度足够：

- 240 sample files synthetic parse/index：163.3ms / 1800ms。
- Projection rebuild：20.7ms / 1200ms。
- Common consumer queries：10.5ms / 1200ms。
- Prism tag/day aggregation：73.3ms / 900ms。
- UICore large list/rank render：10.2ms / 700ms。

发布体积：

- `main.js`：817015 bytes。
- `styles.css`：110019 bytes。
- `dist/atom-1.3.0-rc.19.zip`：409461 bytes。

风险判断：

- Runtime performance 当前不是瓶颈。
- CSS 和 UI 单文件规模是未来维护瓶颈。
- 官网 rc mismatch 已在当前工作区修复，但仍应在 website/docs 独立提交落地后再对外发布官网。
- Projection legacy mirror 是已登记兼容债，不能在没有 consumer audit / migration / rollback 证据前删除。

## 8. 后续优化路线图

### P0：先让工作区可提交、可发布

1. 将已通过 `website:check` 的官网 rc19 对齐变更拆成独立 website/docs 提交。
2. 保持 `.codegraph/` ignore 提交独立，不再让本机 cache 进入工作区噪音。
3. 明确 `reports/*.png` 和 rc14-rc18 evidence 的保留策略。
4. 继续拆分 runtime split、release evidence、官网、审计报告四类提交。

### P1：降低源码维护成本

1. 把 strict-unused 从一次性清理结果转为回归门禁。
2. 删除或复用 `IndexSnapshotManager.runtimeNotStartedDiagnostics()`。
3. 收敛 `AtomRuntime` 剩余 dirty flush / snapshot / projection orchestration 到 runtime 子模块。
4. 将 parser warnings / protocol / display/link extraction 拆成纯函数模块。
5. 为 telemetry keys 建常量或 typed event helper。

### P2：UI/UX 与官网建设

1. `PrismBuilderModal` 拆为 state、condition editor、facet inputs、preview renderer、persistence/update modules。
2. `styles.css` 按 ownership 拆成源文件并 build 到单个 Obsidian stylesheet。
3. 官网以当前 release line 动态读取版本/报告，减少手写 rc 字符串。
4. 官网 smoke 截图归档策略明确：要么 evidence 入库，要么生成后放 ignored artifact。

### P3：长期扩展能力

1. Internal `LifeOS*` symbol rename 规划成 SDK/API 迁移任务，而不是零散替换。
2. External app package contract 增加版本兼容矩阵和 examples。
3. Projection payload legacy mirror 退出按既有 policy 执行：consumer audit、runtime adapter/deprecation window、version/rebuild、fresh/upgrade/rollback、release signoff。
4. 增加 focused architecture checks：禁止 Core 引入 app-specific 业务词，禁止 UICore 引入 wallet/project/person/task 语义。

## 9. 最终判断

项目的核心架构方向是正确的，测试与发布证据体系强，rc19 runtime 本身没有在本轮审计中暴露功能失败。当前分支已经处理了 app graph 残留、strict-unused、parser warning 暴露、CachedIndexStore/IndexedDB hardening 和 `.codegraph/` ignore；剩余重点是把 runtime split、website、release evidence、审计报告继续拆成可审阅、可回滚的提交，再推进 parser/UI/runtime 的小切片优化。
