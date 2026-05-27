# 当前语义系统问题与优化报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统。覆盖 parser、Atom/Object/Link/Tag、runtime contract、application contract、projection、consumer/profile、Prism、Query、Script、Builder UI、性能、扩展性、发布纪律与后续路线。

当前基线：

- Runtime：`atom@1.3.0-rc.9`
- Parser：`PARSER_VERSION = 1.0.2`
- Index：`INDEX_SCHEMA_VERSION = 4`
- Prism：`PRISM_SCHEMA_V1 = prism@1`
- 语义边界审计：`npm run audit:semantic-boundary` 当前为 `7/10 pass, 3 warning, 0 fail`
- 当前源码线已推进到 M22.23；M22.13-M22.23 多数是源码、metadata、trace、diagnostics 与测试改动，尚未刷新 release zip

## 一句话结论

当前语义系统的方向是正确的，不需要推倒重来。它已经形成了“Markdown 事实源 -> Parser 基础事实 -> Contract/App 解释 -> Projection/Consumer/Prism/Query/Script 消费”的结构。

真正的问题是：系统内部已经有不少正确边界，但 UI 表达、metadata 消费、动态扩展治理和发布证据还没有完全闭环。尤其是 parser 兼容 fallback 旧债、projection flattened payload、Builder 原生输入体验、linkRole/objectType 混淆、Graph Query app-owned relation provider 缺失和发布线未刷新，是当前最需要处理的几类问题。

核心原则仍应保持：

> Core 只提供通用事实模型、只读观察协议和可重建执行基础；App / Contract / Projection / Consumer / Script 拥有业务解释。Prism Core 不内置钱包、项目、贷款、还款、生活成本、项目成本等业务口径。

## 当前架构地图

```text
Markdown
  -> MarkdownParserRuntime
    -> SourceFileRecord
    -> ObjectRecord
    -> AtomRecord
    -> AtomLinkRecord
    -> AtomTagRecord
      -> Runtime Contract
        -> ExtensionRecord
      -> Application Contract
        -> semanticDefinitions / projection fields / maintenance / templates / views
      -> Projection Engine
        -> ProjectionRecord
      -> Consumer/Profile
        -> app dataset / profile debugTrace
      -> Prism
        -> source / scope / facet / condition / transform / measure / visual
      -> Query / Script
        -> declarative query / trusted-local JS composition
```

### 分层职责

| 层 | 当前职责 | 当前主要缺口 |
| --- | --- | --- |
| Markdown | 唯一事实源，承载链接、标签、协议文本和用户原文 | 用户写法自由，兼容压力全部传到 parser 和解释层 |
| Parser | 抽取基础事实、对象身份、链接、标签和兼容 protocol signal | 仍持有对象定义和业务协议词旧债 |
| Atom/Object/Link/Tag | 通用事实记录 | `linkRole`、`objectType`、`supertag`、普通 tag 在 UI 中容易混淆 |
| Runtime Contract | 把 atom/object 解释为 namespace extension | contract warnings 和 provenance 仍偏调试，不够用户化 |
| Application Contract | 声明 app-owned 语义、模板、资源、projection fields、maintenance | metadata 已有，但 parser/Builder/diagnostics 尚未完全闭环消费 |
| Projection | 可重建聚合和性能缓存 | flattened payload 仍混合通用字段、钱包字段和项目字段 |
| Consumer/Profile | 专业 app 页面稳定数据集 | debugTrace 已有，但还未产品化为普通用户解释面板 |
| Prism | 通用只读观察协议 | direct-link scope 容易被误解成业务范围；不能承载复杂 app 口径 |
| Query/Script | 声明式查询与复杂业务出口 | Graph Query read-only runtime 已进入 trusted script，pushdown parity 要持续守门 |
| Builder UI | 配置与解释语义链路 | 输入体验仍不够 Obsidian-native，sticky summary 和 owner chips 还需完善 |

## 当前成熟度

