# 当前插件综合评估报告（atom 1.3.0-beta.10）

评估日期：2026-05-26
评估对象：`lifeos-plugin` / Obsidian 插件 `atom`
当前分支：`codex/prism-builder-v1`
最新提交：`f263099 Fix workflow scroll preservation`
评估方式：源码阅读、架构文档核对、现有报告复核、测试与审计命令复跑、发布包检查。

## 1. 执行摘要

当前插件已经进入“beta 后段、可安装验证、但尚未达到 final/生态稳定版”的阶段。它不再只是一个单功能 Obsidian 插件，而是一个以 Markdown 为事实源、IndexedDB 为可重建缓存、合约为语义边界、应用包为上层产品形态的本地语义运行时。

综合评分：**86 / 100**

| 维度 | 评分 | 判断 |
| --- | ---: | --- |
| 架构 | 86 | 分层清晰，运行时边界明确，仍存在少数大文件热点。 |
| 核心运行链路 | 89 | Markdown -> Parser -> Contract -> Store -> Projection -> Consumer -> View 链路完整，测试覆盖较强。 |
| UI / UX | 84 | 主要桌面与移动流程已有浏览器烟测，Prism Builder 与 Workflow Shell 明显成熟，但 UI 模态与 CSS 仍偏集中。 |
| 性能 | 86 | bundle、合成性能预算全部通过，增量索引和投影机制合理；缺少真实大库长期基准。 |
| 完成度 | 84 | 发布包、核心视图、内置应用、导出和兼容校验基本完整；版本纪律和 changelog 仍需修正。 |
| 拓展性 | 82 | API、应用包、合约、Prism 预设已成体系；外部脚本执行刻意收敛，生态能力尚未完全放开。 |
| 文档与证据 | 83 | 文档体系丰富，审计证据充分；证据文件分散，当前版本证据索引仍有少量滞后。 |

一句话结论：**这是一个已经具备真实产品骨架和可验证发布链路的插件平台，但当前最需要补的是版本一致性、证据归档、真实大库验证和热点模块继续拆分。**

## 2. 当前版本与发布状态

### 2.1 已确认的当前状态

- `package.json`：`1.3.0-beta.10`
- `manifest.json`：`1.3.0-beta.10`
- 发布包：`dist/atom-1.3.0-beta.10.zip`
- 插件入口构建物：`main.js`
- 样式构建物：`styles.css`
- 插件 manifest ID：`atom`
- 插件名称：`atom`
- `minAppVersion`：`1.5.0`
- `isDesktopOnly`：`false`

### 2.2 关键版本问题

发现一个需要在下个发布前修正的问题：

- `src/core/version.ts` 中的 `PLUGIN_VERSION` 仍为 `1.3.0-beta.9`
- `package.json`、`manifest.json`、发布包文件名均已是 `1.3.0-beta.10`
- `CHANGELOG.md` 当前只记录到 `1.3.0-beta.8`，缺少 `beta.9` 和 `beta.10`

这说明现有 release/package audit 已经能覆盖 manifest、package、zip 的一致性，但还没有覆盖“核心运行时代码中的版本常量”和 changelog 新鲜度。这个问题不一定影响插件运行，但会影响诊断、用户报告、发布可信度和后续溯源。

建议优先级：**P0，下一次打包前修复。**

## 3. 验证证据

本次复跑的验证命令均通过：

| 验证项 | 结果 | 关键数据 |
| --- | --- | --- |
| TypeScript 类型检查 | 通过 | `npm run typecheck` |
| 单元与集成测试 | 通过 | 41 suites / 234 tests / 0 fail |
| Bundle 预算 | 通过 | `main.js` 749.3 KiB / 850 KiB；`styles.css` 104.5 KiB / 130 KiB；zip 373.4 KiB / 450 KiB |
| 发布包审计 | 通过 | 10/10；发布包含必要文件，无明显 dev 材料 |
| 性能预算 | 通过 | 5/5；总耗时约 173.6ms |
| UI 浏览器烟测 | 通过 | 9/9；覆盖 Prism Builder、Workflow、Settings、App Graph、Finance 移动端等 |
| 应用导出 | 通过 | sourceFiles 25，objects 5，atoms 7，extensions 12，projections 12 |
| JS 兼容基线 | 通过 | 26/26 |
| 示例应用包校验 | 通过 | `examples/app-package/minimal/atom-app.json` |

