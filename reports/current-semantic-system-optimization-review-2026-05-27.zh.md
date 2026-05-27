# 当前语义系统优化点与问题总报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统。覆盖 Markdown Parser、Atom/Object/Link/Tag、Runtime Contract、Application Contract、Projection/Consumer、Prism、Query、Script、Builder UI、性能、扩展性、边界审计与发布路线。

当前基线：

- Runtime：`atom@1.3.0-rc.9` 源码线
- Parser：`PARSER_VERSION = 1.0.2`
- Index：`INDEX_SCHEMA_VERSION = 4`
- Prism：`PRISM_SCHEMA_V1 = prism@1`
- Packaged runtime：`dist/atom-1.3.0-rc.9.zip`
- 当前源码线已推进到 M22.23，但 M22.13-M22.23 后续 metadata/source 改动尚未刷新 release zip。

报告性质：当前语义系统审计与优化路线报告；不代表 final release 签发。

## 1. 总体判断

当前语义系统方向成立，不需要推倒重来。真正的问题不是“没有语义系统”，而是“语义已经分散在 parser、contract、projection、consumer、Prism、Builder 和 script 中，需要继续收口所有权、解释链和 UI 消费”。

当前最重要的架构原则仍然是：

> Core 提供通用事实模型、只读观察协议和可解释执行链。App / Contract / Projection / Consumer / Script 拥有业务解释。Prism Core 不内置钱包、项目、还款、贷款、生活成本等 app 口径。

这意味着用户截图里的钱包/项目混合问题，不能通过把复杂业务排除规则塞进 Prism Core 解决。`linked-to-supertag target=钱包` 的核心语义应保持为“筛出那些 link 目标对象的 supertag/objectType 是钱包的条目”。如果同一条账单同时链接钱包和项目，它同时属于两个对象上下文；是否排除项目相关账单，是 app preset、consumer/projection 或 JS 的业务口径。

## 2. 当前架构地图

```text
Markdown 文件
  -> Parser
    -> Source / Object / Atom / Link / Tag
      -> Runtime Contract
        -> Extension
      -> Application Contract
        -> semantic definitions / templates / views / projection resources
      -> Projection Registry / Projection Engine
        -> ProjectionRecord
      -> Consumer
        -> App profile / dataset / debugTrace
      -> Prism / Query / Script
        -> Builder / View / advanced analysis
```

### 分层职责

| 层 | 当前职责 | 当前问题 |
| --- | --- | --- |
| Markdown | 用户事实源，保存原始链接、标签、文本、协议片段 | 用户写法自由，parser 兼容压力高 |
| Parser | 抽取基础事实和兼容性 protocol/object signal | 仍保留 app 对象定义和协议词旧债 |
| Atom/Object/Link/Tag | 通用事实模型 | `tag/supertag/objectType/linkRole` 容易被 UI 混淆 |
| Runtime Contract | 把事实解释成 namespace extension | provenance 与 warning 还需更产品化 |
| Application Contract | 声明 app 拥有的对象定义、协议词、projection 字段、模板、视图 | metadata 已有，但消费链路仍不完整 |
| Projection/Consumer | 性能聚合、专业 profile、稳定读取口径 | legacy flattened payload 和 app-specific 字段仍混在一起 |
| Prism | 通用 source/scope/facet/condition/measure/visual | direct-link 语义容易被误认为业务范围 |
| Query/Script | 声明式查询与复杂业务逃生口 | Graph Query read-only runtime 已进入 trusted script，pushdown parity 要持续守门 |
| Builder UI | 让用户配置并理解语义链路 | 原生式标签/链接输入、sticky summary、owner chips 仍需增强 |

## 3. 当前成熟度

