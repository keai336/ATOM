# 语义系统词典

最后更新：2026-05-27

本页定义 atom 语义系统中最容易混淆的词。核心原则：Markdown 是事实源，IndexedDB 是可重建缓存，Core 只提供通用事实与执行协议，App / Contract / Script 负责业务解释。

## 分层

| 层 | 负责什么 | 不负责什么 |
| --- | --- | --- |
| Markdown | 用户写下的事实、链接、标签、协议文本 | 不承担缓存状态 |
| Parser | 抽取基础 atom/object/link/tag 事实 | 不应扩展成复杂业务口径 |
| Runtime Contract | 把 atom/object 解释成 namespace 化 extension | 不直接修改 Markdown |
| Application Contract | 声明 app 拥有的模板、资源、视图、文档和语义边界 | 不替代 runtime 执行结果 |
| Projection / Consumer | 聚合、缓存和读取面向视图的数据集 | 不成为新的事实源 |
| Prism / Query / Script | 只读观察、筛选、聚合、展示或高级组合 | Prism Core 不拥有 app 业务解释 |

## 术语

| 术语 | 含义 | 常见误解 |
| --- | --- | --- |
| `Atom` | 从列表项或 frontmatter 派生的活动/账单等事实记录 | Atom 不是业务结论，只是可追溯事实 |
| `Object` | 带 supertag 的页面身份，例如钱包、项目、人物、任务 | Object 不是普通链接本身，而是被识别出的对象页 |
| `atomType` | atom 的基础类型，例如 `bill`、`event` | 不等于 app 类型，也不等于标签 |
| `objectType` | 对象的系统类型，例如 `wallet`、`project` | 不等于 `linkRole` |
| `supertag` | 对象页用于声明身份的标签，例如 `钱包`、`项目` | 不等于普通 atom tag |
| `tag` | atom 上的内容标签或 directive 标签 | 其中可能混有协议标签和业务标签 |
| 协议标签 | App 用来解释事实的标签，例如财务中的 `记账`、`转账`、`贷款` | Prism Core 不应内置这些业务含义 |
| 业务标签 | 用户用于分类的标签，例如 `餐饮`、`装修` | 需要由 app preset 或脚本决定如何解释 |
| `linkRole` | parser 给 atom 链接分配的用途角色：`wallet`、`object`、`source`、`unknown` | `wallet` role 不等于目标对象一定是钱包类型 |
| `scope` | Prism 先裁剪记录全集的范围条件 | 不等于 facet filter |
| `facet` | scope 之后基于 tag/link 做包含、排除或分桶 | 不会改变 scope 本身 |
| `condition` | 字段条件树，例如金额区间、日期区间、枚举多选 | 不负责关系遍历 |
| `projection` | 从事实和 extension 重建出来的聚合记录 | 不是用户事实源 |

## Prism 执行顺序

Prism Builder 中的控件按下面顺序执行：

```text
source/atomType -> scope -> facet include/exclude -> field filters/condition -> transform/group -> measure -> visual
```

这意味着：

- `链接到当前文件` 是 scope，会先裁剪全集。
- `包含链接 [[页面]]` 是 link facet，会在 scope 之后继续过滤。
- 二者同时存在时是 AND 关系，可能重复，也可能因为当前文件、路径、别名或 linkRole 不同而产生差异。
- `linked-to-supertag target=钱包` 表示“直接链接到钱包对象的记录”，不表示“排除所有同时链接项目的记录”。
- `linkRole=wallet` 表示“该链接在 atom 中被 parser 识别成钱包角色”，不表示“目标对象的 objectType 是 wallet”。

## 链接角色

当前 parser 的基础规则：

- `SOURCE:[[...]]` 附近的链接是 `source` 角色。
- `bill` atom 中第一条普通链接通常是 `wallet` 角色。
- 其他普通链接通常是 `object` 角色。
- `unknown` 是预留或兜底角色。

Prism 中未选择具体 `linkRole` 时，普通 link facet 默认不把 `source` 证据链接作为常规相关对象。需要观察证据链接时，应明确选择 `source`。

## 对象标签范围

`linked-to-supertag` 的 target 可以是对象的 `supertag` 或 `objectType`：

```yaml
scope: linked-to-supertag
target: 钱包
```

语义是：

1. 找到 supertag 或 objectType 匹配 `钱包` 的对象。
2. 取这些对象的 source path、name、alias、basename 作为可匹配目标。
3. 筛选直接链接到这些对象目标的 atom。