现有报告也支持当前判断：

- `reports/plugin-ui-browser-smoke-2026-05-26.md`
- `reports/plugin-performance-budget-1.3.0-beta.10.md`
- `../reports/plugin-bundle-budget-1.3.0-beta.10.md`
- `../reports/plugin-release-package-1.3.0-beta.10.md`
- `reports/current-line-evidence-index-2026-05-26.zh.md`
- `reports/m19-beta-readiness-audit-2026-05-26.zh.md`
- `reports/m20-release-readiness-2026-05-26.md`
- `reports/m20.6-release-readiness-2026-05-26.zh.md`

需要注意：当前 line evidence 中部分 parity 证据仍指向 beta.9 历史报告；本次已复跑 beta.10 parity 并通过，但建议将 beta.10 的 parity 结果正式归档，避免证据链断点。

## 4. 核心理念与关键含义

插件的核心理念可以概括为：

1. **Markdown 是事实源。**
   用户的知识、记录、账单、事件、任务、项目等仍然保留在普通 Markdown 文件里，插件不把数据锁进不可读的私有数据库。

2. **IndexedDB 是可重建缓存。**
   索引用于查询、投影和 UI 性能，不是唯一真相。只要 Markdown 还在，索引可以重建。

3. **Atom 是底层物理记录，Contract 是语义解释。**
   `bill`、`event` 这类基础 atom 提供物理结构；钱包、人物、项目、任务、财务等业务含义由 contract/application contract 赋予。

4. **Core 只承载协议，App 拥有业务语义。**
   核心不应该把“某个领域应该如何解释”写死。应用包和合约拥有自己的视图、模板、动作、诊断和 Prism 预设。

5. **View 是观察层，不是事实写入层。**
   `atom-view`、Prism、query、script 等主要用于读取、汇总和呈现。写入要回到模板、动作或 Markdown 源。

6. **诊断是产品能力，不只是开发调试。**
   当前插件把 parser、contract、projection、dirty tracking、release package、UI smoke 等证据显式化，这对本地知识系统很重要，因为用户需要知道“为什么这个状态出现了”。

这套理念的关键意义在于：它把 Obsidian 从“文件阅读器 + 插件 UI”推进到“本地语义应用运行时”。这既是优势，也带来更高的工程纪律要求：版本、合约、缓存、UI 和证据链都必须被认真治理。

## 5. 总体架构评估

当前架构主链路如下：

```text
Markdown files
  -> ObsidianSourceAdapter
  -> SourceIndexer
  -> MarkdownParserRuntime
  -> ContractRegistry
  -> IndexStore (IndexedDB / memory fallback)
  -> ProjectionEngine
  -> LifeOSConsumers
  -> ViewRegistry / UICore / ViewKit / Prism / Script
```

### 5.1 分层现状

| 层 | 代表模块 | 评价 |
| --- | --- | --- |
| Obsidian shell | `src/main.ts` | 边界较好，主要负责插件生命周期、命令、视图注册和 Obsidian API 接入。 |
| Runtime | `src/core/AtomRuntime.ts` | 核心编排器，职责完整但仍偏大。已抽出 dirty/source snapshot/vault event/status 等辅助模块。 |
| Source adapter | `src/core/ObsidianSourceAdapter.ts` | 对 vault Markdown、缓存、frontmatter、事件做了清晰封装。 |
| Parser | `src/parser/markdown-parser.ts` | 支持对象、atom、links、tags、metadata、base atom 结构。功能强，但文件偏大。 |
| Contracts | `src/contracts/*` | 运行期扩展和业务语义边界清楚，fingerprint 驱动 reindex/hot-swap。 |
| Store | `src/store/*` | IndexedDB 优先，memory fallback，符合“缓存可重建”的理念。 |
| Projections | `src/projections/*` | 钱包、人物、项目、任务、财务、生活成本等投影已成体系。 |
| Consumers | `src/consumer/*` | 为视图提供领域查询层，减少 UI 直接理解 index 结构。 |
| Views/UI | `src/view/*` | atom-view、UICore、ViewKit、Prism、diagnostics 等能力丰富，但 UI 层仍是复杂度集中区。 |
| App packages | `src/apps/*` 与外部 `apps` | 内置应用和外部 manifest-first 包结构是平台化的关键。 |

### 5.2 架构优点

