# 当前语义系统优化审计报告

日期：2026-05-27
范围：`atom` / LifeOS 插件当前语义系统，重点覆盖 parser、Atom/Object/Link/Tag、runtime contract、application contract、projection、consumer、Prism、Query、Script 与 Builder UI。
版本基线：`package.json` / `manifest.json` / `src/core/version.ts` 均为 `1.3.0-rc.9`；`PARSER_VERSION=1.0.2`；`INDEX_SCHEMA_VERSION=4`；`PRISM_SCHEMA_V1=prism@1`。

修订记录：本报告先作为 `1.3.0-rc.3` 之后的语义系统审计形成；`1.3.0-rc.4` 已落地 Phase 0 的语义词典、Builder 执行链路、预览 step counts 与 linkRole/supertag 边界提示；`1.3.0-rc.5` 已落地 Phase 1 的 Prism sample trace 与 Builder“语义解释”面板；`1.3.0-rc.6` 已落地 Phase 2 的共享 semantic operators 与三入口比较语义对齐；`1.3.0-rc.7` 已落地 Phase 3 的对象身份诊断、链接建议元数据和 Prism trace match basis；`1.3.0-rc.8` 已落地 Phase 4 第一切片的 Field Catalog 字段来源与样本适用性 metadata；`1.3.0-rc.9` 已落地 Phase 5 第一切片的 Parser Provenance trace 与 atom-script occurredAt pushdown parity；M22.7 已在同一 rc9 源码线上落地 `audit:semantic-boundary` 工具、测试与报告；M22.8 已落地 Graph Query V1 RFC 与静态验收测试；M22.9 已落地 semantic residual register，把 parser/core 旧业务残留登记为带 migration target 的受控 warning；M22.10 已落地 parser object definition ownership guardrail，把 `wallet/person/project/task` 默认对象定义拆成独立登记项；M22.11 已落地 parser protocol token ownership guardrail，把 `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 拆成独立登记项；M22.13 已在 rc9 源码线上落地 Field Catalog V2 metadata registry，为字段增加 namespace、owner app、适用范围和稳定性解释；M22.14 已落地 app-owned semantic definitions registry，让对象定义和协议词有 app/contract 侧 owner metadata。M22.7/M22.8/M22.9/M22.10/M22.11/M22.12 不改变 runtime 行为；M22.13/M22.14 改变 runtime source 的解释 metadata 但不刷新 release zip。后续推进入口见 `docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md`。

## 结论摘要

当前语义系统已经具备一个可持续扩展的基础形态：Markdown 是事实源，IndexedDB 是可重建缓存，Atom/Object/Link/Tag 是事实记录，runtime contract 与 application contract 承担解释，projection/consumer/Prism/Query/Script 承担消费与呈现。这个方向是正确的，也符合此前明确的原则：Core 只提供协议载体，App 负责业务解释，同一语义不重复定义。

真正的问题不在于“没有语义系统”，而在于语义边界还需要继续硬化、语义词汇还不够统一、解释过程还不够可见。用户看到的是“关联范围”“链接角色”“包含链接”“标签筛选”“字段条件”等控件，但系统内部实际执行的是 source -> scope -> facet -> field filters -> condition -> transform -> measure -> visual。这个流水线如果没有被 UI 解释清楚，就容易出现“我已经指定钱包范围，为什么还有项目相关记账”这类判断困难。

最高优先级的优化不是继续往 Core 塞更多业务口径，而是：

1. 把语义词典、执行顺序、匹配依据产品化展示出来。
2. 把 Core 的通用关系语义和 App 的业务解释语义继续拆清楚。
3. 把 Prism/Query/Script 的字段比较、日期、空值、路径、枚举等操作符统一到底层库。
4. 给每条记录提供“为什么被纳入/排除”的语义 trace。
5. 为对象身份、链接角色、协议标签、业务标签建立更强的诊断与冲突提示。

## 当前语义系统地图

### 1. 事实源

Markdown 文件仍然是唯一事实源。解析结果进入 IndexedDB，但 IndexedDB 的定位是可重建缓存，而不是新的真相来源。`SourceFileRecord` 带有 `parserVersion`、`contractFingerprint`、`schemaVersion`，说明当前系统已经把 parser、contract、index schema 的兼容性当成正式边界。

相关实现：

- `src/types.ts` 定义 `SourceFileRecord`、`ObjectRecord`、`AtomRecord`、`AtomLinkRecord`、`AtomTagRecord`、`ExtensionRecord`、`ProjectionRecord`。
- `src/parser/markdown-parser.ts` 负责把 Markdown snapshot 解析为 source file、object、atom、link、tag。
- `src/constants.ts` 维护 parser/index/contract/projection 版本。

### 2. 基础事实模型

当前核心事实模型可以分为五类：

| 层级 | 记录 | 语义含义 | 当前状态 |
|---|---|---|---|
| Source | `SourceFileRecord` | 某个 Markdown 文件的索引状态 | 稳定 |
| Object | `ObjectRecord` | 带 supertag 的页面身份，例如钱包、人物、项目、任务 | 可用，但身份消歧还弱 |
| Atom | `AtomRecord` | 从列表项或 frontmatter 派生的活动/账单事实 | 可用，但 parser 内有业务线索 |
| Link | `AtomLinkRecord` | Atom 指向对象/钱包/来源的链接 | 可用，但 role 语义容易被误解 |
| Tag | `AtomTagRecord` | Atom 上的标签事实 | 可用，但协议标签与业务标签混在同一 facet |

关键点：Atom 是物理事实，Contract/Projection 才是解释。这个思想已经被代码大体贯彻，但 parser 仍承担了一些业务入口识别。

### 3. Parser 层

当前 parser 做了三类工作：

1. 识别对象：通过 frontmatter `tags` 解析出 `wallet/person/project/task` 等 objectType。
2. 识别 atom：通过 `#记账`、金额、value child、默认链接事件等规则解析 `bill` / `event`。
3. 提取基础 facet：提取 wiki link、tag，并给 link 分配 `wallet/object/source/unknown` role。

