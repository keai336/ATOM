# 当前语义系统完整问题与优化报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统。覆盖 Markdown Parser、Atom/Object/Link/Tag、Runtime Contract、Application Contract、Projection/Consumer、Prism、Query/Script、Graph Query、Prism Builder UI、性能、扩展性、完成度、发布纪律和后续目标。

当前基线：

- Runtime 当前签发线：`atom@1.3.0-rc.11`；M22.39 payload/rebuild 变化已由 M22.40 装入新 artifact。
- Parser：`PARSER_VERSION = 1.0.2`。
- Index：`INDEX_SCHEMA_VERSION = 4`。
- Prism：`PRISM_SCHEMA_V1 = prism@1`。
- M22 已推进到：M22.46 Projection Payload Runtime Compatibility Adapter Coverage；packaged runtime 仍为 M22.40 签发的 rc11。
- 当前 packaged runtime 为 `dist/atom-1.3.0-rc.11.zip`；rc10 保留为不包含 M22.39 persisted payload 变化的历史 artifact。

## 1. 总体判断

当前语义系统的主方向正确，不需要推倒重来。系统已经形成了可持续扩展的分层：

```text
Markdown 事实源
  -> Parser 抽取基础事实
    -> Atom / Object / Link / Tag 通用事实模型
      -> Runtime Contract / Application Contract 声明语义 owner
        -> Projection / Consumer / Prism / Query / Script 消费事实
          -> Builder / App View / Dashboard 呈现和解释
```

真正的问题不是“没有语义”，而是语义已经分布在多个层级，但还没有完全做到所有权统一、执行过程连续可见、UI 心智一致、第三方扩展可治理。

核心原则应该继续保持：

> Core 只提供通用事实模型、只读观察协议、查询基础设施和可重建缓存。App / Contract / Projection / Consumer / Script 拥有业务解释。Prism Core 不内置钱包、项目、贷款、还款、生活成本、项目成本等复杂业务口径。

这也是当前用户案例的关键结论：`linked-to-supertag target=钱包` 的语义是“筛选直接链接到钱包对象的 atom”。同一条账单同时链接钱包和项目，是合法的多对象事实。是否排除项目成本，不属于 Prism Core 的默认语义，应由 app preset、consumer/projection 或 `atom-script` 表达。

## 2. 成熟度矩阵

| 维度 | 成熟度 | 当前判断 |
| --- | --- | --- |
| 总体架构 | 中高 | Markdown 事实源、可重建缓存、合同解释层、观察层已分开 |
| Core 边界 | 高 | semantic boundary audit 已能阻止新增未登记业务残留；warning 已分组展示为登记兼容债 |
| Parser | 中 | 输出稳定，但协议词、fallback object registry 仍是兼容旧债 |
| Application Contract | 中高 | semantic definitions、projection fields、maintenance、conflict diagnostics 已建立 |
| Projection | 高 | `projection-payload@2` dual-write/rebuild 已由 rc11 签发；M22.42 已证明 declared fields 可脱离 mirror 读取，M22.43 已新增显式 owned 读取 surface，M22.44 已机器可读盘点 mirror-only 字段，M22.45 已固化 compatibility deprecation policy，M22.46 已证明当前 no-legacy runtime adapter 对 object summary 仍不完整；后续只在真实迁移或发版前处理 writer/version 或 deprecation window 与 removal signoff |
| Consumer/Profile | 中高 | debugTrace 已产品化为 debug-only 画像解释；更深的排除/差异解释仍可继续补 |
| Prism | 中高 | direct-link scope、typed condition、sample trace、shared operators 已落地 |
| Query/Script | 中高 | 适合作复杂业务出口；Graph Query read-only runtime 已进入 trusted script |
| Graph Query | 中高 | runtime 有 atom-object/source-evidence edge；app-owned relation provider 已有 object-prop 第一版，graph inspector 和 object-object provider 待补 |
| Builder UI | 中高 | 固定语义摘要、typed filters、tag/link token input 与候选按钮已落地；更深的 editor-level suggestion 仍待补 |
| 性能 | 中高 | projection/cache/perf budget 基础存在；Graph Query 和 suggestion 需要专项预算 |
| 扩展性 | 中高 | app package 方向正确；M22.34 已给第三方 semanticDefinitions 增加 fail/warn/shadowed preflight，projection/action/view 级冲突仍待扩展 |
| 发布纪律 | 高 | M22.40 已将 M22.39 签发为 rc11 并保留 rc10 历史 artifact；M22.41 已把 diagnostics companion 内容一致性纳入 strict audit |

## 3. 已落地的关键能力