- 核心数据链路清晰，符合“源文件可读、缓存可重建、语义可扩展”的长期方向。
- Obsidian 接入层没有过度混入 parser/index/projection 逻辑。
- runtime 作为编排器虽然大，但职责边界基本可解释。
- contract、application contract、projection、consumer、view 的层次能支持未来应用扩展。
- 外部 app package 默认采用 manifest-first，不执行任意外部脚本，安全边界比较稳。
- Prism 定位为观察层，避免变成第二套写入 DSL。

### 5.3 架构风险

当前最大架构风险不是方向错误，而是复杂度热点正在变大：

| 文件 | 规模 | 风险 |
| --- | ---: | --- |
| `src/view/views/diagnostics.ts` | 1112 行 | 诊断视图承载过多 UI、数据和报告逻辑。 |
| `src/view/uicore.ts` | 998 行 | 虽已拆出部分模块，但 facade 仍偏重。 |
| `src/view/view-kit.ts` | 917 行 | 下层 UI helper 和 legacy wrapper 混杂风险较高。 |
| `src/plugin/prism-builder-modal.ts` | 870 行 | 交互状态复杂，滚动恢复、移动端 pane、条件构建都在一处。 |
| `src/apps/collections/finance/finance/views/finance-analysis.ts` | 781 行 | 领域视图复杂度较高，后续容易变成局部单体。 |
| `src/core/AtomRuntime.ts` | 694 行 | 仍是系统中最关键的编排热点。 |
| `src/parser/markdown-parser.ts` | 646 行 | 语法扩展和兼容性风险集中。 |
| `src/consumer/consumer-utils.ts` | 651 行 | 批处理、领域转换和性能辅助混在一起。 |

这些热点不是马上要重写的问题。当前更合适的策略是：每次新增功能时顺手按行为边界抽小模块，并用现有 smoke/perf/parity 验证保护，而不是做大规模重构。

## 6. 核心数据与运行时

### 6.1 数据模型

当前核心数据对象包括：

- source file：Markdown 文件、hash、frontmatter、索引元信息
- object：由文档或对象块解析出的实体
- atom：基础事实记录，例如 `bill`、`event`
- links/tags：跨对象和标签索引
- extensions：contract 解析出的业务属性
- projections：面向视图和 consumer 的聚合缓存
- diagnostics：parser、contract、projection、runtime 状态证据

这种模型合理，因为它保留了底层事实和上层语义的分离：

- atom 不需要知道自己一定属于钱包、人物或项目应用。
- contract 可以把同一类基础事实投射到不同业务解释。
- projection 可以在不改变源文件的前提下加速复杂视图。

### 6.2 Runtime 生命周期

`AtomRuntime` 负责：

- 初始化 store、indexer、projection engine、consumer、view registry
- 加载内置和外部 app packages
- 处理 Obsidian vault 文件事件
- 维护 dirty tracking、snapshot、status notification
- 触发重建、增量索引、projection refresh
- 维护 contract hot-swap 和 schema/parser fingerprint
- 提供 diagnostics 和 extension API

这是当前插件的“系统内核”。它的设计方向正确，但它也是后续稳定性的关键风险点。任何新增能力如果继续堆到 `AtomRuntime`，会让系统越来越难推理。已有的 `DirtySourceTracker`、`IndexSnapshotManager`、`VaultEventController`、`RuntimeStatusNotifier` 是正确拆分方向，建议继续沿这个方向分离。

### 6.3 索引与缓存

核心机制包括：

- content hash 跳过未变化文件
- parser/schema/contract fingerprint 驱动必要重建
- dirty projection 标记
- IndexedDB 优先，memory fallback
- Markdown 文件源事件驱动 reindex/delete/rename

这套机制对 Obsidian 插件很重要，因为 vault 规模和设备性能差异很大。当前合成性能测试显示预算余量充足，但真实大库下还需要验证：

- 5,000 到 20,000 Markdown 文件
- 高 tag/link 密度
- 高频编辑和 rename
- 移动端或低性能设备
- Chart.js 和复杂 view 同屏渲染

## 7. 合约、应用包与拓展性

### 7.1 Extension API 现状

当前 API 的稳定性分层比较成熟：

- stable readonly：consumer、store readonly、contract/app package 读取
- stable metadata registration：app package、app actions
- experimental registration：atom/object/contract/application contract/projection/view
- admin：rebuild index、diagnostics