优点：

- 对用户写法容忍度高，普通 Markdown 就能产出结构化记录。
- object/atom/link/tag 都保留源路径、行号、原文、清洗文本，后续可以追溯。
- `SOURCE:[[...]]` 被识别为 source role，不进入普通相关对象聚合。

主要风险：

- `#记账`、金额、`BILL/LIFE/MULTI/SOURCE` 等协议线索已经进入 parser，说明 parser 不是纯语法层。
- `bill` 的第一条非 SOURCE 链接默认是 `wallet` role，这对财务体验方便，但它是强约定；当用户把项目链接写在第一位，语义可能偏移。
- `hasJournalSignal`、`defaultLinkedEvent`、继承父级链接/标签等规则很强，但 UI 和诊断层没有解释这些规则如何影响结果。

### 4. Runtime Contract 层

runtime contract 把 Atom/Object 解释为 Extension。当前结构是合理的：

- `ContractDefinition` 以 namespace/version/appliesTo/parse/normalize 表达解释器。
- `ContractRegistry.apply()` 对 atoms/objects 执行所有适用 contract，输出 `ExtensionRecord`。
- 钱包、生活成本、人物、项目、任务 runtime contracts 都通过 app 层注册进入默认 registry。

优点：

- 解释器是版本化的。
- Extension 带 namespace、ownerType、ownerId、sourceHash、warnings。
- 业务 payload 和基础 Atom 分开，避免 IndexedDB 中只有一种巨型记录。

问题：

- contract namespace 与 application contract namespace 仍需要用户心智区分，例如 `wallet` runtime extension、`walletConfig` object extension、`walletSummary` projection、`wallet` app contract。
- contract warnings 现在更偏开发/诊断，用户在 Builder 里看不到“这条记录被 wallet contract 解释为某钱包消费”的原因。
- parser 与 contract 的分工还不够硬：`LIFE/MULTI/REPAY` 的识别一部分在 parser/registry，一部分在 wallet/living-cost contract。

### 5. Application Contract / App Package 层

application contract 描述应用拥有的模板、视图、资源、文档、绑定关系。app package manifest 描述应用包的结构、消耗和输出。

当前优势：

- `wallet`、`finance-analysis`、`living-cost`、`project`、`task` 等应用都有 contract。
- `prismPresets` 被定位为 app-owned 只读观察入口，Core 只执行 `PrismSpecV1`。
- 文档原则已经明确：Core 只提供协议载体，App 负责业务解释，同一语义不重复定义。

当前不足：

- application contract 是“说明系统”，runtime enforcement 仍偏弱。很多边界靠测试和约定维护。
- app manifest、application contract、runtime contract、projection、consumer、view action 仍有重复表达。
- App contract 的 `semantics` 字段目前更多是文档文本，没有成为 Builder/Trace/Diagnostics 的一等解释来源。

### 6. Projection / Consumer 层

projection 把基础事实和 extension 聚合成面向视图的可重建数据。consumer 则封装应用视图需要的数据集。

当前典型模式：

- `walletSummary` / `projectSummary` / `taskSummary` 等对象 summary projection。
- `financeDailySummary` / `financeCategorySummary` 等全局汇总 projection。
- consumer 优先读 projection，必要时 fallback 或做 live query。

优点：

- 性能路径合理，长列表/集合页不需要每次 live 聚合全 vault。
- projection 有 namespace/version/dependencies/dirty/computedAt。
- 钱包、项目等对象页可以从同一投影模型读活动数量、金额、未来账单等。

主要风险：

- `objectSummaryProjection()` 是一个共享对象 summary，当前会同时计算活动、账单、钱包余额、项目字段等 payload。它提升了复用，但也让不同对象类型携带很多跨域字段，例如项目 summary 里也可能有 wallet 风格字段。
- `financeRows()` 用标签排除 `记账/转账` 作为分类口径，这属于 finance app 语义，但实现位于 shared projection 模块。它不是灾难，但边界不够理想。
- Projection payload 字段很多，Field Catalog 会把它们暴露给用户时，用户可能误以为所有字段在所有对象类型上都同等有效。

### 7. Prism 层

Prism 是当前最接近“通用语义观察层”的系统。它的 V1 能力包括：

- source：当前只支持 atoms。
- scope：`all`、`current-file`、`linked-to-current`、`linked-to-target`、`linked-to-supertag`。
- facet：tag/link include/exclude，支持 any/all。
- value filters / condition：字段比较、日期/区间/枚举/空值等。
- transform：records 或 group by day/tag/link。
- measure：count/sum/average。
- visual：list/timeline/heatmap/rank/doughnut/line。

近期 RC2/RC3/RC4/RC5/RC6/RC7 已经明显改善：

