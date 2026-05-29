# atom 插件综合源码与架构评估报告

日期：2026-05-28
对象：`lifeos-plugin` 当前源码线，插件版本 `1.3.0-rc.13`
性质：源码、文档、配置、示例、测试与发布证据的综合评估；不是最终商业发布签发报告。

## 1. 评估范围与证据

本次阅读覆盖了插件主目录、源码、文档、测试、示例包、官网源码和已有 release evidence。重点文件与目录包括：

- 入口与打包：`package.json`、`manifest.json`、`tsconfig.json`、`esbuild.config.mjs`、`src/main.ts`
- 核心运行时：`src/core/AtomRuntime.ts`、`src/core/runtime/*`
- 数据层：`src/source/*`、`src/index/*`、`src/indexer/IndexQueue.ts`
- 解析层：`src/parser/*`
- 契约与应用包：`src/contracts/*`、`src/apps/*`、`src/apps/external-loader.ts`、`schemas/atom-app-package.schema.json`
- 投影与消费层：`src/projection/*`、`src/consumer/*`
- 查询、Prism、Graph、Script：`src/query/*`、`src/prism/*`、`src/graph/*`、`src/script/*`
- 视图层：`src/view/*`、`src/view/views/*`、`styles.css`
- 插件集成面：`src/plugin/*`、`src/settings/*`
- 文档：`README.md`、`docs/index.md`、`docs/architecture/*`、`docs/concepts/*`、`docs/developer-guide.md`、`docs/extension-api.md`、`docs/app-development-manual.md`、`docs/user-guide.md`、`docs/query-dsl-spec.md`、`docs/script-trust-model.md`
- 目标与证据：`docs/goals/M18-current-state-audit/*`、`docs/goals/M24-official-website/*`、`reports/*`
- 示例与官网：`examples/app-package/minimal/*`、`website/*`

本次复核执行或复核的门禁：

- `npm run typecheck`：通过
- `npm test`：通过，`362` tests / `71` suites
- `npm run website:check`：通过，`16` pages / `6` 脱敏样例 screenshots / plugin `1.3.0-rc.13`
- `npm run website:smoke`：通过，`122/122` checks
- `npm run validate:app-package -- examples/app-package/minimal`：通过
- `reports/plugin-release-package-1.3.0-rc.13.md`：`13/13 pass`
- `../reports/plugin-bundle-budget-1.3.0-rc.13.md`：`2/3 pass, 1 warn, 0 fail`
- `reports/plugin-performance-budget-1.3.0-rc.13.md`：`5/5 pass`
- `reports/m23.1-real-vault-acceptance-2026-05-28.zh.md`：`9/9 pass`
- `reports/plugin-ui-browser-smoke-2026-05-28.md`：`9/9 pass`

版本事实：

- Runtime：`1.3.0-rc.13`
- Parser：`PARSER_VERSION = 1.0.2`
- Index schema：`INDEX_SCHEMA_VERSION = 4`
- Prism schema：`prism@1`
- 主要 projection versions：`walletSummary@10`、`personSummary@8`、`projectSummary@12`、`taskSummary@7`、`financeDailySummary@7`、`financeCategorySummary@3`、`livingCostSummary@7`
- 当前 release zip：`dist/atom-1.3.0-rc.13.zip`

## 2. 总体结论

`atom` 当前不是一个普通 Obsidian 视图插件，而是一个本地优先的 Markdown 语义运行时：它把 Markdown 文件作为唯一事实源，把可重建的 IndexedDB 作为缓存，把 app-owned contract 作为语义边界，把 Prism、Query、Script、Graph 与 ViewKit/UICore 作为读取和展示层。

整体设计方向是健康且一致的。项目已经形成了比较完整的分层：Obsidian 插件壳、运行时生命周期、索引缓存、解析器、契约系统、投影、消费者、视图、诊断、外部应用包和官网/发布证据链。当前工程成熟度高于一般个人插件，接近“可被外部开发者基于其上构建应用”的 runtime 平台。