这个分层是正确的。它既允许上层应用扩展，又避免过早承诺所有内部模型稳定。

### 7.2 外部应用包

外部 app package 的策略是 metadata-first：

- manifest 描述应用、模板、视图、资源、动作、Prism presets
- loader 校验 manifest、文件路径、action、preset 等
- 外部脚本文件目前更多作为声明材料，不作为任意可执行代码运行

优点：

- 安全边界清楚
- 可审计
- 可做静态验证
- 适合个人知识库和本地应用分发

限制：

- 生态能力没有完全开放到“第三方任意编程”
- 高级扩展仍需要进入插件源码或受控 API
- manifest/schema 版本纪律会越来越重要

当前选择是偏保守但正确的。这个插件处理的是用户本地知识和个人数据，不应该轻易引入不透明的外部执行面。

### 7.3 Prism

Prism 的定位清楚：它是观察层，介于 `atom-view` 和 `atom-script` 之间。

当前 V1 能力包括：

- atom source
- scope
- tag/link facets
- filters/conditions
- count/sum/avg
- list/timeline/heatmap/rank/doughnut/line visuals
- evidence modes
- app-owned presets

Prism 的价值在于给非脚本用户一个可组合的查询和可视化层，同时避免让用户直接写 JS。Prism Builder 当前通过 smoke 测试覆盖了滚动恢复、groupBy rerender、移动 pane 等关键交互，说明最近修复方向有效。

风险在于 Builder modal 文件较大，状态逻辑复杂。建议后续拆分为：

- spec state reducer
- filter editor
- visual config editor
- evidence panel
- preview renderer
- scroll/pane state controller

## 8. UI 与交互完成度

### 8.1 UI 架构

UI 主要由这些层组成：

- `ViewRegistry`：注册和渲染 `atom-view`
- `UICore`：面向应用视图的高层 UI facade
- `ViewKit`：较底层 DOM helper、legacy wrapper 和通用控件
- `ChartAdapter` / Chart.js：宏观图表
- DOM/CSS micro UI：列表、rank、record、filter、roster、source open 等
- Plugin shell modals：Template Workflow、Prism Builder、Settings、App Graph 等

整体判断：UI 已经从“功能能跑”进入“可测试、可验证、可维护”的阶段，但仍没有完全达到长期稳定 UI 框架的程度。

### 8.2 已验证的 UI 流程

浏览器烟测 9/9 通过，覆盖：

- Prism Builder primary controls
- Prism Builder groupBy rerender scroll preservation
- Prism Builder mobile pane
- Workflow desktop layout
- Workflow scroll preservation
- Workflow mobile pane
- App graph mobile search/inspector
- Settings mobile tabs/health strip
- Finance mobile tabs

这说明当前最容易出问题的交互，包括移动端 pane、滚动保留、设置页和财务 tab，已经有真实浏览器级证据。

### 8.3 UI 风险

- `styles.css` 为单文件，约 104.5 KiB，在预算内但维护压力不低。
- CSS ownership 文档已经定义分层，但执行上仍需要持续守住前缀和职责边界。
- `diagnostics.ts`、`uicore.ts`、`view-kit.ts`、`prism-builder-modal.ts` 仍是 UI 复杂度集中点。
- 烟测覆盖的是关键路径，不是全部应用视图的完整行为矩阵。
- Obsidian DOM 环境与浏览器 fixture 存在差异，最终仍需要真实 Obsidian 安装验收。

### 8.4 UI 评价

当前 UI 的最大进步在于：它已经具备“可验收的产品界面”，不是只靠人工主观判断。
当前 UI 的最大短板在于：组件系统还没有完全模块化，复杂 modal 和诊断视图仍需要小步拆分。

## 9. 性能评估

### 9.1 Bundle 预算

当前 bundle 预算全部通过：

| 文件 | 当前大小 | 上限 | 使用率 |
| --- | ---: | ---: | ---: |
| `main.js` | 749.3 KiB | 850 KiB | 88.15% |
| `styles.css` | 104.5 KiB | 130 KiB | 80.37% |
| `dist/atom-1.3.0-beta.10.zip` | 373.4 KiB | 450 KiB | 82.97% |

结论：发布体积仍在可控范围内，但 `main.js` 已接近 90% 预算。后续新增 Chart、UI、app collection 或 schema 逻辑时需要继续跑预算审计。

### 9.2 Runtime 性能预算