- `linked-to-supertag target=钱包` 表达“筛选那些直接链接到 supertag/objectType 为钱包的对象的条目”，而不是项目记账口径。
- 日期字段已区分 timestamp 与 date-string，Builder 不再把日期当普通文本 contains。
- Builder 增加条件系统，支持日期区间、数值区间、枚举多值、空值操作符。
- sticky 条、token 化标签/链接、滚动稳定性已有浏览器烟测。
- RC4 增加 Builder 执行链路、预览 step counts、语义警告与语义词典，先把容易混淆的 scope/facet/linkRole/supertag 边界显性化。
- RC5 增加 Prism sample trace 与 Builder“语义解释”面板，开始解释样本记录为什么被纳入或排除。
- RC6 增加共享 semantic operators，使 Prism、Query、Script 在日期当天、空值、路径前缀和数值比较上使用同一语义。
- RC7 增加对象身份 diagnostics，使重复 basename、重复 alias、同类重名对象和模糊链接目标能在 Builder/trace 中暴露。
- RC8 增加 Field Catalog 字段来源与样本适用性 metadata，使 `amount`、`occurredAt`、`sourcePath` 等字段不再被展示成无来源、无适用范围的裸字段。
- RC9 增加 Parser Provenance trace，使样本记录能解释 `atomType`、日期、金额和 linkRole 的来源提示；同时修复 atom-script `query.atoms()` 的 `occurredAt` 等值 pushdown，使它与 Prism/atom-query 的日期当天语义一致。

仍然存在的问题：

- scope、facet、condition 执行顺序没有被产品化说明。
- `linkRole` 同时影响 scope、link facet、group by link，用户容易把“链接角色是钱包”和“链接对象的 supertag 是钱包”混为一谈。
- `relevantLinks()` 默认排除 `source` role；这对大多数视图正确，但当用户选择“全部角色”时需要解释 source 是否真的包含。
- Prism trace 目前已经覆盖 sample record 的 scope/facet/filter/condition reason，但 profile/consumer/debug trace 仍未统一。
- `linked-to-supertag` 是直接链接对象范围，不是图遍历，也不是“项目下所有财务口径”的业务解释；这一点需要在 UI 中更明确。

### 8. Query 与 Script 层

Query 是轻量声明式查询；Script 是高级逃生通道。它们非常重要，因为上层复杂业务应该通过 JS 或 app 专业 view 解决，而不是把所有复杂口径塞入 Prism Core。

当前优点：

- Query 支持 atoms/objects/extensions/projections 四类 source。
- Script 能调用 query、prism、views、consumers、ui、chart。
- 复杂业务可以在 Script 中直接消费 consumer/projection，避免污染通用 Prism。

当前风险：

- Query、Script、Prism 三套比较逻辑相似但不完全一致。
- Prism、Query、Script 的核心比较已在 `1.3.0-rc.6` 迁移到共享 semantic operators；后续风险转向更高层的 enum/list 编译与更多 DSL sugar。
- 日期字段在 Prism Builder 中有类型感知，但 Query/Script 用户需要自己知道 timestamp/date-string 的差别。

## 关键问题清单

### P0-1：语义词汇重叠，用户心智成本过高

当前系统里有这些相近但不同的词：

- `tag`：Atom 上的普通标签或 directive 标签。
- `supertag`：对象页面的身份标签，例如 `钱包`、`项目`。
- `objectType`：系统归一后的对象类型，例如 `wallet`、`project`。
- `atomType`：活动事实类型，例如 `bill`、`event`。
- `linkRole`：Atom link 的角色，例如 `wallet`、`object`、`source`。
- `namespace`：runtime extension、projection、contract 的命名空间。
- `scope`：Prism 选取记录全集的方式。
- `facet`：在 scope 之后按 tag/link 过滤或分桶。

这些词在开发者看来各有边界，但在 Builder UI 中会压缩成几个中文控件。用户很容易把“链接角色：钱包”“链接到对象标签：钱包”“包含链接：[[某钱包]]”“当前文件关联范围”混用。

优化方向：

- 建立一份“语义词典”，并在 Builder 的帮助/tooltip/诊断中复用。
- 把 `linked-to-supertag` 文案固定为“链接到某类对象”，避免显示成“对象标签”后让用户误解为普通标签。
- 对 `linkRole` 的中文显示加说明：它是“这条链接在 Atom 中的位置/用途”，不是被链接对象的类型。

### P0-2：Scope 与 Facet 的执行顺序不可见

Prism 执行顺序是：

1. 按 atomType 选取 source。
2. hydrate tag/link facets。
3. 应用 scope。
4. 在 scope 内统计 facet buckets。
5. 应用 tag/link facet filters。
6. 应用字段 filters / condition。
7. transform/group/measure/sort/limit。

用户当前看到“当前条件”chips，但没有看到“scope 先裁剪、facet 再过滤”。因此在华鼎项目页这类场景中，用户容易误以为：

- “链接到当前文件”与“包含链接 [[华鼎装饰]]”是同一个东西。
- “linked-to-supertag target=钱包”会自动排除所有项目相关记录。
- “全部角色”一定包含 source link 或所有隐式关系。

优化方向：

- 在 Builder 顶部新增“执行链路”摘要：`账单 -> 链接到当前文件 -> 包含链接 -> 字段条件 -> 按日期求和`。
- Preview 中展示每一步数量：`selected 1803 -> scoped 441 -> faceted 380 -> filtered 30`。
- 当 scope 与 includeLinks 指向同一当前文件时提示“这两个条件可能重复，是 AND 关系”。

### P0-3：链接角色语义仍然容易误判

当前 link role 由 parser 规则决定：