| 能力 | 状态 | 价值 |
| --- | --- | --- |
| 语义词典 | 已有 | 定义 atom/object/tag/supertag/objectType/linkRole/scope/facet/condition |
| Builder 执行链路 | 已有 | 显示 source -> scope -> facet -> condition -> transform/measure |
| Prism sample trace | 已有 | 样本记录能解释 scope/facet/condition 纳入或排除 |
| Parser provenance trace | 已有 | 日期、金额、atomType、linkRole 来源可解释 |
| Shared semantic operators | 已有 | Prism/Query/Script 日期、空值、路径、数值比较语义对齐 |
| Object identity diagnostics | 已有 | 同名对象、重复 alias、basename 匹配依据可诊断 |
| Field Catalog V2 metadata | 已有 | 字段有 namespace、owner app、适用范围、stability |
| App-owned semantic definitions | 已有 | wallet/person/project/task 与 protocol token owner 进入 contract |
| Protocol token neutral provenance | 已有 | 可从 app-owned token metadata 动态抽取 occurrence/value/owner |
| Builder metadata consumption | 已有第一层 | 标签候选和对象范围候选显示 owner metadata |
| Profile debugTrace protocol owner | 已有 | Profile trace 能解释 `#记账/BILL/SOURCE` owner |
| Projection field metadata | 已有 | wallet/project/finance/living-cost 字段 owner 与 runtime registry 对齐 |
| Projection payload V2 migration | 已有第一批实现 | 七个内置 namespace 已写入 envelope/legacy mirror，启动时按 projection fingerprint 重建旧 cache，兼容读取路径保留 flattened surface |
| Projection public compatibility migration surface | 已有第一版 | Extension API、Script、Query、Consumer 均有显式 owned 读取入口；默认 compatibility surface 不变 |
| Projection mirror-only inventory | 已有 | `projection-mirror-only-inventory@1` 盘点 48 个 namespace/field compatibility leak，0 个完全未声明字段 |
| Diagnostics companion consistency gate | 已有 | strict screenshot audit 校验 runtime/source/app-output snapshot/V2 schema/projection versions，阻止过期或伪报 evidence 被误接受 |
| Projection owned-field compatibility proof | 已有 | 七个 builtin namespace 的 declared fields 可按 `payloadPath` 在无 mirror V2 row 中读取；mirror-only 历史暴露可被识别 |
| App-owned projection maintenance | 已有 | finance projection maintenance 从 Core 迁到 app contract metadata |
| Parser app-owned object registry runtime | 已有 | AtomRuntime 默认 parser object registry 消费 contract semantic definitions |
| Semantic conflict diagnostics | 已有第一层 | Contract diagnostics / Builder / Explorer 能显示 semantic owner 冲突 |
| Semantic boundary warning polish | 已有 | 3 个已登记 warning 按 residual entry 分组，显示 reason、migration target 与去重 evidence |
| Graph Query runtime | 已有第一版 | 独立 `graph-query@1`，不污染 Prism V1 direct-link scope |
| Parser provenance persistence decision | 已决策 | provenance 保持派生 trace，暂不进 AtomRecord/IndexedDB |

## 4. 关键语义判定

### 4.1 钱包范围为何会出现项目记账

标准语义：

```yaml
scope: linked-to-supertag
target: 钱包
```

含义是：

1. 找到 `objectType=wallet` 或 `supertag=钱包` 的对象。
2. 用这些对象的 `sourcePath/name/alias/basename` 作为链接目标候选。
3. 筛选直接链接这些钱包对象的 atom。

它不是：

- 不是“钱包流水业务口径”。
- 不是“排除所有项目相关记录”。
- 不是 `linkRole=wallet`。
- 不是多跳关系查询。

示例：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

这条记录直接链接 `中国银行`，所以属于钱包对象范围。它也直接链接 `华鼎装饰`，所以也属于项目对象范围。这不是 Core 错误，而是同一事实被多个对象关联。

如果业务目标是“钱包流水但排除项目成本”，应写成 app/JS 口径，例如：

- scope：直接链接钱包对象。
- exclude：项目对象链接或项目成本标签。
- condition：账单金额/日期/标签。
- output：按日期、钱包、分类聚合。

不建议把这个规则写进 Prism Core，因为不同财务视图对“项目相关”可能有不同处理：有的要排除，有的要保留，有的要单独拆栏。

### 4.2 `linkRole` 与目标对象身份不是一回事

`linkRole` 表达链接在 atom 内的用途：

- `wallet`：账单兼容规则中的钱包角色，通常来自 bill atom 首个普通链接。
- `object`：普通对象链接。
- `source`：`SOURCE:[[...]]` 证据链接。
- `unknown`：兜底。

目标对象身份来自 object registry：