| 维度 | 成熟度 | 说明 |
| --- | --- | --- |
| 总体架构 | 中高 | 事实、解释、投影、观察、UI 已分层 |
| Core 边界 | 中高 | `audit:semantic-boundary` 已能阻止 Prism Core 继续吞 app 业务 |
| Parser | 中 | 输出稳定，但对象定义和协议词仍是兼容层旧债 |
| Application Contract | 中高 | app-owned semantic definitions 与 projection field metadata 已建立 |
| Projection | 中 | runtime metadata 开始收口，但 payload 物理结构仍是 legacy flattened |
| Consumer/Profile | 中 | debugTrace 已有，仍需面向用户产品化 |
| Prism | 中高 | trace、field catalog、typed condition、shared operators 已有 |
| Builder UI | 中 | 比纯表单强，但与 Obsidian 原生输入还有距离 |
| 性能 | 中高 | projection、sample trace、perf budget 基础成立；graph query 前需新预算 |
| 扩展性 | 中 | app package 方向成立，但第三方语义冲突策略不足 |
| 完成度 | 中 | 可用并可解释第一层，但距离“所有语义可追踪、可治理”仍有几轮切片 |

## 4. 最关键的语义边界

### 4.1 Scope、Facet、Condition 不同层

Prism 的顺序是：

```text
source -> scope -> facet include/exclude -> condition -> transform -> measure -> visual
```

因此：

- `链接到当前文件` 是 scope，目标来自当前文件上下文。
- `包含链接 [[华鼎装饰]]` 是 link facet，目标是固定链接。
- 两者同时使用是 AND；当前文件刚好是 `华鼎装饰.md` 时常常接近，但路径、alias、basename、context 和 linkRole 仍可能造成差异。
- `linked-to-supertag target=钱包` 是对象身份范围，不是钱包流水业务口径。

### 4.2 linkRole 不是目标对象身份

`linkRole` 表示这条链接在 atom 内承担什么用途，例如：

- `source`：`SOURCE:[[...]]` 来源证据链接。
- `wallet`：账单兼容规则里的首个普通链接角色。
- `object`：普通对象链接角色。

`objectType/supertag` 才表示目标页面身份，例如 `wallet/钱包`、`project/项目`。

所以：

- `linkRole=wallet` 不等于目标对象是钱包。
- `linkRole=object` 不等于目标对象是项目。
- 想筛“链接目标是钱包对象”，应使用 `linked-to-supertag target=钱包` 或未来更明确的 object identity scope。

当前 UI 的“链接角色：对象”容易被误读，建议在 `linked-to-supertag` 场景隐藏或降权 linkRole 控件；如果必须展示，则文案应写成“链接用途角色”，并在 trace 中显示来源。

### 4.3 同一条记录可以同时归属多个对象

示例：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

这条记录同时链接钱包对象和项目对象：

- 钱包页面可以把它纳入钱包 profile。
- 项目页面可以把它纳入项目 profile。
- Prism 钱包对象范围可以命中它。
- `includeLinks=[[华鼎装饰]]` 也可以命中它。

这是多对象事实，不是 linked-to-supertag 的核心错误。上层若要“钱包流水排除项目成本”，应放在 wallet/project app preset、projection、consumer 或 `atom-script`。

### 4.4 日期字段必须走类型语义

用户指出“日期包含”很奇怪，这个判断是对的。日期字段不应默认走 text contains。

当前方向：

- `occurredAt` 这类 timestamp 用 calendar-day 语义。
- `billDate` 这类 date-string 用 date-string 语义。
- Builder 对日期字段提供 `日期为/早于/晚于/区间/本月/最近 N 天/为空/不为空`。
- Query/Script/Prism 最终应回到共享 `semantic-operators`，避免同一日期条件三处结果不同。

## 5. 已经落地的关键优化