它不是图遍历，不会沿项目、人物、任务等关系多跳扩散。

## 对象身份消歧

对象链接可以通过路径、名称、别名或文件名匹配。这个兼容性让 `[[中国银行]]` 这类短链接可用，但如果不同目录下存在同名对象、重复 alias 或同一 supertag 下重名对象，就会产生歧义。

`1.3.0-rc.7` 之后，Prism diagnostics 与 Builder 链接建议会显示：

- 稳定对象路径，例如 `04 钱包/中国银行.md`。
- 对象类型与 supertag，例如 `钱包/wallet`。
- 匹配依据：路径、名称、别名或文件名。
- 候选数量；如果一个短链接可能命中多个对象，会提示选择完整路径。

## Parser Provenance

Parser provenance 是解释层，不是新的事实源。`1.3.0-rc.9` 之后，Prism sample trace 会为样本记录显示基础事实的来源提示：

- `atomType` 可能来自 `#记账`、`BILL`、金额值、事件数值或 atom registry。
- `occurredAt` 可能来自 `billDate/BILL`、内联 `@date`、路径日期或 frontmatter 日期回退。
- `amount` 可能来自行内金额、子级数值行或 `atom.value.amount`。
- `linkRole` 可能来自 `SOURCE` 前缀、账单第一普通链接或普通对象链接。

这些 provenance 只解释现有 parser 输出，不改变 `PARSER_VERSION`、atom id、IndexedDB schema 或 Prism block schema。

当前 parser 已知协议信号包括 `#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE` 与 `REPAY`/`还款`。新增协议关键词必须补充语义词典或 RFC，并评估是否改变 parser 输出、atom id 或可重建事实语义。

`1.3.0-rc.9` 之后的 M22.7/M22.9/M22.10/M22.11 guardrail 增加 `npm run audit:semantic-boundary` 和 `scripts/semantic-boundary-residuals.json`。它把 Prism Core 中的业务关键词分为两类：禁止的业务策略命中，以及允许的 parser provenance 镜像。允许镜像只能解释现有 parser 输出，不能参与 Prism scope/facet/filter/measure 的业务决策。parser/core 中已知业务残留必须登记 reason 和 migration target；新增未登记残留会让 strict audit fail。

M22.10 单独登记 parser 默认对象定义：`wallet/person/project/task` 现在被视为兼容层旧债，不再混在普通 parser/core business residual 中。后续新增 parser-owned object definition 必须先进入 `parserObjectDefinitions` 并声明迁移目标；目标形态是 app-owned object definition registry，parser 只消费注册后的对象定义。

M22.11 单独登记 parser 协议词：`#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE`、`REPAY/还款` 现在被视为兼容层旧债，不再只靠文档约束。后续新增 parser-owned protocol token 必须先进入 `parserProtocolTokens` 并声明迁移目标；目标形态是 parser 只抽取 neutral protocol token/provenance，业务解释由 app contract 或 runtime contract 承担。

M22.14 增加 application contract 侧的 semantic definitions registry。内置 app/contract 现在能声明自己拥有的对象定义和协议词：`wallet/person/project/task` 分别拥有 `钱包/人物/项目/任务` 对象身份；`wallet` 声明 `#记账`、`BILL`、`MULTI`、`REPAY/还款`，`living-cost` 声明 `LIFE`，`source` 声明 `SOURCE`。这一步仍不改变 parser 输出；它只是让 parser 兼容层的迁移目标变成机器可读 metadata。

## Consumer/Profile Debug Trace

M22.15 增加 profile dataset 侧的非持久 `debugTrace`。它解释专业 app 页面为什么纳入某些 atom，例如对象 selector 如何解析、direct-link scope 命中了哪些非 `source` 链接、profile 是否命中 projection、加载了哪些 tags/links/extensions，以及前若干条样本记录的纳入原因。

这不是新的事实源，也不会改变 profile 的业务口径。它只是在 `debug=true` 等诊断入口下帮助回答“钱包画像/项目画像为什么包含这条记录”。同一条账单同时链接钱包和项目时，wallet profile 和 project profile 可以各自解释自己为什么纳入该账单；这仍然不表示 Prism Core 需要自动排除项目链接。

M22.16 增加 parser semantic object registry 原型。它能把 application contract 的 app-owned object definitions 转成 parser `ObjectTypeRegistry`，并用测试证明生成结果与当前 `createDefaultObjectRegistry()` 对 `wallet/person/project/task` 完全等价。M22.24 之后，`AtomRuntime` 默认 parser 路径已经使用这个 app-owned object registry；`MarkdownParserRuntime` 无参构造仍保留 parser compatibility fallback，因此 parser 输出和 `PARSER_VERSION` 不变。