- `objectType`
- `supertag`
- `sourcePath`
- `name`
- `aliases`
- `basename`

所以：

- `linkRole=wallet` 不等于目标对象一定是钱包。
- `linkRole=object` 不等于目标对象一定是项目。
- “筛选链接对象的 supertag 是钱包”应使用 object identity filter，即 `linked-to-supertag target=钱包`。

UI 层应把“链接角色”改为“链接用途角色”，并在普通用户场景默认降权；当用户选择对象标签范围时，优先展示“目标对象类型/标签”，而不是先展示 role。

### 4.3 `链接到当前文件` 与 `包含链接 [[华鼎装饰]]`

`链接到当前文件` 是 scope：

- 依赖当前打开文件。
- 复制到别的文件后含义变化。
- 在执行链路中先裁剪全集。

`包含链接 [[华鼎装饰]]` 是 facet filter：

- 目标固定。
- 在 scope 之后继续过滤。
- 与 scope 同时存在时是 AND。

当前文件恰好是 `华鼎装饰.md` 时，两者结果可能接近，但它们仍不是同一个概念。一个是上下文范围，一个是固定链接条件。

### 4.4 日期字段不能回退到文本 contains

日期字段应该使用类型化操作符：

- 日期为。
- 早于 / 晚于。
- 日期区间。
- 本月。
- 最近 N 天。
- 为空 / 不为空。

`contains` 只适合文本字段。日期字段使用“包含”会破坏用户心智，也容易导致 Prism/Query/Script 结果分裂。当前 `prism-condition-operators` 已按字段类型提供日期 operator，后续要继续保证旧 block 反序列化、字段切换、fallback field 都不会把 date 降级为 text contains。

### 4.5 标签/链接输入应该像 Obsidian 原生操作

目标体验：

```text
#餐饮 #会议 !#转账
[[中国银行]]
[[04 钱包/中国银行|中国银行]]
```

当前 token parser 已支持 `#tag`、`!#tag`、`[[link]]`、`[[link|alias]]` 和多分隔符，但 UI 还不够原生：

- `#` 应触发 tag suggestion。
- `[[` 应触发 link suggestion。
- 排除模式应有明确 chip，而不是只靠 `!`。
- 链接候选应显示 path、alias、objectType、supertag、owner、match basis、候选数量。
- 存储应使用稳定 path，展示可用短名或 alias。

## 5. P0 问题

### P0-1：用户级解释链仍不连续

已有能力分散在 Prism trace、parser provenance、profile debugTrace、field metadata、semantic conflicts 中，但普通用户还不能在一个地方连续看到：

- 当前范围是什么。
- 哪个 link / target / objectType 命中。
- 哪个 tag / link / field condition 生效。
- 字段来自哪个 owner/app/projection。
- 一条记录为什么进入钱包视图，又为什么也和项目相关。

优化方向：

- Builder 顶部固定 summary，按 scope/facet/condition/output 分层。
- 每个 chip 可点击定位到配置区。
- Preview trace 把 parser provenance、object identity、field owner 合并展示。
- Profile 页面把 debugTrace 产品化，不只给开发者看 JSON 风格数据。

### P0-2：Builder 原生输入 V2 尚未闭环

当前已有 token 化输入，但体验仍割裂。多标签、排除标签、链接候选、路径消歧、owner 展示应统一成一个输入组件，而不是多个普通文本框和候选按钮。

优化方向：

- 提供 `PrismTokenInputV2`。
- 支持 tag/link 两种 grammar。
- 支持 include/exclude token mode。
- 支持键盘选择、回车确认、退格删除 chip。
- 使用当前 vault 的 tag/link/object identity suggestion。
- 显示 objectType/supertag/owner/conflict/match basis。

### P0-3：类型感知过滤必须继续硬化

已经有 typed operators，但风险仍在：

- 旧 block 反序列化后 operator 与字段类型不匹配。
- 字段切换时旧 operator 残留。
- unknown/fallback 字段被误判为 text。
- enum/list 多值输入不够原生。
- path 字段没有充分暴露 folder/prefix 语义。

优化方向：

- 字段切换强制 `normalizePrismBuilderOperatorForField()`。
- Date 字段永不显示 contains。
- Number 字段永不显示 contains。
- Enum/list 使用 token mode。
- Path 使用 `underFolder` / `startsWith` / exact link-style suggestion。
- Prism/Query/Script 每新增 pushdown 都补 parity test。

### P0-4：Application Contract 还没有成为唯一语义 inventory

Application Contract 已拥有 semantic definitions、projection field metadata、maintenance metadata 和 conflict diagnostics，但消费链还没有完全闭环。

剩余问题：