- `SOURCE:[[...]]` 前缀附近的链接是 `source`。
- `bill` atom 中第一条普通链接是 `wallet`。
- 其他链接是 `object`。
- 类型系统预留 `unknown`。

这个约定对记账体验有价值，但风险也很明确：

- 如果一条账单先写项目链接、再写钱包链接，第一条链接会被当成钱包。
- 用户选择 linkRole=wallet 时，过滤的是“账单里的第一链接角色”，不是“目标对象类型是 wallet”。
- 用户选择 linked-to-supertag=钱包时，过滤的是“链接目标属于钱包对象”，它不依赖 linkRole=wallet。这是对的，但 UI 需要强调。

优化方向：

- Builder 中把 `linkRole=wallet` 文案改成“账单首链接/钱包角色”，或至少 tooltip 解释来源。
- `linked-to-supertag target=钱包` 默认不展示/不要求 linkRole，除非用户展开高级设置。
- 增加诊断：如果一个 `bill` 第一链接目标不是已知 wallet object，但存在后续 wallet object 链接，提示“钱包链接顺序可能有误”。

### P0-4：协议标签与业务标签混在同一 facet

财务系统中有协议标签：

- `记账`
- `转账`
- `贷款`
- `还款`

也有业务标签：

- 餐饮
- 订阅
- 装修
- 项目分类等

当前 tag facet 会如实展示所有 AtomTagRecord。Finance projection 在分类时排除 `记账/转账`，Finance view 也有协议标签处理，但 Prism Core 不应该内置这些业务规则。

问题在于：用户在通用 Builder 中看到标签，不知道哪些是协议标签，哪些是业务标签。排除标签、多标签语法如果仍靠手写字符串，会显得割裂。

优化方向：

- 保持 Core 不内置 finance protocol tag 规则。
- App-owned preset 可以声明 `protocolTags` / `businessTagPolicy`，Builder 使用这些元数据做提示，而不是改变 Core 执行语义。
- 标签输入应保持 Obsidian 风格：输入 `#` 触发建议、token 化、多选、回车确认、支持排除模式。
- “当前条件”里把协议标签和业务标签视觉区分，但不改变存储。

### P0-5：对象身份消歧不足

当前对象匹配会用：

- `sourcePath`
- `name`
- `aliases`
- basename without `.md`

这对用户友好，但也会带来歧义：不同目录下同名页面、别名重复、basename 重复时，link target 可能被多个对象候选匹配。

风险：

- `[[中国银行]]` 如果多个路径都有同名对象，会产生不可见歧义。
- `linked-to-supertag` 通过 object 的 target candidates 生成集合，如果候选重复，会让用户不知道命中的是哪个对象。
- Builder 的 suggestions 若只显示 label，不显示路径/类型/命中数，会进一步加重误判。

优化方向：

- `1.3.0-rc.7` 已增加 object identity diagnostics：重复 basename、重复 alias、同 supertag 下重名对象。
- Builder link suggestion 已显示对象类型、supertag、路径、命中依据和候选数量。
- Prism trace 中已对 link match 显示匹配依据：`targetPath`、`targetName`、`alias`、`basename`。

### P0-6：逐条记录缺少语义解释

当前 Prism trace 有 selected/scoped/filtered 样本数量，但缺少逐条 reason。用户无法回答：

- 这条记录为什么进入钱包范围？
- 它是通过哪个链接匹配的？
- 哪个标签/字段条件排除了它？
- `occurredAt` 是从路径日期、BILL 日期还是 frontmatter 日期来的？
- projection 的金额来自哪个 extension payload？

优化方向：

- 增加 Semantic Trace 面板。
- 对每条预览记录显示：
  - source path / line
  - atomType
  - matched scope reason
  - matched link role / target / objectType / supertag
  - matched/excluded facets
  - field condition result
  - projection/extension namespace if relevant
- Trace 不改变结果，只解释结果。

### P1-1：Parser 层仍有业务线索

Parser 当前不仅解析 Markdown 结构，还通过金额、`#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE` 等线索影响 atom 类型、日期、value、link role。

这不一定马上错误，因为 parser 需要识别事实。但长期看，以下语义应该尽量迁移或降级：

- Parser 负责识别“有一个协议 token”，contract 负责解释它。
- Parser 负责提取原始 link/tag/value/date candidates，contract 负责业务归类。
- Parser 不应该知道“贷款/还款/生活成本”等业务意义。

建议分阶段做，不要一次性重写 parser：

1. 给现有 parser 输出加 provenance 字段或 trace，而不是马上改行为。
2. 新增 raw protocol token 抽取模块，供 runtime contract 消费。
3. 保持旧 AtomRecord 兼容，新增 extension/provenance 解释。
4. 只有当 parser 输出结构或 atom id 语义改变时才 bump `PARSER_VERSION`。

### P1-2：Projection 边界需要继续收口

`objectSummaryProjection()` 当前为 wallet/person/project/task 复用一个 summary pipeline，同时计算活动、账单、钱包余额、项目字段等。这带来两种问题：

- 对项目对象来说，payload 中出现钱包字段是技术复用结果，不一定是用户语义。
- 对钱包对象来说，项目字段也可能存在默认值。

优化方向：

- 把通用对象活动 summary 与 app-specific summary 拆为两层：
  - `objectActivitySummary`：atomCount/eventCount/transactionCount/lastActivityAt 等通用字段。
  - `walletSummary`、`projectSummary`、`taskSummary`：只包含各自业务字段。