| 维度 | 成熟度 | 判断 |
| --- | --- | --- |
| 总体架构 | 中高 | 分层方向成立，事实与解释基本拆开 |
| Core 边界 | 中高 | semantic boundary audit 已阻止新增未登记越界；仍有 parser warning |
| Parser | 中 | 输出稳定，但默认对象定义和协议词仍在 parser 兼容层 |
| Application Contract | 中高 | app-owned semantic definitions、projection fields、maintenance 已具备 |
| Projection | 中 | metadata 收口明显，但 payload 物理结构仍混合 |
| Consumer/Profile | 中 | debugTrace 可解释部分纳入原因，但 UI 产品化不足 |
| Prism | 中高 | scope/facet/condition/trace/operator 已比较完整 |
| Builder UI | 中 | 类型条件、token 输入、trace 已有；原生建议和固定 summary 仍不足 |
| 性能 | 中高 | projection、cache、perf budget 基础成立；Graph Query 后续需大 vault 专项预算 |
| 扩展性 | 中 | app package 方向成立，但冲突策略和默认消费链未闭环 |
| 发布完成度 | 中 | 当前源码线强于 release zip；签发前需重新跑完整门禁 |

## 已落地的关键能力

| 能力 | 当前价值 |
| --- | --- |
| Prism 执行链路 | Builder 能显示 source -> scope -> facet -> condition -> measure 的基本顺序 |
| Prism sample trace | 样本记录能解释 scope/facet/condition 的纳入或排除原因 |
| Parser provenance trace | 能解释 atomType、日期、金额、linkRole 来自哪些 parser 规则 |
| Shared semantic operators | Prism/Query/Script 对日期当天、路径、空值、数值等比较语义已共享 |
| Object identity diagnostics | 对重复 basename、alias、同类重名对象有诊断基础 |
| Field Catalog V2 | 字段开始具备 namespace、owner app、适用范围和 stability |
| App-owned semantic definitions | wallet/person/project/task 对象定义与 protocol token owner 进入 contract metadata |
| Protocol token neutral provenance | 可从 app-owned token metadata 动态抽取 occurrence/provenance |
| Profile debugTrace | 钱包/项目 profile 能解释 direct-link 纳入和 protocol owner |
| Projection field metadata | wallet/project/finance/living-cost projection fields 已由 contract 与 runtime registry 对齐 |
| App-owned projection maintenance | finance projection maintenance 已从 `AtomRuntime` 迁到 app contract metadata |
| Semantic boundary audit | 新增未登记 parser/core 业务残留会 fail；当前只剩登记旧债 warning |
| Graph Query runtime | 多跳关系已定义独立 `graph-query@1`，read-only runtime 没有污染 Prism V1 direct-link scope |
| Parser provenance persistence decision | M22.29 已决策 provenance 继续保持派生 trace，暂不进入 AtomRecord/IndexedDB |

## 当前 P0 问题

### P0-1：Parser 兼容 fallback 仍是语义旧债

现状：

- M22.24 已让 `src/core/AtomRuntime.ts` 默认 parser object registry 消费 `ApplicationContractRegistry.semanticDefinitions()`。
- `src/parser/registries.ts` 仍保留 `createDefaultObjectRegistry()`，作为 parser 直接无参构造和 bootstrap compatibility fallback。
- `src/parser/markdown-parser.ts` 仍处理 `#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE`、`REPAY/还款` 等协议线索。
- M22.16 已证明 app-owned semantic definitions 可以生成等价 object registry；M22.24 已把 `AtomRuntime` 默认路径接上该 registry。

影响：

- App contract 已经成为 runtime 默认对象定义来源，但 parser fallback 表仍需要登记旧债。
- 新增协议词时，开发者仍可能直接改 parser，而不是走 app-owned metadata。
- 第三方 app package 的 object definition 动态注册、注销和冲突策略尚未闭环。

建议：