- Builder 只消费了部分 metadata。
- App Graph / Package Graph 对 semantic owner/conflict 展示不足。
- 第三方 app 动态注册、注销、冲突 policy 还不完整。
- protocol token owner 已可解释，但 parser 默认协议识别仍是兼容路径。

优化方向：

- Contract Registry 输出完整 semantic inventory。
- App Graph 显示 object/protocol/projection/action owner。
- Builder/Profile/Diagnostics 统一消费 owner/conflict metadata。
- 第三方 package 安装前做 semantic conflict preflight。

### P0-5：Graph Query app-owned relation provider 已落地，解释 UI 与 provider 扩展待补

M22.28 已经有 `graph-query@1` read-only runtime，支持：

- `atom-object-link`
- `source-evidence`
- direction/depth/budget/cycle handling
- path trace
- trusted `query.graph(spec)`

M22.30 已补齐第一版 `app-owned-relation` provider：

- application contract 可通过 `resources.relations` 声明 relation。
- `ApplicationContractRegistry.relations()` 输出 owner/namespace/relation/from/to/source metadata。
- Graph Query 可通过 `{ relations }` 注入 provider，生成 `app-owned-relation` edge。
- trusted `atom-script query.graph()` 默认消费 runtime application contracts 的 relations。

剩余优化方向：

- 扩展 provider 来源：projection resource 或 app-owned relation table。
- Graph Query trace 显示 relation owner、namespace、basis。
- 设计 graph inspector，让用户能查看关系路径。
- 补 `object-object-relation` provider 或明确保持 app-owned relation 为主。
- 没有 trace UI 前，不把 graph traversal 接入 Prism scope 下拉。

### P0-6：Release/source/evidence 线需要周期性收口

M22.38 已把 rc9 后源码切片统一签发到 rc10，消除了“源码线已交付、release zip 尚未包含”的证据断层。

当前没有 blocking gate failure。`audit:bundle-budget` 的 runtime bundle 是 warn 而不是 fail，`audit:semantic-boundary` 的 3 个 warning 是已登记兼容债；两者 strict 模式退出码均为 0。签发中曾有三类红灯：ASCII escaped bundle 确为硬上限失败并以 UTF-8 输出修复；并发 performance run 为测量污染且独立重跑通过；UI screenshot 首次失败只缺 rc10 diagnostics companion，补齐后为 `COMPLETE`。M22.41 进一步确认旧 screenshot companion 判据过弱而非现有 evidence 错误：新 strict 校验下当前 rc11 companion 仍为 `COMPLETE`，同时错误 version/snapshot/V2 declaration 会被自动拒绝。后续汇总应把 warning 写成“通过但带风险提示”，不能写成“门禁未通过”。

优化方向：

- 行为变更到一个阶段后，统一做 runtime version/package decision。
- 重新跑 release package、install simulation、acceptance vault install、perf budget、UI smoke、screenshot audit。
- current-line evidence index 标清“源码线已交付”和“release artifact 已包含”。

## 6. P1 问题

### P1-1：Projection payload V2 已签发且 owned migration surface 已落地，但 removal signoff 尚未完成

M22.39 已根据 `docs/rfcs/projection-payload-split-v1.md` 将七个内置 namespace 的 persisted payload 改为 `projection-payload@2` envelope，并通过 projection fingerprint 启动重建旧 cache。当前分层为：

- `common`：通用 object activity 字段。
- `app.wallet` / `app.project` / `app.finance` / `app.livingCost`：业务 owner 字段。
- `facets`：对象字段面。
- `legacy`：迁移期 flattened mirror。

本阶段已提升 `walletSummary/personSummary/projectSummary/taskSummary/financeDailySummary/financeCategorySummary/livingCostSummary` 的 projection versions，并保持 Consumer、Query、Script、readonly extension API 兼容读取。剩余问题转为：

- M22.40 已将当前 payload/rebuild 行为签发到 rc11 installation artifact；rc10 zip 继续只代表 M22.38。
- M22.41 已给 `legacy` mirror 退出设定 No-Go 门槛；M22.42 又证明七个 namespace 的 declared fields 已能按 owned path 在无 mirror row 上读取。
- M22.42 同时实证 stable flattened surface 中仍存在 mirror-only 历史字段，因此 `legacy` mirror 暂不能移除；M22.43 已把门禁重新分类为 public compatibility/removal gate，并为 Extension API、Query、Script、Consumer 增加显式 owned 读取入口。M22.44 已完成 mirror-only inventory：48 个 namespace/field pair 都是其他 namespace 已声明字段的 compatibility leak，0 个完全未声明字段。M22.45 又确认当前没有自动化 fail；warning 是已登记兼容债或容量预警。M22.46 已证明当前 no-legacy runtime adapter 仍无法覆盖 object summary 的 48 个 compatibility field pair。剩余工作只在真实迁移或发版前处理：writer/version 或弃用窗口、fresh/upgrade/rollback/rebuild 与新 RC 签发证据。