当前合成性能预算通过：

| 项 | 当前 | 上限 |
| --- | ---: | ---: |
| synthetic vault parse/index | 79.9ms | 1800ms |
| projection rebuild | 19.5ms | 1200ms |
| common consumer queries | 12.5ms | 1200ms |
| Prism tag/day aggregation | 56.2ms | 900ms |
| UICore large list/rank render | 5.5ms | 700ms |

结论：在当前合成数据规模下性能余量非常充足。

### 9.3 性能风险

性能测试需要补上真实大库维度。当前 240 文件级别的合成测试能证明算法没有明显退化，但不能充分证明：

- 大 vault 首次索引耗时
- 长期编辑下 dirty queue 行为
- 大量 tags/links 的 facet 查询
- 多 app projection 同时刷新的 UI 体感
- Obsidian 移动端上的实际体验

建议建立 M21/M22 级性能验收：

- 1k / 5k / 20k Markdown 文件三档 fixture
- 高频修改和 rename 场景
- 冷启动、热启动、重建、单文件编辑、Prism 查询、打开 dashboard 的端到端耗时
- 内存峰值和 IndexedDB 大小

## 10. 测试与质量体系

当前测试体系明显优于一般 beta 插件：

- 41 个测试套件
- 234 个测试用例
- typecheck 通过
- release package audit
- bundle budget audit
- performance budget audit
- UI browser smoke
- app export
- parity check
- app package schema validation

覆盖方向包括：

- parser / contract / hot-swap
- dirty tracking / runtime status / snapshot
- app actions / package graph / schema
- external loader
- Prism spec / executor / builder / view
- query / script / trust model
- UICore split
- finance UI
- release / bundle / perf guardrail

最值得肯定的是：当前测试不只验证函数，还验证发布包、性能预算和 UI 行为。这使得插件具备继续演进的工程基础。

仍需补的测试：

- core version 与 package/manifest 一致性
- changelog 当前版本存在性
- beta.10 parity 报告正式落盘
- 大 vault 性能基准
- 真实 Obsidian 安装 smoke checklist
- 更多 app view 的移动端交互矩阵

## 11. 完成度评估

### 11.1 已基本完成

- Markdown parser 与 base atoms
- IndexedDB/memory store
- runtime lifecycle
- dirty tracking 和 snapshot
- contract registry 与 hot-swap
- application contract / app package registry
- 内置 app collections
- projections
- consumers
- `atom-view`
- Prism V1
- Prism Builder
- Template Workflow
- settings / app graph / diagnostics
- release zip package
- performance/bundle/release/UI smoke 审计

### 11.2 仍未到 final 的原因

当前不建议称为 final/stable，原因不是主链路缺失，而是稳定版需要更高的证据和纪律：

- 版本常量和 changelog 不一致
- 真实大库验收不足
- UI 复杂热点仍偏大
- external extension API 仍包含 experimental 区域
- atom-script 是 trusted-local guardrail，不是强 sandbox
- 当前证据分散在 `reports` 与 `../reports`，需要一份收敛的 release evidence index

### 11.3 建议定位

建议当前定位为：

> `1.3.0-beta.10` 是可安装、可演示、可验收的 beta 版本，适合进入真实 vault 小范围试用；不建议作为最终稳定版对外承诺 API 和生态兼容性。

## 12. 安全与信任模型

当前 `atom-script` 的信任模型是 trusted-local，而不是安全沙箱。

已有 guardrail：

- 阻止 `import`
- 阻止 `require`
- 阻止 `eval`
- 阻止 `Function`
- 阻止 `fetch`
- 阻止 `XMLHttpRequest`
- 阻止 `sendBeacon`
- 限制脚本大小
- 限制运行超时
- 不暴露 raw app/store/registration APIs

这是合理的产品选择，但文案和文档必须保持诚实：它降低误用风险，不等于可以运行不可信代码。

建议：

- 所有 UI 和文档继续使用 trusted-local 口径
- 不要把 `atom-script` 描述为 sandbox
- 外部 app package 继续优先 manifest-first
- 若未来要开放执行型扩展，必须单独做权限、签名、审计和用户确认设计

## 13. 文档与知识体系

当前文档覆盖面很广：

- architecture
- concepts/atoms
- concepts/prism
- extension API
- script trust model
- UI CSS ownership
- release readiness
- beta readiness
- evidence index
- app package examples