1. 保留 M22.24 的 runtime 默认消费路径，并继续用测试防回退。
2. 定义 semantic definition conflict policy：同 supertag 多 owner、同 objectType 多 supertag、同 alias 冲突如何诊断。
3. 设计第三方 app object definition 的动态注册/注销生命周期。
4. 再逐步把 parser protocol token 解释迁到 neutral token/provenance + contract interpretation。

### P0-2：Projection flattened payload 仍混合跨域字段

现状：

- `src/projection/builtin-projections.ts` 的 `objectSummaryProjection()` 同时计算通用对象活动、钱包余额、还款、项目期望投入等字段。
- M22.20-M22.22 已把这些字段的 owner metadata 补齐，但 payload 本身仍是 flattened。

影响：

- 用户在 Field Catalog 或 Builder 中看到字段时，容易误以为某字段适用于所有对象。
- 钱包字段和项目字段在同一 payload 附近，会削弱“App owns semantics”的边界。
- 后续如果直接删改 payload，会涉及 projection version 和兼容迁移。

建议：

短期：

- 保留 payload，不 bump projection version。
- 强化 Field Catalog 中 `ownerApp`、`applicabilityScope`、`applicableObjectTypes` 的展示。
- 对当前 source/object 不适用的 projection field 降权或折叠。

中期：

```text
objectActivitySummary
walletSummary
projectSummary
taskSummary
personSummary
```

拆分通用活动 summary 和 app-specific summary。拆分前必须做 `PROJECTION_VERSIONS` 决策。

### P0-3：Application Contract metadata 已建立，但消费链还不完整

现状：

- Contract 已提供 `semanticDefinitions()`、`projectionFields()`、`projectionMaintenance()`。
- Builder 已消费一部分 semantic metadata 和 projection field metadata。
- Profile trace 已消费 protocol owner。
- M22.24 已让 AtomRuntime 默认 parser object registry 消费 app-owned definitions。
- M22.25 已让 Contract diagnostics 报告 object/protocol semantic definition 冲突。
- M22.26 已让 Builder 标签/对象范围候选与当前条件 warning 显示 semantic conflict marker。
- M22.27 已让 Contract Explorer 图谱显示 semantic conflict chip 与 owner 冲突边。

影响：

- metadata 还没有成为全系统唯一的 semantic inventory。
- 用户在不同 UI 入口看到的 owner、字段、对象候选、协议 token 解释可能不完全一致。

建议：

- 让 Builder、diagnostics、parser factory、projection registry 都围绕 application contract inventory 汇聚。
- 继续扩大 contract semantic diagnostics：
  - same field id different meaning
  - projection namespace conflict
  - template/action id conflict
- 在 App Graph / Diagnostics 中显示语义 owner 与冲突状态。

### P0-4：Builder UI 仍不能连续解释“当前条件”

用户看到的问题本质上是信息层级不清：

- `链接到当前文件` 是 scope。
- `包含链接 [[华鼎装饰]]` 是 link facet。
- `linked-to-supertag target=钱包` 是对象身份范围。
- `linkRole=object/wallet/source` 是链接用途角色。
- 字段条件是 condition。

这些如果被压成一组 chips，就会让用户误以为它们是同一种过滤器。

建议 Builder 顶部固定 summary 改成三层：

```text
范围 scope：账单 -> 链接到当前文件 / 链接到钱包对象
面 facet：包含 #标签、排除 #标签、包含 [[链接]]
字段 condition：occurredAt 本月、amount < 0
```

同时要求：

- summary 固定在 modal 的头部，不随配置面板内部滚动。
- chips 可点击定位到对应配置区。
- linkRole 放入高级区，并明确命名为“链接用途角色”。
- `linked-to-supertag` 场景默认不要求用户理解 linkRole。

### P0-5：钱包/项目混合不是 Core scope 错误，但 UI 必须解释

标准语义：

```yaml
scope: linked-to-supertag
target: 钱包
```

含义是：筛出直接链接到钱包对象的 atom。

它不会自动排除同一条 atom 上的项目链接。例如：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

这条记录同时属于：