主要短板不在基础能力缺失，而在规模化后的复杂度控制：`AtomRuntime`、`PrismBuilderModal`、`UICore/ViewKit`、诊断与应用图谱仍是维护热点；解析规则严格但用户反馈路径仍可更强；文档有少量版本漂移；bundle 接近预算上限；`atom-script` 必须继续作为 trusted-local 工具而不能被包装成安全沙箱。

如果目标是继续做成正式产品和官网，下一阶段应优先做三件事：

- 收敛用户叙事：从“很多功能”收束成“Markdown 事实源 + atom 语义缓存 + Prism 透镜 + app ecosystem”。
- 降低核心复杂度：继续拆分运行时、Builder、UICore 和诊断面，保持核心只做协议与调度。
- 加强可解释与文档一致性：把严格语法、视图行为、扩展 API 稳定级别、trusted-local 边界写成官网和开发者文档的硬边界。

## 3. 产品定位、理念与边界

### 3.1 产品定位

当前插件的准确定位是：

> 面向 Obsidian/Markdown 知识库的本地语义索引与视图运行时。

它解决的不是“替代 Markdown”或“把笔记搬进数据库”，而是让 Markdown 中的账单、事件、对象、链接、标签、日期、项目、人、钱包等事实，可以被稳定索引、查询、投影和可视化。

适合的使用场景：

- 个人财务、钱包、生活成本、项目、人物、任务、事件的本地管理
- 基于 Markdown 的长期个人系统、LifeOS 类知识库
- 需要本地可重建索引和透明诊断的 Obsidian 用户
- 需要在插件上层开发 app package、视图、模板、Prism preset 的高级用户或开发者

不应过度宣称的边界：

- 不是云同步服务
- 不是强安全代码沙箱
- 不是自动 AI 抽取系统
- 不是通用 BI 平台
- 不是隐藏事实源的数据库应用
- 当前仍是 RC 线，不应在官网声称 final 已发布

### 3.2 设计理念

项目的核心理念很清晰：

- Markdown 是事实源，IndexedDB 是可丢弃、可重建缓存。
- Core 只做通用协议、生命周期、索引、查询、投影与运行时边界；业务含义尽量归属 app/contract。
- View 读数据，不写索引；所有事实变化应回到 Markdown。
- 语义必须可解释，尤其是 link role、object identity、protocol token、projection payload、Prism trace。
- 扩展能力优先采用 metadata-first：外部 app package 可以声明资源、视图、模板、docs、contracts、semanticDefinitions，但默认不执行外部脚本。

这套理念是本项目最有价值的部分。它让插件既可以给普通用户提供内置 app，又能在不牺牲源文件可迁移性的前提下，向开发者开放上层生态。

## 4. 架构总览

当前架构可以概括为：

```text
Obsidian Markdown Vault
  -> ObsidianSourceAdapter
  -> MarkdownParserRuntime
  -> AtomRecord / ObjectRecord / Link / Tag
  -> ContractRegistry / ApplicationContractRegistry
  -> ExtensionRecord
  -> IndexStore / CachedIndexStore / Snapshot
  -> ProjectionEngine / ProjectionRecord
  -> Consumers / Query / Graph / Prism
  -> ViewRegistry / UICore / Code Block Processors
  -> Obsidian panes, markdown code blocks, diagnostics, app map
```

横向注入面：

```text
Built-in apps + external app packages
  -> app manifests
  -> contracts
  -> semantic definitions
  -> projection metadata
  -> templates/actions/resources/docs
  -> Prism presets
  -> diagnostics and app graph
```

### 4.1 Obsidian 插件壳

`src/main.ts` 是典型 Obsidian plugin shell，但职责相当完整：

- 加载和保存设置
- 创建 `AtomRuntime`
- 注册 workspace view、commands、code block processors、settings tab、status bar
- 在 layout ready 后启动 runtime
- 暴露 `getAPI()`
- 加载外部应用包
- 执行 app actions 和 contract template 插入