M22.17 增加 protocol token neutral provenance 原型。它从 application contract 的 app-owned `protocolTokens` metadata 动态生成 token definitions，并从文本中抽取 occurrence、alias、value、位置和 owner metadata。它不硬编码具体协议词，不改变默认 parser 输出，也不把 token owner 变成 Prism 业务筛选策略；后续 Builder/Profile trace 可以用它显示某个协议 token 属于哪个 app/contract。

M22.18 开始让 Prism Builder 消费这些 app-owned semantic metadata。标签候选会合并 app-owned protocol tag definitions 并显示 owner；`linked-to-supertag` 的对象范围候选会合并 app-owned object definitions 并显示 owner/object identity。这只影响候选和解释，不改变 Prism executor 的 direct-link 语义。

M22.19 让 profile debugTrace 消费同一套 neutral protocol provenance。profile 顶层 trace 会显示当前样本涉及的 protocol owner；逐条记录的 reasons 会显示 `#记账 -> wallet/#记账`、`BILL=... -> wallet/BILL`、`SOURCE=[[...]] -> source/SOURCE` 这类解释。它同时修正 directive/link-role 值边界，避免 inline `BILL`/`SOURCE` 吞掉后续 token、金额或文本。这个 trace 仍只解释纳入原因，不改变钱包/项目 profile 的 direct-link 纳入规则。

M22.29 决策见 [Parser Provenance Persistence Decision](../../reports/m22.29-parser-provenance-persistence-decision-2026-05-27.zh.md)：Parser provenance 继续保持派生 trace，暂不进入 `AtomRecord` 或 IndexedDB 持久事实层。只有出现全库 provenance 查询、trace 派生性能瓶颈、parser migration 长期审计等硬需求时，才重新评估持久化；一旦持久化，必须先评估 `PARSER_VERSION`、`INDEX_SCHEMA_VERSION`、snapshot compatibility 与 rebuild/migration strategy。

## 字段来源与适用范围

Field Catalog 不应只显示字段名。`amount`、`time`、`emotion`、`billDate` 来自 atom value；`sourcePath`、`atomType`、`occurredAt` 来自基础 atom；后续 extension payload、projection payload 和 app-owned field 也必须带来源说明。

`1.3.0-rc.8` 之后，Builder 字段下拉与字段条件行会显示字段类型、来源和当前样本适用范围。例如只在 bill 样本中出现的 `category` 会显示为 atom value 且适用于 bill 样本，而不是暗示它对所有 atom 都通用。

M22.13 之后，Field Catalog 增加 V2 metadata registry。已登记字段会带 `namespace`、`ownerApp`、`applicabilityScope` 和 `stability`：例如 `amount` 会显示为 `atom.value.bill · parser`，`occurredAt` 会显示为 `atom.core · core`，`currentBalance` 这类 projection-facing 字段会显示为 `wallet.summary · wallet`。这些 metadata 只用于解释字段来源和适用范围，不让 Prism Core 自动拥有钱包、项目、还款或其他 app 业务口径。未登记但样本中出现的字段继续标为 `sample`。

M22.20 让 projection-facing 字段 owner metadata 来自 app/application contract 的 projection resource 声明，并由 Builder 注入 Field Catalog。`walletSummary` 声明 `currentBalance/debt/futureInflow/...` 属于 wallet，`projectSummary` 声明 `expectedEffort/expectedCost/projectTag/totalAmount` 属于 project；`object.activity` 仍保留 `atomCount/eventCount/transactionCount/totalTime/averageEmotion/lastActivityAt` 等通用字段。本切片不改变 projection payload，只先把字段解释来源从 Field Catalog 静态表迁到 contract inventory。Prism Core 只接收中立 metadata 输入，不直接 import application contracts。

M22.21 让 runtime `ProjectionRegistry` 也暴露同一类 projection field metadata。`ProjectionDefinition.fields` 描述 runtime projection 实际声明的字段，`ProjectionRegistry.fields(namespace?)` 会附加 projection namespace、version 和 objectType。wallet/project contract 与 builtin projections 共用 app domain 字段常量，避免 contract resource metadata 和 runtime projection definition 分裂。当前仍不改变 flattened projection payload，也不让 Prism Core 拥有 app 业务字段。