| 切片 | 价值 |
| --- | --- |
| Prism semantic chain | Builder 显示 source/scope/facet/condition/measure 执行顺序 |
| Prism sample trace | 样本记录能解释 scope、facet、condition、parser provenance |
| Shared semantic operators | Prism/Query/Script 的数值、日期、空值、路径比较语义对齐 |
| Object identity diagnostics | 同名对象、alias、basename 冲突和 match basis 可诊断 |
| Parser provenance trace | atomType、日期、金额、linkRole 来源可解释 |
| Semantic boundary audit | Prism Core/App 边界进入自动化门禁 |
| Semantic residual register | parser/core 旧业务残留有 reason 和 migration target |
| Field Catalog V2 metadata | 字段有 namespace、owner app、适用范围、稳定性 |
| App-owned semantic definitions | app/contract 声明对象定义和协议词 owner |
| Consumer/Profile debugTrace | profile dataset 可解释对象解析、direct-link 纳入、projection/live source |
| Parser semantic object registry prototype | app-owned object definitions 可生成 parser registry 等价结果 |
| Protocol token neutral provenance | app-owned protocol metadata 可抽取 occurrence/value/owner |
| Builder metadata consumption | 标签/对象范围候选开始显示 app-owned owner metadata |
| Profile debugTrace protocol owner | profile trace 逐条显示 `#记账/BILL/SOURCE` 等 token owner |
| Parser provenance persistence decision | provenance 已决策继续保持派生 trace，不进入 AtomRecord/IndexedDB |
| Projection ownership field metadata | wallet/project projection-facing 字段 owner 进入 app contract |
| Projection registry field metadata | runtime projection definition 也能暴露字段 metadata，与 contract 常量共用 |
| Global projection field metadata | finance daily/category 与 living-cost summary 字段 metadata 已补齐 |
| App-owned projection maintenance | finance projection maintenance 已从 `AtomRuntime` 迁到 app contract metadata |

## 6. 当前 P0 问题

### P0-1：Parser 兼容层旧债还没真正迁出

当前 parser 仍保留：

- 对象定义：`wallet/person/project/task`
- 协议词：`#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款`

这些已经被 residual register 和 application contract metadata 管起来了。M22.24 已把 `AtomRuntime` 默认 parser object registry 切到 app-owned definitions；剩余债务是 parser 直接无参 fallback、协议词解释和第三方 object definition 冲突策略。

建议路线：

1. 保持当前 parser 输出兼容，不立即 bump `PARSER_VERSION`。
2. 在 parser runtime factory 层增加可选 app-owned registry 输入。
3. 用 fixture 证明 app-owned registry 与默认 registry 完全等价。
4. 定义 conflict policy 后，再考虑把默认 registry 从 parser 内部迁出。

### P0-2：Application Contract metadata 消费还未闭环

当前 contract 已有：

- semantic object definitions
- protocol token ownership
- projection resource fields

但消费仍分散：

- Builder 只消费部分 tag/object/projection metadata。
- Profile trace 消费 protocol owner，但 UI 产品化不足。
- Parser 默认路径尚未消费 app-owned object definitions。
- Projection registry 已开始暴露 fields，finance daily/category/living-cost 已由 M22.22 补齐；maintenance ownership 已由 M22.23 迁到 app contract，下一步是 payload 分层。

建议：把 application contract 从“声明文件”推进成全系统语义 inventory。Builder、parser factory、projection registry、diagnostics 都从这里或 app domain 常量消费，不再各自猜测。

### P0-3：Projection payload 仍是 legacy flattened

M22.20-M22.22 已解决字段 owner metadata 的来源问题，并补齐 finance/living-cost summary fields，但没有改变 `objectSummaryProjection()` payload：

- wallet 字段仍在 object summary payload 中。
- project 字段仍在 object summary payload 中。
- 通用 activity 字段与 app-specific 字段物理上仍相邻。

短期可接受，因为 payload 改动会影响 projection version 和兼容数据。但长期应拆：

```text
objectActivitySummary
walletSummary
projectSummary
taskSummary
personSummary
```

或者至少增加 `payloadPath`、`legacyFlattened`、`applicability`，让 Field Catalog 和 UI 不把跨域字段当成当前对象的固有字段。

### P0-4：用户级解释仍不够连续

系统内部已经能解释不少信息，但用户看到的还不够连贯：