这个入口保持得相对干净，主要复杂度已经下沉到 runtime、modal、processor 和 app action helpers。

### 4.2 Runtime 生命周期

`src/core/AtomRuntime.ts` 是全局编排中心。它创建并连接：

- `ObsidianSourceAdapter`
- `IndexStore` / `CachedIndexStore`
- `IndexSnapshotManager`
- `SourceIndexer`
- `ProjectionEngine`
- `LifeOSConsumers`
- `ViewRegistry`
- `ContractRegistry`
- `ApplicationContractRegistry`
- `AppPackageRegistry`
- `AtomTypeRegistry` / `ObjectTypeRegistry`
- `VaultEventController`
- dirty tracker、status notifier、projection maintenance、background scan

启动时会检查 schema/parser/contract/projection fingerprint 和 source files 状态，决定全量重建、快照恢复、dirty recovery 或增量扫描。停止时会清理 vault events、projection maintenance timer、status listener 和 store。

评估：这是合理的中心编排点，但文件仍偏重。M18 后已经拆出 runtime 子模块，后续应继续把 projection maintenance、startup reconciliation、diagnostics assembly、registry bootstrap 拆成更小的 coordinator。

### 4.3 Source、Index 与 Snapshot

`ObsidianSourceAdapter` 负责列出 Markdown、读取 frontmatter/cache/listItems、跳过 `.obsidian`、处理 create/modify/delete/rename。这个边界正确，因为它把 Obsidian API 依赖隔离在 source 层。

`SourceIndexer` 负责 full rebuild、增量 scan、delete/reindex、parser snapshot、contract application、projection dirty marking、meta 写入。`IndexQueue` 提供批处理与并发节制。

存储层有两套实现：

- `IndexedDbIndexStore`：正式 IndexedDB 后端，带 object stores 和 indexes
- `MemoryIndexStore`：测试和 fallback 后端

`CachedIndexStore` 用 generation cache 包装读取查询，写入时失效。当前 clone 策略对数组做递归 clone，但普通对象是浅 clone，嵌套 payload 被调用方误改时有缓存污染风险。现阶段风险不高，但应作为后续 hardening 项处理。

`IndexSnapshotManager` 把 snapshot manifest 放在 `.obsidian/plugins/atom/.atom/index-snapshots/` 下，并支持兼容旧位置。这个设计符合“缓存可重建、插件私有数据不进入用户 Markdown”的原则。

### 4.4 Parser 与语义事实层

`MarkdownParserRuntime` 解析两类基础 atom：

- `bill`
- `event`

并解析 object、links、tags、roles、frontmatter atoms、list tree atoms、source labels、protocol child lines。它还支持 registry-based custom atom/object extension。

解析器的能力很强，但规则严格：

- bill 依赖 `#记账`、money signal、`BILL` 等协议信号，并需要有效数值向量
- event 只接受特定数值子行模式；focus/emotion 等组合语义不能随意拆行
- wallet link、source link、ordinary object link 的 role 由位置和协议决定

优点：事实层稳定，输出可测试，便于 projection 与 Prism 复用。
风险：用户写法稍偏离模板时，可能被忽略或降级，需要更强的 diagnostics 和 quick-fix 文档。

M22 系列已经在做 parser-owned residual、protocol token owner、semantic object registry、provenance trace，这说明团队已经意识到 parser 不能长期承载业务语义。方向正确。

### 4.5 Contracts、Application Contracts 与 App Packages

`ContractRegistry` 把 atom/object 转换成 `ExtensionRecord`，并在 contract 抛错时生成 `contract_error` extension。这是稳妥的容错策略。

`ApplicationContractRegistry` 是上层 app 语义的核心：

- templates
- resources
- semanticDefinitions
- projection fields
- projection maintenance
- relations
- diagnostics
- validation
- docs readiness
- conflict/preflight

`AppPackageRegistry` 管理 built-in app packages、external packages、actions、presets、relation graph、semantic preflight。外部 loader 会递归读取 app package manifest，做 safe path、schema-ish validation 和 semantic conflict preflight，但不执行外部脚本。