M22.22 补齐全局和时间窗 summary 的字段 metadata。`financeDailySummary` 声明 `day/amount`，`financeCategorySummary` 声明 `category/amount`，`livingCostSummary` 声明 `count/totalDays/totalAmount/dailyAverage`。这些字段归 finance-analysis 或 living-cost app contract 与 runtime projection definition 共同声明；payload shape、projection version 和 Prism executor 语义不变。

M22.23 把 finance projection maintenance 从 `AtomRuntime` 迁到 app-owned application contract metadata。finance app 声明自己的 maintenance task、meta key、version 和 rebuild namespaces；Core runtime 只读取 `ApplicationContractRegistry.projectionMaintenance()` 并执行通用 projection maintenance。这样 `AtomRuntime` 不再拥有 `financeDailySummary`、`financeCategorySummary` 或 finance-specific meta key。

M22.24 让 runtime 默认 object registry 消费 application contract 的 app-owned semantic object definitions。`AtomRuntime` 仍用 parser compatibility object registry 作为 application contract 的 bootstrap 输入，但传给 `MarkdownParserRuntime` 的 registry 来自 `createObjectRegistryFromSemanticDefinitions(applicationContracts.semanticDefinitions())`。这一步把默认对象识别来源从 parser 表迁到 app-owned metadata，同时保持 `wallet/person/project/task` 解析结果、atom id、index schema 和 `PARSER_VERSION` 不变。parser fallback 表仍登记为迁移债，直到第三方 object definition 冲突策略与直接无参 parser 路径完成后再收口。

M22.25 增加 semantic definition conflict diagnostics。Application Contract registry 会报告 `objectType`、`supertag`、protocol token 和 protocol alias 的 owner 冲突；`diagnostics(id)` 聚焦某个 app 时，也会显示它与其他 contract 的跨契约冲突。这些冲突目前只作为 warning/diagnostics 暴露，不改变 parser 选择、不改变 Prism executor，也不自动决定哪个 app 的语义胜出。

M22.26 让 Prism Builder 消费这些 semantic conflicts。协议标签候选、对象范围候选和当前条件警告会显示 `语义冲突` marker，提醒用户当前标签或对象身份存在多个 owner。这个提示仍只解释风险，不改变 `linked-to-supertag`、tag facet、Prism executor 或 parser 输出。

M22.27 让 Contract Explorer 图谱也消费 semantic conflicts。契约关系图会显示“语义冲突”列，诊断页会列出 owner 到 owner 的冲突边和 conflict message。它和 Builder 一样只解释 owner 冲突，不改变 contract registry、parser registry 或 Prism 执行结果。

M22.31 让 Prism Builder 顶部固定显示当前语义摘要，并把条件拆成范围、面、字段和输出四层。标签和链接输入继续沿用 Obsidian 风格的 `#标签`、`!#排除标签`、`[[页面]]`、`![[排除页面]]` token，并在输入行下方显示带 owner/path/objectType/supertag/conflict metadata 的候选按钮。这只改善用户理解与输入体验，不改变 Prism executor、parser 输出或持久 schema。

M22.32 把 profile `debugTrace` 产品化为画像解释模块。当前对象、项目、人物、任务和钱包 profile 只在 `debug: true` 诊断模式下显示对象解析、数据来源、direct-link 纳入范围、协议 token owner 和少量纳入样本；普通视图保持业务内容优先。它解释 wallet/project profile 为什么纳入同一条记录，但不改变任何 profile 纳入规则。

M22.33 形成 [Projection Payload Split V1 RFC](../rfcs/projection-payload-split-v1.md)。当前 `walletSummary/personSummary/projectSummary/taskSummary` 仍保留 legacy flattened payload，Field Catalog 继续用 owner/applicability metadata 解释字段；未来 `projection-payload@2` 会把 `common` activity、`app.wallet`、`app.project`、`app.livingCost`、`facets` 和迁移期 `legacy` mirror 分层。M22.33 不改变 `PROJECTION_VERSIONS`、projection payload、parser/index schema 或 Prism 持久 schema；真正双写或迁移时必须先做 projection version 与 cache rebuild 决策。

M22.34 让 semantic conflict 从单一 warning 进入 policy/preflight。Application Contract 冲突现在分为 `fail`、`warn`、`shadowed`：破坏 objectType/supertag 唯一性的冲突会 fail；复用已有协议 token 的第三方 owner 会被标为 shadowed。External app package manifest 可声明 `semanticDefinitions`，loader 会在不执行外部脚本的前提下先与内置 owner 做预检；fail 阻断加载，warn/shadowed 作为 diagnostics 暴露。这仍不改变 parser 输出或对象选择 winner，只是在启用第三方语义前给出可治理边界。