### P1-2：Profile explanation 还可继续加深

M22.32 已把 debugTrace 产品化为默认可见的画像解释模块。剩余问题不是“完全不可见”，而是解释粒度还可以继续加深：

优化方向：

- 增加“为什么没有纳入”的排除解释。
- 对 projection V1/V2 adapter 读取路径显示来源。
- 对 wallet/project 同时命中的记录显示两个 profile 各自的纳入依据。
- 保持默认限量，完整 trace 放 debug 展开。

### P1-3：Semantic conflict policy 已有第一版，仍需扩展到更多资源

M22.34 已把 object/protocol semantic conflict 分成：

- `fail`：破坏唯一性或 runtime 安全。
- `warn`：可运行但可能 shadow。
- `shadowed`：后注册 app 被旧 owner 覆盖。

并让 external app package manifest 可声明 `semanticDefinitions`，loader 会在不执行脚本前先做 preflight。剩余缺口是把同一 policy 扩展到 projection field、action id、view id 和 package capability。
- `namespace-qualified`：允许同名，但 UI 必须显示 namespace。

### P1-4：Parser protocol token ownership 还停在兼容层

`#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 已经登记 owner，也可以通过 neutral provenance 解释，但默认 parser 仍直接识别这些协议线索。

优化方向：

- 继续保持 parser 输出稳定。
- 新 token 不直接进入 parser。
- 用 app-owned protocol metadata 驱动提示、解释和未来迁移。
- 真正迁出 parser 前先做 parser behavior RFC 和 version plan。

## 7. P2 问题

### P2-1：Parser provenance 暂不持久化，但未来可能需要 RFC

M22.29 决定 provenance 继续保持派生 trace，不进入 `AtomRecord` 或 IndexedDB。这个决策短期正确，因为当前没有强全库 provenance 查询需求，也避免 parser/index 版本变化。

未来只有在以下条件出现时才重新评估：

- 用户需要全库查询“哪些记录因某协议词被识别”。
- trace 派生性能不足。
- parser 迁移需要长期审计旧规则命中。

一旦持久化，必须先做独立 RFC，评估 `PARSER_VERSION`、`INDEX_SCHEMA_VERSION`、snapshot compatibility、migration/rebuild strategy。

### P2-2：Graph inspector / relation trace UI 尚未设计

Graph Query 已返回 path trace，但还没有产品级 inspector。没有 inspector 时，用户很难判断多跳结果为什么命中。

建议先在 script/app 侧消费，不要急着暴露到 Builder scope。

### P2-3：第三方 app 安装前语义预检不足

未来 package marketplace 或外部 app 装入时，需要在安装前检查：

- objectType/supertag 冲突。
- protocol token/alias 冲突。
- projection namespace/field 冲突。
- action/template/view id 冲突。
- permission/capability 声明缺失。

## 8. 性能评估

当前性能方向基本可控：

- Markdown 是事实源，IndexedDB 是可重建缓存。
- Projection 承担稳定聚合，避免 UI 每次全量扫描。
- Prism sample trace 默认限量。
- Graph Query runtime 已有 maxDepth/maxNodes/maxEdges/timeoutMs。
- Shared semantic operators 降低三套执行器行为分裂风险。

主要风险：

- Builder tag/link/object suggestion 每次输入全量扫描会卡顿。
- Graph Query app-owned relation provider 如果无索引，会在大 vault 中扫描过重。
- Profile explanation 如果默认全量展开，会拖慢专业页面。
- Projection payload 拆分如果没有版本和 rebuild 策略，会造成旧缓存不兼容。

建议门禁：

- Suggestion 缓存、debounce、limit、最近使用优先。
- Relation provider 需要按 namespace/relation/source field 建索引或可重建缓存。
- Debug/explanation 默认 sample limit。
- Graph Query 新 provider 需要 synthetic dense graph perf fixture。
- Projection payload 变更必须跑 projection rebuild/perf budget。

## 9. 扩展性评估

可扩展性的理念是正确的：app package / application contract 声明业务解释，Core 执行通用基础设施。

后续规则：

- 新 app 不直接改 parser。
- 新 protocol token 先进入 app contract semantic definitions。
- 新 projection field 必须声明 owner/applicability/stability。
- 新复杂业务口径优先用 app preset、consumer/projection 或 Script。
- Core 中新增业务关键词必须通过 semantic boundary audit 与 residual register。
- 多跳关系必须走 `graph-query@1`，不能塞进 Prism V1 scope。

## 10. 建议路线图

### Phase A：Builder Semantic Summary And Native Input V2

优先级：P0

当前状态：M22.31 已交付第一版固定语义摘要和 tag/link 原生化候选输入。Builder 现在能在配置滚动区外固定显示 scope/facet/field/output 四层摘要，并在包含/排除标签、包含/排除链接输入下方提供可点击候选。该阶段仍可继续做更深的 Obsidian editor-level suggestion，但核心心智断点已被 UI 显式化。

交付：

- 固定头部 summary，不随内部滚动丢失（已完成第一版）。
- scope/facet/condition/output 分层展示（已完成第一版）。
- `PrismTokenInputV2`。
- `#` tag suggestion 和 `[[` link suggestion（已完成候选按钮第一版）。
- include/exclude token chips（已完成）。
- path/objectType/supertag/owner/conflict/match basis candidate display（复用已有候选 metadata，已完成第一版）。