- 或者保留当前 projection，但 Field Catalog / UI 按 objectType 标记字段适用性，避免误导用户。M22.20 已交付该保守路线的第一切片：wallet/project projection-facing 字段 owner metadata 进入 app contract resource，并由 Builder 注入 Field Catalog。

### P1-3：Prism / Query / Script 操作符语义重复

三套系统都在实现比较：

- Prism：`compareValue()`，支持日期当天比较、空值。
- Query：已通过共享 `semanticCompare()` 执行基础比较、contains/startsWith 和 isEmpty/isNotEmpty。
- Script：已通过共享 `semanticCompare()` 执行 eq/ne/gt/gte/lt/lte/contains/startsWith/isEmpty/isNotEmpty。

风险：

- 同一个字段在 Prism 和 Script 中结果不同。
- 日期当天、空值、路径前缀、枚举多值等语义不一致。
- 用户从 Builder 复制逻辑到 Script 时难以预测。

优化方向：

- 抽一个共享 `semantic-operators` 模块。
- Prism/Query/Script 都调用同一套：
  - scalar normalize
  - numeric compare
  - date day compare
  - empty compare
  - path normalize
  - enum/list contains
  - range compile
- Query DSL 可以逐步扩展 `isEmpty/isNotEmpty`、date helper，但不要破坏现有语法。

### P1-4：App 语义边界已有登记制强检查

当前文档已经说 Core 只提供协议载体，App 负责业务解释。M22.7/M22.9 已新增自动化和残留登记：

- `src/prism` import boundary：Prism Core 不向上导入 app/consumer/projection/contract 层。
- `src/prism` business keyword boundary：业务词只允许作为 parser provenance 镜像出现，不能参与 Prism 执行策略。
- semantic residual register：`scripts/semantic-boundary-residuals.json` 登记允许的 provenance mirror、parser object definitions 与 parser/core legacy residual。
- parser object definition ownership：`wallet/person/project/task` 默认对象定义作为兼容层迁移债独立登记；新增 parser-owned object definition 未登记会 fail。
- parser protocol token ownership：`#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 协议词作为兼容层迁移债独立登记；新增 parser-owned protocol token 未登记会 fail。
- parser protocol docs：`#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE`、`REPAY` 有文档/RFC 入口。
- projection version coverage：内置 projection namespace 由 `PROJECTION_VERSIONS` 覆盖。
- contract version coverage：contract version 声明绑定 `CONTRACT_VERSIONS` / `PARSER_VERSION` / `PROJECTION_VERSIONS`。
- app-owned presets 不越权写 executor/runtime-only 字段。

当前结果：

- `npm run audit:semantic-boundary`：7/10 pass、3 warn、0 fail。
- warning 是已登记迁移债：parser 默认对象定义、parser 协议词，以及 parser 的项目/还款 frontmatter 兼容。`AtomRuntime` 中的 finance projection dependency maintenance 已由 M22.23 迁到 app-owned projection maintenance metadata。
- 新增未登记残留会在 strict audit 下 fail。

后续优化方向：

- 对 changed files 做增量审计。
- 按 register 的 migration target 逐项迁移 parser object definition、protocol token ownership 和 projection maintenance ownership。

### P1-5：Builder UI 与 Obsidian 原生体验仍有距离

近期已经做了 token 化标签/链接、字段类型感知、日期控件、sticky 条，这是正确方向。剩余问题主要是完整性：

- `#` 标签建议应像 Obsidian 一样自然，支持包含/排除模式切换。
- `[[` 链接建议应显示路径、别名、对象类型、supertag。
- 排除标签不应该要求用户记 `!` 或 `-` 语法；语法可保留，UI 应 token 化。
- 当前条件 chips 应该能点击定位到对应设置区。
- sticky 条应该固定在 modal 内部头部，不受内部滚动影响。

注意：这些是 Builder/UX 问题，不应该通过改变 Prism Core 业务语义解决。

### P2-1：图关系能力已有 RFC，runtime 尚未实现

Prism 的 `linked-to-current` / `linked-to-target` / `linked-to-supertag` 都是直接链接语义。它不应该被误用成多跳图查询。

未来如果需要：

- 项目 -> 关联客户 -> 关联钱包 -> 财务记录
- 人物 -> 参与项目 -> 任务 -> 事件
- 钱包组 -> 子钱包 -> 账单

M22.8 已新增 `docs/rfcs/graph-query-v1.md`，把这类需求定义为独立 `graph-query@1` 协议，而不是继续扩展 Prism scope 到不可解释。

当前 RFC 决策：

- 保留 Prism V1 的 direct-link scope。
- edge type：`atom-object-link`、`object-object-relation`、`source-evidence`、`app-owned-relation`。
- direction：`outgoing`、`incoming`、`both`。
- depth/budget：`defaultDepth: 1`、`maxNodes`、`maxEdges`、`timeoutMs`。
- cycle handling：使用 visited set 和最短路径 trace。
- Script 首先通过 `query.graph()` 消费；Prism 未来只能通过独立 schema/result 消费，不能改写现有 scope。

### P2-2：外部应用包的语义冲突处理还不完整

当前 app package 方向是对的，但如果第三方包引入：

- 同名 namespace
- 同 supertag 不同 objectType
- 同 projection namespace
- 同 template id
- 竞争性 parser/contract 规则

系统需要冲突策略。

优化方向：

- namespace 必须带 package id 或受 registry 管理。
- contract registration 返回冲突诊断。
- app package manifest 增加 capability/ownership 声明。
- UI 中显示“此语义来自哪个包”。

## 当前用户案例的语义复盘