评估：这是当前插件从“功能集合”升级为“平台”的关键能力。metadata-first 的外部包设计安全且适合 RC 阶段。短板是开发者上手成本高，schema 与 manual 需要更强的“最小可运行包 -> 有 contract 的包 -> 有 view/preset 的包”阶梯。

### 4.6 Projection 与 Consumer

`ProjectionEngine` 按 namespace 重建 projection，支持 objectType scoped projections 和 dirty namespaces。built-in projections 覆盖 wallet/person/project/task/finance/living-cost。

M22.39 后 projection payload 写入 `projection-payload@2` envelope，并保留 flattened legacy mirror。公共 API 仍兼容旧 flattened 读取，同时新增 owner-owned payload 读取面。

评估：

- 这是正确的兼容迁移策略。
- 当前 mirror 不能急删，已有报告显示 object summaries 仍有 mirror-only compatibility debt。
- 后续应该明确 deprecation policy 和第三方 app 的 projection payload ownership 指南。

Consumers 层把底层事实组装成视图数据集，例如 wallet collection/profile、project/person/task/profile、finance/living-cost/activity/object 查询。它们负责业务查询形状，避免 View 直接理解 store 结构。这个分层合理。

### 4.7 Query、Prism、Graph 与 Script

`atom-query` 提供 Markdown code block 查询 DSL。当前执行语义已和 Prism/Script 共享 `semantic-operators`，支持日期当天比较、空值、数值、path 等一致逻辑。文档中 `docs/query-dsl-spec.md` 仍落后于实现，需要补上 `isEmpty/isNotEmpty` 和 projection payload 兼容说明。

Prism 是当前最强的产品差异化能力：

- 声明式 `prism@1`
- atoms source
- all/current-file/linked-to-current/linked-to-target/linked-to-supertag scopes
- tag/link facets
- filters/conditions/sort/limit
- count/sum/average
- list/timeline/heatmap/rank/doughnut/line visual
- evidence trace 和 record-level explanation
- app-owned preset 与 user preset
- Builder UI 支持 Obsidian-like tag/link input、typed condition、semantic summary、conflict visibility

Graph Query 是只读 runtime，支持 app-owned relation provider，并通过 trusted script facade 暴露。设计上保持 Prism V1 direct-link scope 不变，这是很重要的边界控制。

`atom-script` 是 trusted-local convenience layer，不是安全沙箱。它阻止 import/require/eval/Function/fetch/XHR/sendBeacon，并有长度和超时限制，但基于 regex/precheck 的机制不能被当成强隔离。文档已经明确这一点，官网也必须明确。

### 4.8 ViewRegistry、UICore 与 UI

`ViewRegistry` 负责注册 `atom-view` 渲染器，`ViewKit` 提供 DOM utilities，`UICore` 提供较高层的 UI primitives，包括 display parts、timeline、tables、object cards、rank、bars、lists、calendar heatmap、charts、debug trace 等。

M18/M19 已经把 calendar/chart/list 等拆出去，但 `src/view/uicore.ts` 和 `src/view/view-kit.ts` 仍是维护热点。`ViewKit` 中存在部分历史注释/旧代码痕迹，短期不影响测试，但对新贡献者阅读体验不佳。

UI 侧已有 browser smoke、mobile overflow、Prism Builder scroll、workflow shell scroll、settings/app graph/finance smoke。这个测试意识很强，是项目优势。

### 4.9 Built-in Apps

内置 app 覆盖：

- wallet
- finance
- finance-suite
- living-cost
- person
- project
- task
- events

这些 app 不只是视图，它们同时提供 contract、templates、views、docs、resources、semantic definitions、projection fields、actions 或 presets。整体更像上层应用集合，而不是简单页面。

风险是命名历史上仍有 LifeOS/atom 混用，文档和官网需要统一品牌语言：Core 叫 `atom`，上层用 app package/application contracts，不要让用户误以为必须采用某个 LifeOS 文件夹结构。