验收：

- 用户能区分“链接到当前文件”和“包含链接”。
- 用户能区分 `linkRole` 与目标对象身份。
- 多标签、排除标签、多链接能键盘完成。
- Date 字段不出现 contains。

### Phase B：Graph Query App-Owned Relation Provider

优先级：P0/P1

当前状态：M22.30 已交付 object-prop source 的 app-owned relation provider，Graph Query 与 trusted script facade 可消费 `ApplicationContractRegistry.relations()`。该阶段第一切片完成，后续转入 provider 扩展、graph inspector 和性能专项。

交付：

- Contract relation declaration。
- `ApplicationContractRegistry.relations()`。
- `executeGraphQuery(..., { relations })` 或等价 runtime provider 注入。
- app-owned relation edge provider（object-prop 第一版已完成）。
- relation owner/namespace/basis trace。
- provider-missing warning 只在确实未提供 provider 时出现。

边界：

- Core 不解释“项目客户”“钱包组”“生活成本归因”等业务含义。
- Core 只执行 relation declaration、namespace、direction、budget、trace。
- Prism V1 direct-link scope 不变。

验收：

- 对象属性声明的 app-owned relation 能被 graph query 走通。
- 超预算截断有 diagnostics。
- path trace 显示 relation owner 和 source basis。
- semantic boundary audit 仍 0 fail。

### Phase C：Profile Explanation Productization

优先级：P1

当前状态：M22.32 已交付第一版 profile explanation productization。对象、项目、人物、任务和钱包 profile 在 `debug: true` 下消费 `LifeOSDataset.debugTrace`，展示对象解析、数据来源、direct-link 纳入范围、protocol owner 和少量纳入样本；普通 profile 默认隐藏该诊断模块，debug panel 仍保留完整 trace。

交付：

- 钱包/项目/person/task profile explanation panel（已完成第一版）。
- Object identity explanation（已完成第一版）。
- Record inclusion reason（已完成第一版 sample）。
- Projection/live fallback source indicator（已完成第一版）。
- Protocol token owner summary（已完成第一版）。

验收：

- 同一条钱包+项目账单在钱包 profile 和项目 profile 中都能解释各自纳入依据。
- 不改变 profile 业务口径。

### Phase D：Projection Payload Split RFC

优先级：P1

当前状态：M22.33 已交付 RFC，M22.35 已交付 metadata/read adapter，M22.39 已实现七个内置 namespace 的 `projection-payload@2` dual-write、projection version bump 与 startup rebuild，M22.40 已将该变化签发为 rc11，M22.41 已定义 `legacy` mirror 的退出门槛，M22.42 已完成 declared-field compatibility proof 并判定 public flattened surface 仍不可静默删除 mirror，M22.43 已新增显式 owned 读取 surface，M22.44 已完成 mirror-only inventory，M22.45 已完成 compatibility deprecation policy，M22.46 已完成 runtime adapter coverage。当前不需要继续拆分新阶段；后续缺口只在真实迁移或发版前处理。

交付：

- RFC：保留 flattened + metadata，还是拆分 payload（已完成）。
- `projection-payload@2` envelope proposal（已完成）。
- `legacyFlattened` / `payloadPath` metadata 路线（已实现）。
- `PROJECTION_VERSIONS` 决策（M22.39 已按七个受影响 namespace bump）。
- cache rebuild 和 migration plan（startup rebuild 第一批已实现；legacy removal exit criteria、declared-field proof、显式 public compatibility migration surface、mirror-only inventory、compatibility deprecation policy 与 runtime adapter coverage 已完成；writer/version 或 deprecation window 与 removal signoff 留到真实迁移或发版前处理）。

验收：