- 钱包对象范围，因为它链接了 `[[中国银行]]`。
- 项目对象范围，因为它链接了 `[[华鼎装饰]]`。
- 项目页面当前文件范围，如果当前文件是 `华鼎装饰.md`。

结论：

- 不应把 `linked-to-supertag=钱包` 改成自动排除项目。
- 如果业务目标是“钱包流水”，应保留。
- 如果业务目标是“排除项目成本的个人消费”，应由 app preset、consumer/projection 或 `atom-script` 加业务条件。
- Builder trace 应提示“该记录还同时链接了项目对象”，而不是让用户误判 scope 错。

## 当前 P1 问题

### P1-1：日期字段已经类型化，但仍需防回退

当前 `prism-condition-operators.ts` 已为 date 字段提供：

- 日期为
- 早于
- 晚于
- 日期区间
- 本月
- 最近 N 天
- 为空/不为空

这是正确方向。风险在于：

- 旧 Prism filter 参数仍可能把日期字段回读成 `contains`。
- 用户切换字段类型后，旧 operator/value 可能不再适用。
- Query/Script 新增 pushdown 时可能绕过共享 `semanticCompare()`。

建议：

- 字段切换时强制 `normalizePrismBuilderOperatorForField()`。
- 不适用的旧 operator 显示 warning，并自动迁移到当前类型默认 operator。
- 日期字段 UI 一律使用 date input 或 date range，不显示文本 contains。
- 每次新增 pushdown 都补 Prism/Query/Script parity test。

### P1-2：标签/链接输入仍不够 Obsidian 原生

目标体验应接近：

```text
#餐饮 #会议 !#转账
[[中国银行]]
[[04 钱包/中国银行|中国银行]]
```

当前 datalist/token 输入只是第一版。缺口：

- `#` 触发标签候选。
- `[[` 触发链接候选。
- 多标签、排除标签、空格、回车、逗号都要自然处理。
- 链接候选需要显示 path、alias、objectType、supertag、owner、match basis、候选数量。
- 保存时尽量保存稳定 path，展示时可显示 alias/短名。

建议：

- 做统一 `PrismTokenInputV2`。
- include/exclude 作为 token mode，不强迫用户记 `!` 或 `-` 语法。
- link token 必须保留 target path metadata，防止短链歧义。

### P1-3：Profile/Consumer debugTrace 需要产品化

当前 profile debugTrace 已能解释 direct-link 纳入和 protocol owner，但仍偏内部数据。

建议把它变成三种普通用户能读的解释：

- 该对象如何被识别：objectType、supertag、sourcePath、alias。
- 该记录为什么纳入：命中的 link、role、target object、protocol token。
- 该 summary 来自哪里：projection 命中、live fallback、样本数量、dirty 状态。

这对钱包页面、项目页面、人物页面都比纯 JSON debug 更有价值。

### P1-4：Graph Query 已有 read-only runtime，app-owned relation provider 未完成

Prism V1 的 `linked-to-current`、`linked-to-target`、`linked-to-supertag` 都应该保持 direct-link 语义。M22.28 已把多跳关系放进独立 `graph-query@1` runtime，并通过 trusted `atom-script` 暴露 `query.graph()`。

当前可用形态：

```ts
await query.graph({
  schema: "graph-query@1",
  start: { kind: "object", target: "04 项目/华鼎装饰.md" },
  traversal: { direction: "both", depth: 2, edges: [{ type: "atom-object-link" }] },
  budget: { maxDepth: 2, maxNodes: 500, maxEdges: 2000, timeoutMs: 50 },
  output: { kind: "atoms", includeTrace: true }
});
```

后续仍需要 app-owned relation provider、graph inspector 和大 vault 性能预算。没有路径 trace UI 前，不接入 Builder scope 下拉。

### P1-5：发布线与源码线不同步

当前源码线已包含 M22.13-M22.23 的 metadata/trace/maintenance 改造，但 release zip 仍是 `dist/atom-1.3.0-rc.9.zip` 这条 packaged runtime 证据线。

正式给用户验证前需要：