- Builder 有 sample trace，但 chip/header 未系统展示 owner。
- Profile 有 debugTrace，但仍偏调试数据。
- 当前条件 summary 没有完全表达“scope/facet/condition 的层级”。
- linkRole 的来源还需要在 UI 文案中更明确。

建议把解释做成三层：

1. 顶部固定 summary：当前 source/scope/facet/condition 一句话。
2. 记录级 trace：为什么这条进入或被排除。
3. 字段/token/object owner：这个字段、协议词、对象定义由谁拥有。

### P0-5：Builder 原生输入体验割裂

用户期望像 Obsidian 一样输入：

- `#餐饮 #会议 !#转账`
- `[[中国银行]]`
- `[[04 钱包/中国银行|中国银行]]`

当前 token/datalist 只是第一步。真正需要的是自定义 tag/link suggestion popover：

- `#` 触发标签建议。
- `[[` 触发链接建议。
- 候选显示 path、alias、objectType、supertag、owner、match basis。
- include/exclude 用 token chips 表达，不要求用户记分隔符。
- 多标签和排除标签都能通过键盘完成。

## 7. P1/P2 问题

### P1-1：Sticky summary 需要容器级验收

当前 sticky 行为应该明确固定在 Builder 配置面板顶部，而不是被内部滚动带走。建议结构：

```text
modal header
sticky semantic summary
scrollable two-pane body
footer actions
```

验收不只看 CSS，应加 browser/visual 检查：滚动配置区后 summary bounding box 不变，且不遮挡字段下拉、popover 或预览区域。

### P1-2：条件 builder 仍需强化类型守卫

字段类型切换时：

- text operator 不应继续套在 date 字段上。
- date range 应转成两个 date input。
- enum multi 应显示多值 token。
- path 字段应显示 path/folder 操作符。
- 旧参数不适用时给 warning，而不是静默解释。

### P1-3：Graph Query read-only runtime 已落地，relation provider 待扩展

M22.8 已有 RFC，M22.28 已交付第一版 runtime API。多跳关系不应塞进 Prism V1 direct-link scope；当前通过 trusted `atom-script` 暴露 `query.graph()`。

已落地：

1. trusted `atom-script` `query.graph()`。
2. explicit edge allowlist、direction、depth、budget、cycle handling。
3. `includeTrace=true` 返回 path trace。
4. Prism 文件静态守卫不 import Graph Query runtime。

后续：

1. app-owned relation provider。
2. graph inspector / Script debug panel。
3. 没有路径 trace UI 前，不接入 Builder scope 下拉。

### P1-4：第三方 app 语义冲突策略不足

未来 app/package 可能冲突：

- 同 protocol token 不同 owner。
- 同 supertag 不同 objectType。
- 同 projection namespace。
- 同 field id 不同含义。
- 同 template/action id。

需要 contract registry diagnostics 输出 fail/warn/shadow 策略，并在 Builder/diagnostics 中显示 package id 和 owner。

### P2-1：发布线与源码线未完全对齐

当前 packaged runtime 仍是 `dist/atom-1.3.0-rc.9.zip`。M22.13-M22.23 已有 source-level metadata、debugTrace、helper、Builder metadata 和 projection maintenance ownership 改动，但没有刷新 release zip。

正式签发前必须重新决定：

- 是否 bump runtime version。
- 是否 build/release/package。
- 是否刷新 acceptance vault、install simulation、perf、UI smoke、screenshot gates。

## 8. 路线图

### Phase A：解释链产品化

优先级：P0

交付：

- Builder chips 显示 protocol/object/projection owner。
- Profile debugTrace 从 JSON 转成可读“纳入原因/排除原因”。
- linkRole 来源、对象身份、field source 三者同屏解释。

验收：

- 能解释某条项目相关账单为什么出现在钱包范围。
- 能看出 `linkRole=object` 只是链接用途角色，不是目标对象类型。

### Phase B：App-owned metadata 消费闭环

优先级：P0

交付：