### 4.10 Tooling、发布与证据链

当前 tooling 非常扎实：

- TypeScript strict
- esbuild bundle
- deterministic tests with fake-indexeddb
- app package validator
- bundle budget
- performance budget
- release package audit
- install simulation
- acceptance vault install
- real vault acceptance
- UI browser smoke
- website check/smoke
- semantic boundary audit

这套证据链是项目的强项，也应该成为官网 Trust/Release 页面的一部分。

## 5. 数据流与运行模式

### 5.1 索引数据流

```text
Vault markdown files
  -> list/read through ObsidianSourceAdapter
  -> parse frontmatter/list tree/cache metadata
  -> produce source snapshot
  -> parse atoms, objects, links, tags
  -> apply contracts into extensions
  -> replace file index in store
  -> mark projections dirty
  -> rebuild/refresh projections
  -> consumers/query/prism read from store
```

关键原则：

- Markdown 是源，索引可清除重建。
- `.obsidian` 和插件私有目录不参与用户事实索引。
- delete/rename 会更新 source file state 并刷新 projection。
- schema/parser/contract/projection fingerprint 变化会触发 rebuild 或 dirty recovery。

### 5.2 视图渲染流

```text
Markdown code block
  -> code block processor
  -> ensureFresh()
  -> parse view/query/script/prism block
  -> read consumers/store/prism/script context
  -> render through UICore/ViewKit
  -> optional source open / diagnostics / edit Prism
```

视图设计正确地保持只读。创建或修改事实通过 command/action/template 回写 Markdown，而不是让 view 直接改 IndexedDB。

### 5.3 外部应用包加载流

```text
<plugin-dir>/apps
  -> find atom-app manifest
  -> validate id/title/version/resources/scripts/docs/templates
  -> safe relative path checks
  -> semantic preflight
  -> register metadata into AppPackageRegistry
```

目前外部包脚本是声明性元数据，不会执行。这是 RC 阶段安全选择。后续如果开放执行，需要独立信任模型、签名策略、权限提示和版本门禁。

## 6. 扩展机制评估

当前扩展机制分成四层：

| 层级 | 能力 | 稳定性判断 |
| --- | --- | --- |
| Readonly API | consumers、store query、contracts/appPackages read methods | 相对稳定，适合公开 |
| Metadata registration | `registerAppPackage`、`registerAppActions` | 稳定方向正确 |
| Experimental registration | atom/object/contract/applicationContract/projection/view | 能力强，但需要更清晰版本策略 |
| Admin/runtime | rebuild、diagnostics | 适合高级/内部使用 |

建议：

- 官网公开文档只承诺 readonly + metadata-first app package。
- registry 类注册保持 experimental 标签，避免第三方过早绑定未稳定内部结构。
- schema 文档应配合最小示例、错误示例和 compatibility policy。
- Projection payload owner-owned 读取面应成为新文档默认推荐；legacy flattened 只作为兼容说明。

## 7. 工程质量评估

| 维度 | 结论 | 说明 |
| --- | --- | --- |
| 架构一致性 | 强 | Markdown source of truth、rebuildable cache、app-owned semantics 贯穿源码和文档 |
| 模块边界 | 较强 | Source/Parser/Contract/Store/Projection/Consumer/View 分层清楚，但 runtime/UI/Builder 有热点 |
| 测试成熟度 | 强 | 单元、集成、UI smoke、release、performance、website、validator 门禁覆盖广 |
| 可维护性 | 中上 | 复杂模块仍需继续拆；文档和报告数量多，导航成本高 |
| 可扩展性 | 强 | app package、contracts、semantic definitions、views、Prism presets、readonly API 形成生态基础 |
| 兼容性策略 | 强 | parser/index/projection/prism version discipline 清晰，projection payload 迁移谨慎 |
| 性能 | 中上 | 预算门禁通过，但 main bundle 已进入 warning 区间 |
| 安全与隐私 | 中上 | 本地优先、外部包不执行脚本；atom-script 只能视为 trusted-local |
| 用户体验 | 中上 | Prism Builder/workflow shell 已大量打磨；严格语法和诊断可继续降低门槛 |
| 文档 | 中上 | 覆盖广，但版本和命令有漂移，官网叙事仍需重构 |