- Field Catalog 不把 app-specific 字段误导成全局字段。
- 若 payload 变化，版本、重建、兼容策略明确。

### Phase E：Semantic Conflict Policy And Package Preflight

优先级：P1/P2

当前状态：M22.34 已交付第一版。Application Contract semantic conflicts 现在分为 `fail/warn/shadowed`；`ApplicationContractRegistry.preflight()` 可在不注册 candidate 的前提下返回 structured issues。External app package manifest 可声明 `semanticDefinitions`，loader 会在 metadata-first 模式下做预检：`fail` 阻断加载，`warn/shadowed` 进入 diagnostics。

交付：

- conflict severity policy（已完成 object/protocol 第一版）。
- app package install preflight（已完成 semanticDefinitions 第一版）。
- App Graph / Diagnostics 显示 owner/conflict/shadow（diagnostics data 已有；UI 分级显示待补）。
- third-party fixture 覆盖 object/protocol/projection/action 冲突（object/protocol 已完成；projection/action 待补）。

### Phase F：Release Line Reconciliation

优先级：P1

交付：

- runtime version/package decision。
- `npm run typecheck`
- `npm test`
- `npm run audit:semantic-boundary`
- release package / install simulation / acceptance install。
- perf budget。
- UI smoke / screenshot audit。
- current-line evidence index 更新。

## 11. 不建议做的修补

1. 不建议把 `linked-to-supertag target=钱包` 改成自动排除项目链接。
   - 这会把特定财务业务口径写死到 Prism Core。

2. 不建议让 `linkRole=wallet` 等于目标对象是钱包。
   - role 是链接用途，目标身份是 objectType/supertag。

3. 不建议继续向 parser 直接添加 app 业务协议词。
   - 新协议词应进入 app-owned semantic definitions 或 RFC。

4. 不建议把多跳关系塞进 Prism V1 scope。
   - 多跳必须有独立 `graph-query@1` schema、预算和 path trace。

5. 不建议当前持久化 parser provenance。
   - M22.29 已决策继续派生 trace；持久化需要独立 parser/index schema 方案。

6. 不建议只靠文档解释 UI 混淆。
   - Builder/Profile 必须在界面上显示执行层级、owner 和纳入原因。

## 12. 推荐下一步目标

M22.31 已交付第一版 Builder 固定语义摘要与 native input V2，M22.32 已交付第一版 Profile Explanation Productization，M22.33 已交付 Projection Payload Split RFC，M22.34 已交付 Semantic Conflict Policy And Package Preflight，M22.35 已交付 Projection Payload Metadata Path，M22.36 已交付 Semantic Boundary Warning Polish，M22.37/M22.38 已签发前序源码线，M22.39/M22.40 已实现并签发 Projection Payload Dual-write And Rebuild，M22.41 已补强 companion 内容一致性门禁，M22.42 已完成 declared-field proof 并锁定 public compatibility blocker，M22.43 已交付显式 owned read migration surface，M22.44 已交付 mirror-only inventory，M22.45 已交付 compatibility deprecation policy，M22.46 已交付 runtime adapter coverage。

当前建议：不要继续拆新的 M22 小阶段。后续只有在真实迁移或发版前，才需要在“扩展 structured payload 并 bump projection versions”和“弃用 compatibility keys”之间做一次明确选择。下一步不是把 graph traversal 塞进 Prism scope，也不是直接删除 `legacy` mirror。

## 13. 验收与版本影响

本报告本身是证据汇总。M22.39 改变 projection persisted payload，并按七个 namespace 提升 `PROJECTION_VERSIONS` 与实现 startup rebuild；M22.40 已将这些变化签发到 `dist/atom-1.3.0-rc.11.zip`。Parser、index 与 Prism persisted schema 仍未变化。