- runtime version/package 决策。
- `npm run typecheck`
- `npm test`
- `npm run audit:semantic-boundary`
- `npm run audit:release-package`
- `npm run audit:install-simulation`
- `npm run audit:acceptance-install`
- `npm run audit:perf-budget`
- UI 变更时跑 browser smoke 和 screenshot audit。

## 当前 P2 问题

### P2-1：第三方 app 语义冲突策略不足

后续扩展包会带来：

- 同 protocol token 多 owner。
- 同 supertag 不同 objectType。
- 同 projection namespace。
- 同 field id 不同含义。
- 同 action/template id。

建议：

- registry 层提供 conflict diagnostics。
- Builder 候选显示 package/app owner。
- 默认策略区分 `fail`、`warn`、`shadowed`。
- 第三方 package 必须声明 capability 和 semantic ownership。

### P2-2：Parser provenance 持久化已决策为暂不落库

M22.29 已决策：当前 parser provenance 继续保持派生 trace，不进入 AtomRecord 或 IndexedDB 持久事实层。这是短期正确选择，因为它避免 parser/index bump。

只有出现以下情况才考虑持久化：

- 用户要全库搜索 provenance，例如“找出所有因为 #记账 被识别成 bill 的记录”。
- profile/Builder trace 性能不足，临时派生开销太高。
- parser 兼容迁移需要对旧规则做长期审计。

一旦持久化，必须评估：

- `PARSER_VERSION`
- `INDEX_SCHEMA_VERSION`
- snapshot 兼容
- migration / rebuild 策略

## 关键语义判定标准

### `linkRole` 与目标对象身份

`linkRole` 是链接在 atom 中的用途角色：

- `source`：来源证据链接。
- `wallet`：账单兼容规则里的钱包角色，通常来自首个普通链接。
- `object`：普通对象链接。
- `unknown`：兜底。

目标对象身份来自：

- `objectType`
- `supertag`
- object source path/name/alias/basename match

所以：

- `linkRole=wallet` 不等于目标对象是钱包。
- `linkRole=object` 不等于目标对象是项目。
- 要表达“目标对象是钱包”，应使用 object identity scope，例如 `linked-to-supertag target=钱包`。

### `链接到当前文件` 与 `包含链接`

`链接到当前文件`：

- 是 scope。
- 依赖当前上下文。
- 复制到别的文件会变。

`包含链接 [[华鼎装饰]]`：

- 是 link facet。
- 是固定目标。
- 在 scope 后继续 AND 过滤。

当前文件正好是 `华鼎装饰.md` 时，两者常常接近，但仍不完全等价，因为 path、alias、basename、linkRole 和 context 都可能影响结果。

### 复杂业务口径的位置

| 需求 | 推荐位置 |
| --- | --- |
| 直接链接到钱包对象 | Prism Core scope |
| 包含/排除标签或链接 | Prism Core facet |
| 日期、金额、路径、空值条件 | Prism Core condition + shared operators |
| 排除项目成本的个人消费 | app preset / consumer / projection / script |
| 还款、贷款、生活成本分摊 | wallet/living-cost contract 或 projection |
| 项目成本归集 | project app / projection / script |
| 多跳关系 | graph-query@1 / script |

## 优化路线图

### Phase A：Parser 默认 object registry app-owned consumption

优先级：P0

当前状态：M22.24 已完成 `AtomRuntime` 默认路径切换；后续重点是第三方动态注册和冲突治理。

目标：

- `AtomRuntime` 默认 parser object registry 由 application contract semantic definitions 生成。
- `createDefaultObjectRegistry()` 只作为 parser 直接无参构造和 bootstrap compatibility fallback。
- 输出等价，不 bump parser。
- 第三方 object definition 后续能安全动态注册和注销。

验收：

- wallet/person/project/task 的 objectType、supertags、version 与旧默认表一致。
- 旧 fixture 解析结果不变。
- semantic boundary warning 中 parser object definition 项在 fallback 表最终收口后可以降级或关闭。