M22.35 落地 Projection Payload Metadata Path。Projection field metadata 现在带有 `payloadPath` 和 `legacyFlattened`，能说明当前 flattened 字段未来在 `projection-payload@2` 中的位置，例如 `common.atomCount`、`app.wallet.currentBalance`、`app.project.expectedEffort`、`app.finance.day`、`app.livingCost.dailyAverage`。Profile、collection dataset 和 atom-query projection 读取路径接入兼容 adapter，可以读取 legacy flattened payload，也能把未来 V2 envelope 映射成当前字段视图。本阶段不写入 V2 envelope，不改变 `ProjectionRecord.payload` 当前形状，也不 bump `PROJECTION_VERSIONS`。

M22.36 优化 semantic boundary warning 展示。当前 3 个 warning 仍然保留为 warning，不被伪装成 pass；但报告会明确说明它们是已登记 compatibility debt，并按 residual register entry 分组显示 reason、migration target、token/objectType 和去重 evidence。strict mode 规则没有放松：新增未登记 parser object definition、parser protocol token 或 parser/core 业务残留仍会 fail。

M22.37 对齐 release line 口径。当前最新已签发 artifact 仍是 `dist/atom-1.3.0-rc.9.zip`，rc9 后续 M22 源码线若要产品化应进入 `1.3.0-rc.10`，不能覆盖 rc9 zip。当前 bundle budget 与 semantic boundary 都是 0 fail；warning 表示风险提示或已登记兼容债，不等于门禁未通过。

M22.38 执行该签发决策，将 rc9 后续 M22 的 metadata、Graph Query/preflight、Builder/Profile UI、projection adapter 与 boundary tooling 变化装入 `dist/atom-1.3.0-rc.10.zip`。这次签发只 bump plugin runtime version，继续保持 parser、index、projection persisted payload 与 Prism persisted schema 不变；真正的 `projection-payload@2` dual-write/rebuild 仍属于后续独立阶段。

M22.38 门禁闭环后，rc10 的 bundle 与 semantic boundary 都是 0 fail；bundle 的 runtime size warning 和 boundary 的 registered residual warning 均应保留为风险而不是失败。strict screenshot audit 在归档 rc10 diagnostics companion 后为 `COMPLETE`；该审计当前主要保证伴随证据存在并可散列追溯，深层 JSON version/source consistency 校验仍是 release tooling 的后续强化项。

M22.39 在 rc10 签发后的源码线上执行 `projection-payload@2` dual-write。七个内置 projection namespace 的 persisted payload 现在以 `common`、`app.<owner>`、`facets` 与迁移期 `legacy` mirror 分层，并提升相应 `PROJECTION_VERSIONS`；`AtomRuntime` 用通用 projection fingerprint 在启动时重建旧 flattened cache。Consumer、Query、Script 和 readonly extension API 仍通过 compatibility view 读取既有字段。这个变更不修改 parser/index/Prism 持久 schema，也不把 app 业务语义塞进 Core；因为 rc10 zip 已经签发，M22.39 必须由后续新 RC artifact 产品化。

M22.40 将上述 persisted projection 变化签发为 `dist/atom-1.3.0-rc.11.zip`，保留 rc10 为迁移前 artifact。rc11 的 release/install/acceptance/UI/performance 门禁已经闭环，钱包对象范围仍不自动排除项目链接。下一步仅应定义 `legacy` mirror 的兼容退出证据，并强化版本化 diagnostics companion 的自动一致性审计。

M22.41 完成 rc11 后的 evidence hardening：strict screenshot audit 不再把 diagnostics companion 的文件存在性当作充分证据，而会校验 runtime version、app export 时间/vault/index 快照、`projection-payload@2` schema、persisted-change flag 和七个 projection versions。当前 rc11 companion 在新门禁下通过，因此不需要重打安装包。`legacy` mirror 仍服务于 API/Query/Script/Consumer 兼容读取；只有在稳定读取面不再依赖 mirror、第三方迁移窗口明确且无 mirror 的升级/回滚证据齐备后才能移除。