## 8. 主要优势

1. 架构理念清楚
   “Markdown 事实源 + IndexedDB 可重建缓存 + app-owned semantics”是正确且有辨识度的基础。

2. 扩展系统有平台潜力
   app package、application contract、semanticDefinitions、projection fields、Prism presets、actions、templates、resources/docs 已经具备上层生态雏形。

3. Prism 是真实差异化
   它不是简单查询表格，而是面向链接、标签、对象范围和可解释证据的语义透镜。

4. 发布证据链成熟
   release package、bundle budget、performance、install、acceptance vault、real vault、UI smoke、website smoke 都有可追溯报告。

5. 兼容迁移纪律好
   parser/index/projection/Prism schema 的变更纪律明确，projection payload v2 采用兼容镜像而不是静默破坏。

6. 本地隐私边界天然强
   数据留在 Obsidian vault 和本地 IndexedDB；这对官网和用户信任非常重要。

## 9. 主要问题与风险

### P1：核心复杂度热点仍明显

`AtomRuntime`、`PrismBuilderModal`、`UICore/ViewKit`、diagnostics/app graph 是当前维护热点。它们不是错误设计，但已经到了需要持续小步拆分的规模。

建议：

- `AtomRuntime` 继续拆启动决策、registry bootstrap、projection maintenance、diagnostics assembly。
- `PrismBuilderModal` 拆 state machine、field catalog adapter、token input、preview renderer、condition editor。
- `UICore` 保持 facade，但内部 primitive 继续分文件，减少跨模块隐式依赖。
- `ViewKit` 清理历史注释和兼容残片。

### P1：严格 Markdown 语法需要更强用户反馈

bill/event 解析规则严格，模板写错可能导致记录被忽略、降级或缺少 emotion/focus。对于个人系统，这是可接受的；对于官网推广，需要在 quickstart 和 diagnostics 中明确。

建议：

- 为常见错误提供 diagnostics：无效账单、孤立 numeric child、多行 event value、缺少协议行、链接 role 冲突。
- Quickstart 使用唯一推荐模板，不展示过多历史写法。
- Prism/Profile trace 中继续暴露 parser provenance，但普通视图默认保持简洁。

### P1：文档漂移

发现的漂移点：

- `docs/user-guide.md` 仍出现较旧版本线表述。
- `docs/query-dsl-spec.md` 未完全覆盖 `isEmpty/isNotEmpty` 等当前共享语义。
- README/文档列出的命令与 `src/plugin/commands.ts` 当前命令集有细微不一致，例如 reindex/export 类命令描述需要复核。
- `docs/app-development-manual.md` 中部分测试数量和旧品牌语境已经落后。

建议把文档分成：

- 官网用户文档：只写稳定使用面
- 开发者文档：写扩展 API 稳定级别
- Maintainer docs：保留报告、goal、release evidence

### P1：bundle 已接近预算上限

rc13 bundle budget：

- `main.js`：837,614 bytes，超过 800 KiB warn，低于 850 KiB max
- `styles.css`：120,445 bytes，低于 120 KiB warn 边界附近，低于 130 KiB max
- zip：417,521 bytes，低于 420 KiB warn，低于 450 KiB max

当前不是发布阻断，但任何官网/插件共用资产、Builder UI 或 Chart 扩展都可能推高 bundle。

建议：

- 把 website 与 plugin runtime 保持严格隔离。
- 对大型 UI helper 做 dead code review。
- 考虑 lazy registration 或按 view 拆分可选功能，但要权衡 Obsidian 插件打包复杂度。

### P1：`atom-script` 安全边界不能过度包装