### “链接到当前文件” vs “包含链接 [[华鼎装饰]]”

如果当前页面是华鼎项目页：

- `关联范围 = 链接到当前文件`：这是 scope。它先把全集裁剪为“直接链接到当前文件的 atom”。
- `包含链接 = [[华鼎装饰]]`：这是 link facet filter。它在 scope 之后继续要求记录包含这个链接。
- 两者一起使用是 AND 关系。如果当前文件就是 `华鼎装饰.md`，两者多数情况下重复，但不是完全等价。

不等价的原因：

- current-file 依赖当前上下文；复制到别的页面会变。
- includeLinks 固定目标；复制到别的页面仍然指向华鼎。
- linkRole 可能影响两者匹配。
- alias/basename/path 匹配可能造成差异。

### “钱包范围”为什么可能出现项目相关记账

如果使用的是 `linked-to-supertag target=钱包`，语义应当是：

> 筛选那些直接链接到 supertag/objectType 为钱包的对象的 atom。

这并不自动排除“同一条账单还链接了项目”的记录。因为一条账单可以同时链接钱包和项目：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

这条记录既属于钱包直接链接范围，也属于项目直接链接范围。是否排除项目相关账单，不是 Core 的通用语义，而是上层应用口径：

- 如果目标是“钱包流水”，应保留。
- 如果目标是“只看非项目消费”，应加 exclude link / exclude tag / app-owned preset / JS。
- 如果目标是“项目成本”，应使用项目 app 或脚本定义成本口径。

因此正确优化不是把 `linked-to-supertag=钱包` 改成“排除所有项目链接”，而是在 Builder 中解释：“当前结果含有同时链接项目的账单，这是多对象关联，不代表 scope 错误。”

## 优化路线图

### Phase 0：语义可解释性收口

目标：先解决用户最容易误判的地方，不改变 parser/index 输出。

当前状态：`1.3.0-rc.4` 已交付本阶段核心切片：语义词典、Builder 执行链路、Preview step counts、scope/facet 重复提示、linkRole/supertag 文案边界。Phase 0 后续只保留小修，例如更细的 tooltip、文案校准和更多 smoke 覆盖。

交付项：

1. 新增语义词典文档。
   - 解释 atom、object、supertag、objectType、tag、protocol tag、linkRole、scope、facet、condition、projection。
   - 明确 `linked-to-supertag` 是“链接目标对象类型/对象标签”，不是 linkRole。

2. Builder 顶部固定“执行链路”。
   - 示例：`账单 -> 链接到 #钱包 对象 -> 排除 #转账 -> occurredAt 本月 -> 按日期求和`。
   - 该区域固定在 modal 内部头部，内部滚动不影响。

3. Preview 增加 step counts。
   - selected/scoped/faceted/filtered/transformed 数量都可见。
   - 当前已有 trace 数据基础，主要是 UI 呈现。

4. 增加 scope/facet 重复提示。
   - 当前文件与 include link 同目标时提示“重复 AND 条件”。
   - `linked-to-supertag target=钱包` 与 `linkRole=wallet` 同时出现时提示两者语义不同。

5. 增加 linkRole 帮助文案。
   - `wallet` = parser 识别的账单钱包角色，通常是账单首链接。
   - `object` = 普通对象链接。
   - `source` = SOURCE 证据链接，默认不参与普通相关对象 facet。

验收：

- 用户能从 UI 看出“链接到当前文件”和“包含链接”的差异。
- 用户能看出 `linked-to-supertag=钱包` 不等于 `linkRole=wallet`。
- 不改变 `PARSER_VERSION`、`INDEX_SCHEMA_VERSION`。

### Phase 1：Semantic Trace

目标：让每条结果都能解释“为什么进来/为什么出去”。

当前状态：`1.3.0-rc.5` 已交付 Prism executor sample trace 与 Builder Preview“语义解释”面板。Trace 覆盖 scope、tag/link facet、value filters、condition，并对 `linked-to-supertag` 显示命中的链接和对象 `supertag/objectType`。M22.15 已交付 Profile/consumer debug trace 第一切片，M22.19 已让该 trace 显示 protocol token owner。

交付项：

1. Prism executor 输出可选 `reasonTrace`。
   - 每条 sample record 带 scopeReason、facetReasons、conditionReasons。
   - trace 默认 sample，不全量输出，避免性能和 UI 压力。

2. Builder Preview 增加“解释”面板。
   - 点击记录显示匹配到的链接、标签、字段条件。
   - 显示 link role、targetPath、targetName、alias、matched objectType/supertag。

3. Consumer/Profile 页支持 debug trace。
   - 对对象页 summary 显示相关 atom 如何被选中。
   - 对 wallet/project profile 特别有价值。

验收：

- 任意 Prism 结果能回答“通过哪个 link 进入 scope”。
- 任意被字段条件排除的样本能看到失败条件。
- Trace 不改变执行结果。

### Phase 2：共享语义操作符库

目标：统一 Prism/Query/Script 的字段比较语义。

当前状态：`1.3.0-rc.6` 已交付 `src/core/semantic-operators.ts`，并迁移 Prism executor、atom-query executor、atom-script filter。新增 parity 测试覆盖 `occurredAt` 日期当天、`sourcePath` 路径前缀、空值和数值比较。

交付项：

1. 新增 `semantic-operators` 模块。
   - `normalizeScalar`
   - `compareScalar`
   - `compareDateDay`
   - `isEmpty`
   - `normalizePath`
   - `compileRange`