M22.42 进一步把 `legacy` 退出讨论转成可执行 proof。`projectionPayloadOwnedView` 仅按 registry 声明的 `payloadPath` 读取 `common`、`app.*` 和 `facets`；七个内置 projection 的 declared fields 在删去 mirror 的测试 row 上都可读取。与此同时，inspection 会显示 `personSummary` 等 legacy-compatible row 中存在 `currentBalance`、`expectedEffort` 一类 mirror-only 历史泄漏，因此 stable readonly flattened surface 不能无迁移声明地切换。这个结论强化 app/core 所有权边界，而不改变钱包对象范围或 Prism direct-link 语义。

M22.43 对该门禁做了重新分类：Core 语义边界、declared-field owner path proof 和显式 owned read surface 均为 Go；默认 public compatibility surface 静默切换、persisted `legacy` mirror 删除和新 RC 签发仍为 No-Go。新增 `queryOwnedProjections()`、script `query.projectionsOwned()`、Query `projectionPayload: "owned"` 选项和 Consumer `ProjectionQueryService.queryOwned()`，让迁移调用方可显式读取 owner-owned payload；默认 `queryProjections()` / `query.projections()` / Query / Consumer 兼容读取继续返回 flattened view。

M22.44 将 mirror-only blocker 做成机器可读 inventory：`projection-mirror-only-inventory@1` 记录七个 builtin namespace 的兼容泄漏。当前 `financeDailySummary`、`financeCategorySummary`、`livingCostSummary` 没有 mirror-only 字段；`personSummary`、`projectSummary`、`taskSummary`、`walletSummary` 共有 48 个 namespace/field pair，全部是其他 namespace 已声明字段的旧 flattened compatibility 暴露，未发现完全未声明字段。这个结果支持后续做 compatibility deprecation policy，但仍不授权删除 persisted `legacy` mirror。

M22.45 将 compatibility deprecation policy 测试化：当前没有失败门禁，`semantic-boundary` 的 warning 是已登记语义兼容债，`bundle-budget` 的 warning 是 runtime bundle 接近上限但未超 fail 阈值。默认 flattened compatibility surface 继续稳定，显式 owned surface 是新调用方迁移首选；persisted `legacy` mirror 属于 deprecated persisted compatibility，只有完成 consumer audit、runtime adapter 或弃用窗口、projection version/rebuild、fresh/upgrade/rollback 和 release signoff 后才能进入删除实现。

M22.46 验证 runtime adapter 路线的覆盖范围：`projectionPayloadRuntimeCompatibilityView()` 只从 `common`、`app.*`、`facets` 派生 no-legacy flattened view，并用 `projection-runtime-compatibility-coverage@1` 对比 persisted `legacy`。当前 global summaries 已可脱离 mirror；object summary 仍有 48 个 compatibility field pair classified 为 `requires-persisted-legacy-mirror`。因此删除 `legacy` 前必须先改变 structured payload/version，或明确弃用这些 compatibility keys。

## 业务口径放在哪里

| 需求 | 推荐位置 |
| --- | --- |
| 通用 tag/link/date/number 筛选 | Prism Core |
| 钱包流水、贷款、还款、生活成本 | finance / wallet app contract、consumer、projection 或 app-owned preset |
| 项目成本、项目投入、项目状态 | project app 或 atom-script |
| 多跳关系查询 | 后续 graph query layer，不塞进 Prism V1 scope |
| 临时复杂分析 | `atom-script` |

多跳关系查询的第一版边界见 [Graph Query V1 RFC](../rfcs/graph-query-v1.md)。该 RFC 使用独立的 `graph-query@1` 名称、edge/direction/depth/budget 模型和路径 trace；`linked-to-current`、`linked-to-target`、`linked-to-supertag` 仍保持 direct-link 语义。M22.28 之后，第一版只读 runtime 已在 trusted `atom-script` 中以 `query.graph(spec)` 暴露，内置 `atom-object-link` 与 `source-evidence`。M22.30 又把 application contract 的 `resources.relations` 接入 `app-owned-relation` provider；Core 只执行 relation 声明、对象身份匹配、预算和 trace，不解释 relation 的业务含义。

## 当前案例

一条记录可以同时属于钱包范围和项目范围：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

如果使用 `scope: linked-to-supertag` + `target: 钱包`，这条记录会被包含，因为它直接链接了钱包对象。它同时链接项目对象并不表示钱包范围错误；是否排除项目相关记录属于 app 或脚本层的业务口径。

当前完整问题与优化路线见 `reports/current-semantic-system-full-optimization-audit-2026-05-27.zh.md`。