- Parser runtime factory 可选消费 app-owned object definitions。
- Builder object/tag/link candidates 统一来自 semantic definitions + index。
- Projection registry 所有 builtin summaries 都声明 fields（M22.22 已覆盖当前内置 summaries）。
- Contract diagnostics 增加 semantic conflict report（M22.25 已覆盖 object/protocol semantic definitions；M22.26 已接入 Builder 候选与当前条件警告；M22.27 已接入 Contract Explorer 图谱）。

验收：

- 新 object definition 不直接改 parser 表。
- 新 protocol token 不绕过 app contract。
- Field Catalog 不把 app-specific 字段误标成通用字段。

### Phase C：Builder 原生输入 V2

优先级：P1

交付：

- 自定义 tag/link popover。
- include/exclude token chips。
- path/alias/objectType/supertag/match basis 展示。
- sticky summary browser/visual gate。

验收：

- 标签和链接输入接近 Obsidian 原生体验。
- 多标签、排除标签、重名链接可无歧义操作。

### Phase D：Projection payload 分层

优先级：P1

交付：

- `objectActivitySummary` 与 app-specific summary 物理分层方案。
- `legacyFlattened`/`payloadPath` metadata。
- projection version decision。

验收：

- 钱包视图不把项目字段当钱包字段。
- 项目视图不把钱包字段当项目字段。

### Phase E：Graph Query runtime

优先级：P2

交付：

- `query.graph()` trusted script facade 已完成。
- edge/direction/depth/budget/cycle/path trace 已完成。
- project -> bill -> wallet fixture 已覆盖；app-owned relation fixture 留到下一阶段。

验收：

- Prism V1 direct-link scope 不变。
- 多跳结果必须有路径解释。

### Phase F：发布收口

优先级：P1

交付：

- runtime version/package 决策。
- build、typecheck、test、semantic boundary、release package、install、acceptance、perf、UI smoke、screenshot 全量证据。
- current-line evidence index 与 release artifact 对齐。

## 9. 不建议做的修补

1. 不建议把 `linked-to-supertag target=钱包` 改成自动排除项目链接。
   - 这会把项目/钱包业务口径写死进 Prism Core。

2. 不建议让 `linkRole=wallet` 等同于目标对象是钱包。
   - role 是链接用途；目标身份是 objectType/supertag。

3. 不建议继续向 parser 直接添加新业务协议词。
   - 新协议词应先进入 app-owned semantic definitions 或 RFC。

4. 不建议把多跳关系藏进 Prism V1 scope。
   - 多跳需要 graph query schema、预算和 path trace。

5. 不建议只靠文档解释 UI 混淆。
   - Builder/Profile 必须直接显示当前执行语义和匹配原因。

## 10. 建议下一步

最合理的下一步不是扩大 Prism Core，而是继续推进四件事：

1. Builder 原生输入 V2：让标签、排除标签、链接输入和 Obsidian 原生写法靠近。
2. Builder/Profile 解释产品化：chips/header/trace 显示 owner、scope/facet/condition 层级和 linkRole 来源。
3. Projection payload 分层：metadata 已覆盖当前内置 summaries，下一步规划 `legacyFlattened/payloadPath` 与 version decision。
4. Parser app-owned registry 默认消费原型：在不改变 parser 输出的前提下，让 app-owned semantic definitions 真正成为 parser 输入。

这条路线保留 Markdown 兼容性，同时把语义系统从“能跑、能解释一部分”推进到“边界清楚、来源可追踪、扩展可治理”。

## 11. 本次验证

已运行：

```text
npm run typecheck
node --test --import tsx tests\projection-engine.test.ts tests\application-contracts.test.ts tests\current-line-evidence-index.test.ts
npm run audit:semantic-boundary
npm test
git diff --check
```

结果：

- Typecheck：pass。
- 语义目标测试：12/12 pass。
- Semantic boundary audit：7/10 pass、3 warning、0 fail。
- Full test suite：285/285 pass。
- `git diff --check`：退出码 0；仅有当前工作区既有 LF/CRLF 提示。