2. Prism executor 改用共享模块。
3. Query executor 改用共享模块。
4. Script filter 改用共享模块。
5. 增加交叉测试：
   - 同一 fixture 下 Prism/Query/Script 对 `occurredAt`、`billDate`、`amount`、`sourcePath`、空值的结果一致。

验收：

- 日期当天、日期区间、空值、路径前缀在三套入口中一致。
- 若 Query DSL 暂不暴露新操作符，内部比较语义仍共享。

### Phase 3：身份消歧与对象建议增强

目标：解决同名对象、别名、路径匹配引发的不可见歧义。

当前状态：`1.3.0-rc.7` 已交付 `src/core/object-identity.ts`、Prism link facet identity metadata、runtime ambiguity diagnostics、Builder link suggestion metadata 和 trace match basis。该阶段不改变 parser/index/Prism 持久 schema。

交付项：

1. Object identity diagnostics。
   - 重复 basename。
   - 重复 alias。
   - 同 supertag 下重名对象。

2. Link suggestion 升级。
   - 显示 label、路径、supertag/objectType、命中数。
   - 支持 `[[` 风格输入和确认。

3. Prism link match trace 显示匹配依据。
   - `targetPath`
   - `targetName`
   - `alias`
   - `basename`

验收：

- 用户选择链接时能区分同名页面。
- duplicate identity 进入 diagnostics，而不是只在结果异常时才发现。
- `tests/object-identity.test.ts` 和 `tests/prism-executor.test.ts` 已覆盖重复 basename、重复 alias、同类重名、显式链接目标多候选与 trace match basis。

### Phase 4：Projection 语义边界收口

当前状态：`1.3.0-rc.8` 已交付 Field Catalog 字段来源与样本适用性第一切片。M22.13 又在 rc9 源码线上交付 Field Catalog V2 metadata registry，为 `atom.core`、`atom.value.bill`、`atom.value.event`、`wallet.summary`、`object.activity`、`project.summary` 等字段增加 namespace、owner app、声明适用范围和 stability。Builder 字段下拉和字段条件行会显示字段类型、来源、当前样本适用范围与 owner metadata；本阶段尚未拆分 projection payload，也未改变 `PROJECTION_VERSIONS`。

目标：降低跨对象类型 payload 混杂，避免 Field Catalog 暴露误导字段。

交付项：

1. 梳理 `objectSummaryProjection()` 字段。
2. 决策二选一：
   - 拆分通用 `objectActivitySummary` 与 app-specific summary。
   - 或保留 projection，但给 payload 字段增加 applicability metadata（M22.20 已交付第一切片）。
3. Field Catalog 显示字段来源：
   - base atom field
   - atom value field
   - extension payload
   - projection payload
   - app-owned field

验收：

- 项目对象 UI 不把钱包字段当成项目固有字段。
- 钱包对象 UI 不把项目字段当成钱包固有字段。
- Field Catalog 可以解释字段从哪里来。

### Phase 5：Parser/Contract 边界硬化