M22.39 源码级门禁已完成：`npm run typecheck` 通过，聚焦迁移/兼容/历史边界回归 `100/100` 通过，`npm test` 全量 `329/329` 通过，semantic boundary 为 `7/10 pass, 3 warning, 0 fail`，独立 performance budget 为 `5/5`、`135ms`。M22.40 签发门禁进一步完成：全量 `332/332`、release package `13/13`、install `19/19`、acceptance `12/12`、独立 performance `5/5`（`137.8ms`）、browser smoke `9/9`、UI screenshot `COMPLETE`、parity `26/26`；bundle/boundary 均为 `0 fail`。M22.41 验证已完成：companion validator 回归 `4/4`、`npm run typecheck` pass、全量 `336/336` pass，strict screenshot audit 为 `COMPLETE` 且 `companion validation 1/1 valid`。M22.42 验证已完成：owned-path proof `8/8`、build pass、全量 `339/339` pass、boundary `7/10 pass, 3 warning, 0 fail`、bundle `2/3 within budget, 1 warning, 0 fail`、独立 performance `5/5`（`143.1ms`）。M22.43 验证已完成：`npm run typecheck` pass、build pass、API/Script/Query/Consumer owned migration surface 聚焦回归 `65/65` pass、全量 `342/342` pass、boundary `7/10 pass, 3 warning, 0 fail`、bundle `2/3 within budget, 1 warning, 0 fail`、独立 performance `5/5`（`136ms`）。M22.44 验证已完成：`npm run typecheck` pass、build pass、inventory/evidence/RFC 聚焦回归 `15/15` pass、全量 `344/344` pass、boundary `7/10 pass, 3 warning, 0 fail`、bundle `2/3 within budget, 1 warning, 0 fail`、独立 performance `5/5`（`143.8ms`）。M22.45 验证已完成：`npm run typecheck` pass、build pass、policy/inventory/evidence/RFC 聚焦回归 `15/15` pass、全量 `348/348` pass、boundary `7/10 pass, 3 warning, 0 fail`、bundle `2/3 within budget, 1 warning, 0 fail`、独立 performance `5/5`（`127.8ms`）。M22.46 验证已完成：`npm run typecheck` pass、build pass、adapter/metadata/evidence/RFC 聚焦回归 `14/14` pass、全量 `351/351` pass、boundary `7/10 pass, 3 warning, 0 fail`、bundle `2/3 within budget, 1 warning, 0 fail`、独立 performance `5/5`（`132.2ms`）。

门禁审计结论：旧 projection cache 缺少基于 payload/version 变化的 startup rebuild 是真实核心缺陷，已通过 `projectionFingerprint` 修复；历史阶段测试读取当前 projection version、项目 metadata 测试读取 raw flattened payload 均为迁移后失效的门禁前提，已改为时序正确和接口正确的验证；并行性能红灯属于测量污染，以独立严格运行结果为准。

状态评估：diagnostics companion 门禁、owned-field compatibility proof、显式 public migration surface、mirror-only inventory、compatibility deprecation policy 和 runtime adapter coverage 均已完成。未完成项不是当前必须继续拆的小阶段，而是未来真实迁移/发版前的工作：consumer migration guide、third-party audit、deprecation window 或 writer/version 方案、最终 removal/signoff。不扩张 Prism Core 业务语义。

后续每个行为切片至少运行：

| 命令 | 目的 |
| --- | --- |
| `npm run typecheck` | TypeScript 类型边界 |
| `npm test` | 全量回归 |
| `npm run audit:semantic-boundary` | Core/App 边界与残留登记 |
| `node --test --import tsx tests/graph-query-runtime.test.ts tests/script-runner.test.ts` | Graph Query/script 边界 |
| `node --test --import tsx tests/prism-builder-ui.test.ts tests/prism-field-catalog.test.ts` | Builder/Field Catalog UI 语义 |
| `npm run smoke:ui` | 高风险 UI workflow |
| `npm run audit:perf-budget` | 性能预算 |

版本纪律：

- 只改 docs/report/test guardrail：通常不 bump runtime，不刷新 zip。
- 改 Builder UI 或 runtime metadata：签发前需要 runtime version/package decision。
- 改 parser 输出：评估 `PARSER_VERSION`。
- 改 IndexedDB shape：评估 `INDEX_SCHEMA_VERSION`。
- 改 projection payload：评估 `PROJECTION_VERSIONS`。
- 改 Prism block 持久 schema：评估 `PRISM_SCHEMA_V1` 后继版本。

## 14. 依据

本报告依据当前源码与文档：

- `docs/concepts/semantic-system.md`
- `docs/rfcs/graph-query-v1.md`
- `docs/rfcs/projection-payload-split-v1.md`
- `docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md`
- `reports/current-line-evidence-index-2026-05-26.zh.md`
- `src/plugin/prism-builder-modal.ts`
- `src/prism/prism-condition-operators.ts`
- `src/prism/prism-token-input.ts`
- `src/prism/prism-field-catalog.ts`
- `src/core/semantic-operators.ts`
- `src/core/object-identity.ts`
- `src/contracts/application-contracts.ts`
- `src/parser/semantic-object-registry.ts`
- `src/parser/protocol-token-provenance.ts`
- `src/consumer/consumer-utils.ts`
- `src/graph/graph-query.ts`
- `tests/graph-query-runtime.test.ts`
- `tests/projection-payload-split-rfc.test.ts`
- `tests/external-app-loader.test.ts`
- `tests/app-package-validator.test.ts`
- `tests/current-line-evidence-index.test.ts`
- `tests/parser-provenance-persistence-decision.test.ts`