当前 script runner 是 trusted-local，不是 sandbox。regex 阻止危险 token、长度/超时限制是防误用，不是强安全边界。

建议：

- 官网和文档明确“不运行不可信脚本”。
- 如果未来支持外部 app scripts，必须独立设计权限、签名、安装提示和审核门禁。
- 当前外部包 metadata-only 是正确选择。

### P2：Projection payload compatibility debt 仍在

`projection-payload@2` 的 owner-owned envelope 是方向正确的，但 legacy flattened mirror 仍不能删除。已有证据显示 object summaries 仍存在 requires-persisted-legacy-mirror 项。

建议：

- 新文档默认教 owner-owned payload。
- compatibility policy 明确 removal readiness。
- 第三方 app 禁止依赖未声明 flattened 字段。

### P2：小型实现异味

- `CachedIndexStore` 嵌套对象浅 clone，后续可加 deep freeze 或结构化 clone。
- `DirtySourceTracker.selectPaths` 的 `maxFiles` 参数当前没有实际截断效果。
- `IndexedDbIndexStore` 的 transaction/async key deletion 实现较微妙，建议保持覆盖测试。
- `ViewKit` 有历史注释和旧代码痕迹，影响阅读。

这些不是当前阻断项，但适合纳入 hardening backlog。

## 10. 官网与产品化相关判断

当前 `website/` 已由 M24.1 功能型原型重制为 M24.0 `site@0.2.0` 官网：16 页静态站、脱敏样例截图资产、version gate、Trust Dashboard、atom story 交互和 122/122 website smoke。它已经形成围绕 Markdown facts、atoms、bonds、Prism lens、app-owned semantics 和 evidence 的官方产品叙事。

官网应突出：

- Markdown 不被替代，仍是事实源。
- atom 把 Markdown 中的事实变成可解释的 atoms/bonds/views。
- Prism 是“语义透镜”，不是 SQL 教程。
- 本地优先、可重建、可诊断、可扩展。
- 当前是 RC，trust 页面展示真实 release evidence。

官网不应突出：

- 过度抽象的 runtime 术语
- 没有上下文的大量 API 列表
- 未发布 final 的承诺
- 把 trusted-local script 描述成安全沙箱

完整官网策略见配套报告：`reports/official-website-positioning-and-content-strategy-2026-05-28.zh.md`。

## 11. 推荐路线图

### 短期：1-2 周

- 修正文档漂移：user guide 版本、query DSL、commands、app development manual。
- 增加“推荐 Markdown 写法”和“常见解析错误”文档。
- 把官网首页改成故事驱动：一条付款记录如何变成 wallet/project/Prism 三个视图。
- 为 bundle warning 开一个 budget debt issue，避免继续无感增长。
- 清理 `ViewKit` 历史注释和低风险重复 helper。

### 中期：1-2 个月

- 拆 `PrismBuilderModal` 为可测试子模块。
- 继续拆 `AtomRuntime` startup/reconciliation/maintenance。
- 完成 app package developer path：minimal -> contract -> view -> prism preset -> release checklist。
- 强化 parser diagnostics 和 source quick-fix。
- 明确 projection payload legacy mirror removal policy。

### 长期：正式生态前

- 外部 app package 的签名、权限和 trust model。
- App marketplace 或 package catalog。
- 更强 real Obsidian manual acceptance 和移动端验收。
- 对大 vault 的分层性能画像。
- 官网 trust dashboard 自动读取 release evidence。

## 12. 最终评价

当前 `atom` 的核心价值已经成立：它以本地、可解释、可重建的方式，把 Markdown 变成可查询、可投影、可视化、可扩展的语义系统。工程基础扎实，测试和发布纪律强，架构理念一致。

下一阶段的关键不是继续堆功能，而是把“平台化复杂度”变成可被用户和开发者理解的产品结构：核心保持小，业务归属 app，语义可解释，扩展有稳定层级，官网讲清楚能力边界。只要这条线守住，项目具备从 RC 插件走向正式生态型产品的基础。