### Phase B：Builder 解释与原生输入 V2

优先级：P0/P1

目标：

- sticky semantic summary 固定在 modal header。
- source/scope/facet/condition 分层展示。
- `#` 和 `[[` 使用自定义 suggestion popover。
- token 显示 owner、path、objectType、supertag、match basis。

验收：

- 用户能看出“钱包对象范围”与“链接用途角色”不是同一件事。
- 多标签和排除标签可键盘完成。
- 重名链接不再只显示裸 label。

### Phase C：Projection payload 分层决策

优先级：P1

目标：

- 明确 `objectSummaryProjection()` 是否拆分。
- 如果不拆，给 flattened legacy fields 加更强的 payloadPath/legacyFlattened metadata。
- 如果拆，制定 projection version migration。

验收：

- 钱包字段不在项目场景中被暗示为项目字段。
- 项目字段不在钱包场景中被暗示为钱包字段。
- Field Catalog 与 runtime projection registry 对字段 owner 一致。

### Phase D：Profile trace 产品化

优先级：P1

目标：

- wallet/project/person/task profile 都能展示“为什么纳入”。
- trace 文案从调试 JSON 转为用户可读。
- 解释 projection/live source/fallback/dirty 状态。

验收：

- 对同一条同时链接钱包和项目的账单，钱包 profile 与项目 profile 都能解释自己的纳入依据。
- 不改变 profile 纳入业务口径。

### Phase E：Graph Query runtime

优先级：P2

目标：

- 在 trusted script 中提供 read-only `query.graph()`。
- 支持 depth、direction、budget、cycle handling、path trace。
- 保持 Prism V1 direct-link scope 不变。
- M22.28 已完成第一版；下一阶段补 app-owned relation provider 与 graph inspector。

验收：

- 多跳结果必须带路径解释。
- 超预算有明确截断或失败。
- 未有 trace UI 前不放进 Builder。

### Phase F：发布收口

优先级：P1

目标：

- 决定是否从 `1.3.0-rc.9` 源码线 bump 到新 runtime。
- 生成新 release package。
- 刷新 current-line evidence index。

验收：

- Typecheck、full tests、semantic boundary、install、acceptance、perf、UI smoke、screenshot audit 按变更范围完成。

## 不建议的修补方向

1. 不建议把 `linked-to-supertag target=钱包` 改成自动排除项目链接。
   - 这会把业务策略塞进 Prism Core。

2. 不建议让 `linkRole=wallet` 等同于目标对象是钱包。
   - role 是链接用途，目标身份是 objectType/supertag。

3. 不建议继续直接向 parser 添加 app 业务协议词。
   - 新协议应进入 app-owned semantic definitions 或 RFC。

4. 不建议把多跳关系藏进 Prism V1 scope。
   - 多跳必须有 graph schema、budget 和 path trace。

5. 不建议只靠文档解释 UI 混淆。
   - Builder/Profile 必须在界面里显示执行层级和纳入原因。

## 推荐下一步

最值得推进的顺序：

1. 第三方 object definition 冲突策略和动态注册生命周期。
2. Builder sticky summary + 原生 tag/link suggestion V2。
3. Profile debugTrace 用户化展示。
4. Projection payload 分层决策。
5. Graph Query read-only runtime。
6. 新 runtime/package 证据刷新。

这条路线的关键价值是：不扩大 Core 业务口径，不破坏 Markdown 兼容性，同时让语义来源、执行顺序、字段 owner 和结果纳入原因变得可检查、可解释、可扩展。

## 本次复核命令

已运行：

```text
npm run audit:semantic-boundary
```

结果：

```text
Semantic boundary audit passed: 7/10 pass, 3 warning
```

解释：

- 0 fail，说明当前没有新增未登记 Core/App 语义越界。
- 3 warning 是已登记迁移债：parser 默认对象定义、parser 协议词、parser frontmatter legacy residual。
- `AtomRuntime` 中 finance-specific projection maintenance residual 已由 M22.23 迁出。