当前状态：`1.3.0-rc.9` 已交付 Parser Provenance V1 第一切片。该切片只在 Prism executor result 与 Builder UI 中派生解释，不写入 AtomRecord，不改变 parser 输出或 `PARSER_VERSION`。M22.7/M22.9/M22.10/M22.11 已在同一 rc9 源码线上交付 semantic boundary audit、residual register、parser object definition ownership guardrail 和 parser protocol token ownership guardrail；M22.14 又补充 app-owned semantic definitions registry，把 `wallet/person/project/task` 对象定义和 `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 协议词映射到 app/contract owner metadata。当前仍不刷新 release zip。

目标：长期减少 parser 中的业务解释。

交付项：

1. Parser provenance。
   - value 来源：child value、inline amount、frontmatter。
   - date 来源：BILL、inline `@date`、path、frontmatter。
   - link role 来源：SOURCE prefix、bill first link、fallback object。

2. Protocol token extractor。
   - parser 只提取 raw protocol tokens。
   - contract 解释 token。

3. Boundary audit。
   - 已新增 `npm run audit:semantic-boundary`。
   - `src/parser` 中新增业务关键词需 RFC/词典。
   - `src/prism` 禁止 app-specific 策略词，只允许 parser provenance 镜像。
   - 当前 7/10 pass、3 warn、0 fail；warning 指向已登记 parser object definitions、parser protocol tokens 与 parser/core legacy business residuals，未登记残留会 fail。

验收：

- 旧记录兼容。
- 改 parser 输出才 bump `PARSER_VERSION`。
- app-specific 新语义优先进入 contract/script，而不是 parser core。

### Phase 6：关系图查询层

当前状态：M22.8 已交付 docs-first RFC 和静态验收测试；尚未实现 runtime API。

目标：支持多跳关系，但不污染 Prism V1 direct-link 语义。

交付项：

1. Graph query RFC。已完成：`docs/rfcs/graph-query-v1.md`。
2. 定义 edge：
   - atom -> object link
   - object -> object frontmatter relation
   - source/evidence edge
   - app-owned relation edge
3. 定义 traversal：
   - direction
   - depth
   - role filter
   - objectType/supertag filter
   - cycle handling
4. Prism 或 Script 只消费 graph query 的结果，不把 graph traversal 塞进现有 scope。

验收：

- `linked-to-current` 仍保持直接链接语义。
- 多跳查询有独立名称和独立性能预算。
- `tests/graph-query-rfc.test.ts` 覆盖 RFC 必备词汇、Prism V1 direct-link 边界、Script/Prism consumption boundary 和版本不变结论。

## 建议的优先级排序

| 优先级 | 工作 | 原因 | 是否改变核心语义 |
|---|---|---|---|
| P0 | 语义词典 + Builder 执行链路 | 立即降低误解成本 | 否 |
| P0 | Preview step counts + 重复条件提示 | 解决当前 scope/facet 混淆 | 否 |
| P0 | linkRole 帮助与钱包范围提示 | 解决钱包/项目混淆 | 否 |
| P1 | Semantic Trace | 让系统可调试、可解释 | 否 |
| P1 | 共享语义操作符 | 避免 Prism/Query/Script 结果分裂 | 小幅内部重构 |
| P1 | 对象身份消歧诊断 | 防止同名对象误匹配 | 否，`1.3.0-rc.7` 已交付 |
| P2 | Field Catalog 字段来源/适用性 | 降低跨域字段误导 | `1.3.0-rc.8` 已交付 atom 字段第一切片；projection/app metadata 仍需后续增强 |
| P2 | Parser provenance | 为长期边界硬化铺路 | `1.3.0-rc.9` 已交付非持久 trace 第一切片；持久 provenance 仍需单独评估 |
| P2 | Semantic boundary audit | 防止 Core/App 语义越界回流 | M22.7/M22.9/M22.10/M22.11 已交付 audit + residual register + object definition ownership + protocol token ownership；当前 7/10 pass、3 warn、0 fail |
| P3 | Graph query layer | 支持高级关系分析 | M22.8 已交付 RFC；runtime/API 尚未实现 |

## 不建议做的事情

1. 不建议把 `linked-to-supertag=钱包` 改成“排除项目链接”。
   - 这会把业务口径塞进通用 Core。
   - 一条记录同时关联钱包和项目是合法事实。

2. 不建议让 `linkRole=wallet` 等价于“目标对象是钱包”。
   - linkRole 是链接在 atom 中的角色。
   - objectType/supertag 是被链接对象的身份。

3. 不建议继续扩展 parser 来识别更多业务标签。
   - 新业务应优先走 app contract / runtime contract / script。

4. 不建议在 Prism V1 中加入多跳图遍历。
   - Prism V1 的价值是稳定、可解释、可序列化的直接关系观察层。
   - 多跳图查询应另起层。

5. 不建议用文档替代 UI 解释。
   - 文档必要，但 Builder 必须直接显示当前执行语义。

## 版本与发布影响

短期 P0/P1 多数是 UI、diagnostics、内部共享库，不需要改变 parser 输出：

- 不需要 bump `PARSER_VERSION`。
- 不需要 bump `INDEX_SCHEMA_VERSION`。
- 若只新增 UI/trace 非持久字段，通常只 bump plugin runtime version。
- 若 projection payload 或 contract payload 改变，需要评估 `PROJECTION_VERSIONS` / `CONTRACT_VERSIONS`。
- 若 Prism spec schema 新增持久字段，需要评估 Prism schema 兼容策略，但可以优先把 trace 作为 executor option/result，不写入 block。

## 建议验收用例

### Scope 与 link facet

1. 当前文件是 `华鼎装饰.md`。
2. View A：`scope=linked-to-current`。
3. View B：`includeLinks=华鼎装饰`。
4. View C：两者同时启用。
5. UI 必须显示三者是不同语义，并显示 AND 后数量变化。

### 钱包对象范围

1. 创建钱包对象 `[[中国银行]]`，supertag=`钱包`。
2. 创建项目对象 `[[华鼎装饰]]`，supertag=`项目`。
3. 创建账单同时链接两者。
4. `linked-to-supertag target=钱包` 应包含该账单。
5. Trace 必须显示它因为链接到中国银行进入范围，同时也有项目链接。

### linkRole 区分

1. 账单 A：第一链接钱包，第二链接项目。
2. 账单 B：第一链接项目，第二链接钱包。
3. `linkRole=wallet` 与 `linked-to-supertag=钱包` 的结果应可解释地不同。
4. Builder 应提示账单 B 的钱包链接顺序可能导致 role 识别不符合预期。

### 日期字段

1. `occurredAt` timestamp。
2. `billDate` date-string。
3. “当天”“区间”“早于/晚于”在 Builder、Prism executor、Query/Script 共享测试中表现一致。

### 标签输入

1. `#` 触发标签建议。
2. 包含/排除标签都 token 化。
3. 多标签不要求用户记逗号、中文逗号、`!`、`-` 的细节。
4. 旧文本语法仍能 round-trip。

## 最终判断

当前语义系统的方向是成立的：小核心、大生态、Markdown-first、App-owned semantics、Projection/Consumer/Prism 分层消费。这不是需要推倒重来的系统。

下一阶段最关键的是继续把“系统已经知道的语义”变成“用户能看见、能检查、能相信的语义”。scope/facet/linkRole/supertag/objectType 的解释、sample trace、共享比较语义、对象身份诊断、Field Catalog 字段来源第一切片、Parser Provenance trace 第一切片和 Profile protocol owner trace 已经进入 RC 源码线；后续重点转向 projection/app 字段 metadata、Builder trace/chips 和 Core/App 边界自动审计。

对于用户当前关心的钱包/项目混淆，核心结论是：`linked-to-supertag=钱包` 的语义应该保持为“直接链接到钱包对象的记录”。项目相关记账同时出现，不必然表示范围错误；它可能是同一事实同时关联钱包与项目。真正需要补的是解释、提示和 app/JS 层的业务口径，而不是把 Core 改成自动排除项目。