文档体系已经支撑了平台型插件的复杂度。主要问题是文档和报告数量多，信息分散，用户或开发者要判断“当前最新状态”时需要跨多个文件。

建议：

- 建立单一“current release evidence index”
- 每次 beta 发布时自动更新：
  - version
  - changelog entry
  - zip hash
  - typecheck/test result
  - bundle/perf/release audit
  - UI smoke
  - parity
  - known issues
- 将历史 M18/M19/M20 报告归入 archive 或历史章节，避免和当前判断混淆

## 14. 主要风险清单

| 优先级 | 风险 | 影响 | 建议 |
| --- | --- | --- | --- |
| P0 | `src/core/version.ts` 仍为 beta.9 | 诊断和发布溯源不可信 | 改为 beta.10，并加入版本一致性测试 |
| P0 | `CHANGELOG.md` 缺 beta.9/beta.10 | 发布说明断档 | 补齐 changelog，并加入 release audit |
| P1 | beta.10 parity 结果未正式归档 | 当前证据链不完整 | 生成并纳入 current evidence index |
| P1 | 大文件热点 | 后续修改回归风险上升 | 按行为边界小步拆分 |
| P1 | 大 vault 性能证据不足 | 真实用户规模不确定 | 建立 1k/5k/20k benchmark |
| P1 | UI smoke 覆盖仍有限 | 某些 app view 回归难发现 | 扩展移动端和关键 view smoke |
| P2 | external API experimental 面较大 | 第三方生态稳定性不足 | 明确 API promotion 流程 |
| P2 | CSS 单文件维护压力 | 样式冲突和回归风险 | 继续执行 CSS ownership，必要时构建分段生成 |
| P2 | trusted-local 容易被误解 | 安全预期错误 | 文档和 UI 文案保持准确 |

## 15. 下一阶段路线建议

### P0：下一次发布前必须处理

1. 修正 `src/core/version.ts` 为 `1.3.0-beta.10` 或下一个目标版本。
2. 补齐 `CHANGELOG.md` 的 `1.3.0-beta.9` 和 `1.3.0-beta.10` 条目。
3. 给 release audit 增加：
   - core version 一致性检查
   - changelog 当前版本检查
4. 正式落盘 beta.10 parity 报告，并更新 current evidence index。
5. 做一次真实 Obsidian 安装验收，覆盖：
   - 安装 zip
   - 启动
   - rebuild
   - 打开核心 view
   - Prism Builder
   - Template Workflow
   - settings/app graph/diagnostics

### P1：进入 final candidate 前

1. 建立大 vault benchmark。
2. 拆分 `diagnostics.ts`：
   - data collector
   - summary cards
   - package/release panel
   - projection/index panel
   - UI smoke/perf panel
3. 拆分 `prism-builder-modal.ts`：
   - state reducer
   - filter editor
   - visual editor
   - preview/evidence renderer
4. 继续收敛 `uicore.ts` 和 `view-kit.ts` 的边界。
5. 扩展 UI browser smoke 到更多 app view。
6. 建立 API stability matrix，明确哪些 experimental API 可进入 stable。

### P2：生态化阶段

1. 制作 2 到 3 个高质量外部 app package 示例。
2. 提供 app package migration guide。
3. 建立 contract/schema 版本升级策略。
4. 增加外部包诊断视图，帮助用户理解 app package 为什么没有加载。
5. 如果要开放执行型扩展，先设计权限和审计模型，不复用当前 trusted-local script 作为安全边界。

## 16. 最终判断

当前插件已经具备明确架构、稳定主链路、可验证 UI、可审计发布包和较强测试体系。它的核心价值不是某个单独视图，而是形成了一个本地 Markdown 语义应用平台：

- 用 Markdown 保存长期事实
- 用索引和投影提供速度
- 用 contract 管理语义
- 用 app package 组织产品能力
- 用 Prism 提供无代码观察层
- 用 diagnostics 和 evidence 保持可解释性

这条路线是有长期价值的。当前不需要推倒重来，也不需要大规模重构。最有效的下一步是修正发布纪律问题、补齐真实安装和大库证据、然后围绕几个热点模块继续做小步拆分。

发布建议：

- **可以作为 beta.10 继续小范围安装试用。**
- **不建议直接标记 final/stable。**
- **完成 P0 后，可以进入 final candidate 准备阶段。**
