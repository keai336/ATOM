# 当前语义系统综合问题与优化报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统。覆盖 Markdown Parser、Atom/Object/Link/Tag、Runtime Contract、Application Contract、Projection/Consumer、Prism、Query、Script、Prism Builder UI、性能、扩展性、完成度、发布纪律和后续路线。

当前基线：

- Runtime 源码线：`atom@1.3.0-rc.9` 后续 M22 源码切片
- Parser：`PARSER_VERSION = 1.0.2`
- Index：`INDEX_SCHEMA_VERSION = 4`
- Prism：`PRISM_SCHEMA_V1 = prism@1`
- 已完成到：M22.24 Parser app-owned object registry runtime
- 当前 release zip 证据线仍需以实际发包结果为准；本报告是源码线语义系统评估，不等同于 release 签发报告

## 1. 总结判断

当前语义系统的方向是对的，不需要推倒重来。它已经形成了清晰的分层：

```text
Markdown 事实源
  -> Parser 抽取基础事实
    -> Atom/Object/Link/Tag 通用事实模型
      -> Runtime Contract / Application Contract 解释语义边界
        -> Projection / Consumer / Prism / Query / Script 消费
          -> Builder / App View / Dashboard 呈现
```

真正的问题不在于“没有语义系统”，而在于系统已经有了不少正确的语义，但这些语义还没有完全做到：

- 所有权清楚：哪个 app/contract 拥有哪些对象定义、协议词、字段、projection 资源。
- 执行可解释：一条记录为什么进入 scope、为什么被 facet/condition 纳入或排除。
- UI 可理解：用户能区分 scope、facet、condition、linkRole、objectType、supertag。
- 扩展可治理：第三方 app 的对象定义、协议词、字段和 namespace 冲突能被提前诊断。
- 发布可追踪：源码线、release zip、acceptance vault、性能证据保持一致。

最关键的原则仍然是：

> Core 只提供通用事实模型、只读观察协议、查询基础设施和可重建缓存。App / Contract / Projection / Consumer / Script 拥有业务解释。Prism Core 不内置钱包、项目、还款、贷款、生活成本、项目成本等复杂业务口径。

因此，用户案例里的“钱包范围下还有项目相关记账”不是 `linked-to-supertag` 核心语义错误。标准语义是：筛选那些直接链接到钱包对象的 atom。同一条 atom 同时链接钱包对象和项目对象是合法多对象事实；是否排除项目成本，应由 app preset、consumer/projection 或 JS 业务脚本表达。

## 2. 当前架构成熟度

| 维度 | 成熟度 | 判断 |
| --- | --- | --- |
| 总体架构 | 中高 | 事实源、解释层、投影层、观察层已经分开 |
| Core 边界 | 中高 | semantic boundary audit 已能阻止新增未登记业务越界 |
| Parser | 中 | 输出稳定，但仍保留协议词和 fallback 对象定义旧债 |
| Application Contract | 中高 | app-owned semantic definitions、projection fields、maintenance 已建立 |
| Projection | 中 | metadata 正在收口，但 legacy flattened payload 仍混合跨域字段 |
| Consumer/Profile | 中 | debugTrace 已能解释一部分纳入原因，但还未产品化 |
| Prism | 中高 | direct-link scope、typed condition、sample trace、shared operators 已有 |
| Query/Script | 中高 | 适合作为复杂业务出口；Graph Query read-only runtime 已进入 trusted script |
| Builder UI | 中 | 已有 token 输入和解释，但与 Obsidian 原生体验仍割裂 |
| 性能 | 中高 | projection/cache/perf budget 基础存在；Graph Query 后续需大 vault 专项预算 |
| 扩展性 | 中 | app package 方向正确，但语义冲突策略不足 |
| 完成度 | 中 | 可用、可解释第一层；距离“所有语义可追踪、可治理”仍有工作 |

## 3. 当前已落地的关键能力

| 能力 | 当前价值 |
| --- | --- |
| Prism 执行链路 | Builder 能展示 source -> scope -> facet -> condition -> measure 的基本顺序 |
| Prism sample trace | 样本记录能解释 scope/facet/condition 的纳入或排除原因 |
| Parser provenance trace | atomType、日期、金额、linkRole 来源可解释 |
| Shared semantic operators | Prism/Query/Script 的日期、空值、路径、数值比较语义对齐 |
| Object identity diagnostics | 同名对象、重复 alias、basename 冲突和 match basis 可诊断 |
| Field Catalog V2 | 字段具备 namespace、owner app、适用范围和 stability metadata |
| App-owned semantic definitions | wallet/person/project/task 对象定义与 protocol token owner 进入 application contract |
| Protocol token neutral provenance | 可从 app-owned token metadata 动态抽取 occurrence/value/owner |
| Builder semantic metadata consumption | 标签候选和对象范围候选开始显示 app-owned owner metadata |
| Profile debugTrace protocol owner | profile trace 能显示 `#记账/BILL/SOURCE` 等 token owner |
| Projection field metadata | wallet/project/finance/living-cost 字段 owner 在 contract 与 runtime registry 对齐 |
| App-owned projection maintenance | finance projection maintenance 已从 `AtomRuntime` 迁到 app contract metadata |
| Parser app-owned object registry runtime | `AtomRuntime` 默认 parser object registry 已消费 application contract semantic definitions |
| Semantic boundary audit | 新增未登记 parser/core 业务残留会失败；当前剩余登记旧债 warning |
| Graph Query runtime | 多跳关系已独立建模为 `graph-query@1`，第一版只读 runtime 不污染 Prism V1 scope |

## 4. 用户案例的语义判定

### 4.1 `linked-to-supertag target=钱包`

标准语义：

```yaml
scope: linked-to-supertag
target: 钱包
```

含义：

1. 找到 `objectType=wallet` 或 `supertag=钱包` 的对象页。
2. 用这些对象的 source path、name、alias、basename 作为候选目标。
3. 筛选直接链接到这些对象目标的 atom。

它不是：

- 不是“钱包流水业务口径”。
- 不是“排除所有项目相关记账”。
- 不是多跳关系遍历。
- 不是 `linkRole=wallet` 的同义词。

示例：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

这条记录直接链接 `中国银行`，所以能进入钱包对象范围。它同时链接 `华鼎装饰`，所以也能进入项目对象范围。这是合法事实，不是 Core scope 错误。

### 4.2 `linkRole` 与目标对象身份

`linkRole` 描述链接在 atom 内的用途：

- `source`：来源证据链接，例如 `SOURCE:[[票据]]`。
- `wallet`：账单兼容规则里的钱包角色，通常来自 bill atom 的首个普通链接。
- `object`：普通对象链接。
- `unknown`：兜底。

目标对象身份来自：

- `objectType`
- `supertag`
- object source path / name / alias / basename

所以：

- `linkRole=wallet` 不等于目标对象一定是钱包。
- `linkRole=object` 不等于目标对象一定是项目。
- 想表达“链接目标是钱包对象”，应该使用 object identity scope，例如 `linked-to-supertag target=钱包`。

当前 UI 中“链接角色：对象”这个文案容易让用户理解成“对象类型”。建议改成“链接用途角色”，并在 `linked-to-supertag` 场景默认隐藏或降权 linkRole 控件。

### 4.3 `链接到当前文件` 与 `包含链接`

`链接到当前文件` 是 scope：

- 依赖当前打开文件。
- 复制到其他文件后含义会变。
- 先裁剪记录全集。

`包含链接 [[华鼎装饰]]` 是 link facet：

- 目标固定。
- 在 scope 后继续过滤。
- 与 scope 同时存在时是 AND。

当前文件正好是 `华鼎装饰.md` 时，两者可能结果接近，但仍不完全等价，因为 path、alias、basename、linkRole、context 都可能影响结果。

### 4.4 日期字段不能按文本 contains 处理

用户指出“日期包含”很奇怪，这个判断正确。日期字段应使用类型化操作符：

- 日期为
- 早于 / 晚于
- 日期区间
- 本月
- 最近 N 天
- 为空 / 不为空

当前系统已经有 typed condition 和 shared semantic operators 基础，但仍要防止旧参数或字段切换时回退到 text contains。日期字段一律应走 date input、range input 或相对日期控件。

## 5. 当前 P0 问题

### P0-1：Parser 兼容层旧债还没有完全迁出

当前状态：

- `AtomRuntime` 默认 parser object registry 已从 application contract semantic definitions 生成。
- `MarkdownParserRuntime` 无参构造仍保留 `createDefaultObjectRegistry()` fallback。
- parser 仍直接识别 `#记账`、`BILL`、`LIFE`、`MULTI`、`SOURCE`、`REPAY/还款` 等协议线索。

风险：

- 新增 app 语义时，开发者仍可能绕过 application contract 直接改 parser。
- parser protocol token 仍然是兼容层业务残留。
- 第三方 app object definition 动态注册、注销、冲突处理尚未闭环。

建议：

1. 保持当前 parser 输出兼容，不改变 `PARSER_VERSION`。
2. 继续把 parser fallback 表登记为 migration debt。
3. 增加 semantic definition conflict diagnostics。
4. 让新协议词先进入 app-owned semantic definitions 或 RFC，不直接改 parser。

### P0-2：Application Contract metadata 还未成为唯一语义 inventory

当前 contract 已经声明：

- semantic object definitions
- protocol token ownership
- projection resource fields
- projection maintenance tasks

但消费链还不完整：

- Builder 只消费一部分 tag/object/projection metadata。
- Profile trace 消费 protocol owner，但普通 UI 尚未产品化。
- M22.25 已让 Contract diagnostics 报告 semantic conflicts；M22.26 已让 Builder 标签/对象范围候选显示冲突 marker；M22.27 已让 Contract Explorer 图谱显示冲突 chip 和 owner 冲突边。后续缺口是 App Package Graph 可视化和 policy 分级。
- 第三方 app/package 的 namespace、objectType、supertag、protocol token 冲突策略不足。

建议：

- `ApplicationContractRegistry` 已在 M22.25 增加 semantic conflict diagnostics，M22.26 已接入 Builder 候选和当前条件警告，M22.27 已接入 Contract Explorer 图谱，后续应接入 App Package Graph 展示。
- App Graph / Diagnostics 显示 owner、namespace、source、conflict status。
- Builder chips/trace 统一显示 app-owned owner metadata。
- 第三方 package 强制声明 capability 与 semantic ownership。

### P0-3：Projection payload 仍是 legacy flattened

当前已经补齐 wallet/project/finance/living-cost 字段 metadata，但 payload 本身仍可能混合：

- 通用 activity 字段
- wallet-specific 字段
- project-specific 字段
- finance/living-cost summary 字段

风险：

- Builder Field Catalog 可能让用户误以为 app-specific 字段适用于所有对象。
- 钱包视图和项目视图的字段语义边界被 flattened payload 稀释。
- 如果直接修改 payload，会涉及 `PROJECTION_VERSIONS` 和 migration。

建议短期：

- 不改变 payload shape。
- 强化 field owner、applicability、projection namespace、stability 展示。
- 对当前 scope 不适用的字段降权、折叠或显示“不适用于当前对象”。

建议中期：

```text
objectActivitySummary
walletSummary
projectSummary
taskSummary
personSummary
financeDailySummary
financeCategorySummary
livingCostSummary
```

拆分前必须做 projection version 决策。

### P0-4：用户级解释链仍不连续

系统内部已经具备 sample trace、parser provenance、profile debugTrace、field metadata，但用户看到的仍然是分散信息：

- “当前条件”没有清晰分成 scope/facet/condition。
- linkRole 与 object identity 在 UI 中仍可能混淆。
- Profile debugTrace 还偏调试数据。
- Builder chips 未完整显示 owner/provenance。

建议 Builder 顶部固定 summary 改成：

```text
范围 scope：账单 -> 链接到钱包对象
面 facet：包含 #装修、排除 #转账、包含 [[华鼎装饰]]
字段 condition：occurredAt 本月、amount < 0
输出：按日期聚合，求和 amount
```

要求：

- summary 固定在 modal 头部，不随内部滚动离开视野。
- chip 可点击定位到对应配置区。
- linkRole 放到高级区，并标注“链接用途角色”。
- `linked-to-supertag` 场景显示“不会排除同一记录上的其他对象链接”。

### P0-5：Builder 原生输入体验仍割裂

目标体验应接近 Obsidian 原生写法：

```text
#餐饮 #会议 !#转账
[[中国银行]]
[[04 钱包/中国银行|中国银行]]
```

当前 datalist/token 输入只是第一步。缺口：

- `#` 触发 tag suggestion。
- `[[` 触发 link suggestion。
- 支持多标签、排除标签、空格、回车、逗号。
- 链接候选显示 path、alias、objectType、supertag、owner、match basis、候选数量。
- 保存稳定 path，展示可用短名或 alias。

建议做统一 `PrismTokenInputV2`，把 include/exclude 作为 token mode，而不是让用户记分隔符。

## 6. 当前 P1 问题

### P1-1：条件 builder 类型守卫需要继续强化

需要防止：

- date 字段使用 contains。
- number 字段使用文本包含。
- enum/list 字段没有多值 token。
- path 字段没有 folder/path-prefix 操作符。
- 旧 block 参数反序列化后 operator 与字段类型不匹配。

建议：

- 字段切换时强制 `normalizePrismBuilderOperatorForField()`。
- 不适用 operator 显示 warning 并自动迁移到类型默认 operator。
- Prism/Query/Script 每次新增 pushdown 都补 parity test。

### P1-2：Profile/Consumer debugTrace 需要产品化

当前 debugTrace 能解释对象解析、direct-link 纳入、projection/live source、protocol owner，但普通用户仍难读。

建议把 trace 产品化为：

- 对象识别：sourcePath、objectType、supertag、alias、match basis。
- 记录纳入原因：命中的 link、role、target object、protocol token。
- 数据来源：projection 命中、live fallback、dirty 状态、样本数量。

验收标准：

- 钱包 profile 能解释某条账单为什么纳入。
- 项目 profile 能解释同一条账单为什么也和项目相关。
- 不改变 profile 业务口径，只解释既有结果。

### P1-3：Graph Query read-only runtime 已落地，relation provider 待扩展

Prism V1 应继续保持 direct-link scope。多跳关系必须走独立 graph query。M22.28 已交付第一版 `src/graph/graph-query.ts` 和 trusted script `query.graph()`。

当前第一版：

```ts
await query.graph({
  schema: "graph-query@1",
  start: { kind: "object", target: "04 项目/华鼎装饰.md" },
  traversal: { direction: "both", depth: 2, edges: [{ type: "atom-object-link" }] },
  budget: { maxDepth: 2, maxNodes: 500, maxEdges: 2000, timeoutMs: 50 },
  output: { kind: "atoms", includeTrace: true }
});
```

要求：

- trusted `atom-script` 先行已完成。
- direction、depth、budget、cycle handling、path trace 已有第一版。
- app-owned relation provider 与 graph inspector 仍是后续工作。
- 返回 path trace。
- 没有 path trace UI 前，不接入 Builder scope 下拉。

### P1-4：发布线与源码线需要收口

当前 M22 源码线持续推进，但正式用户验证必须重新对齐：

- package version / runtime version
- release zip
- acceptance vault install
- install simulation
- perf budget
- UI smoke
- screenshot audit
- current-line evidence index

报告、docs、metadata、runtime source 改动不能自动等于 release 已签发。

## 7. 当前 P2 问题

### P2-1：第三方 app/package 语义冲突策略不足

未来扩展可能出现：

- 同 `objectType` 不同 `supertags`
- 同 `supertag` 不同 `objectType`
- 同 protocol token 不同 owner
- 同 projection namespace
- 同 field id 不同含义
- 同 template/action id

建议 registry 层输出：

- `fail`：破坏唯一性或 runtime 安全的冲突。
- `warn`：可运行但结果可能 shadow 的冲突。
- `shadowed`：后注册 app 被旧 owner 覆盖。
- `namespace-qualified`：允许同名，但 UI 必须显示 namespace/package。

### P2-2：Parser provenance 持久化已决策为暂不落库

M22.29 已决策：当前 provenance 继续保持派生 trace，不进入 AtomRecord 或 IndexedDB 持久事实层。这是正确短期选择，因为不需要 bump parser/index。

只有在以下情况才重新考虑持久化：

- 用户需要全库检索 provenance，例如找出所有因为 `#记账` 被识别成 bill 的记录。
- trace 派生性能不足。
- parser 迁移需要长期审计旧规则命中。

一旦持久化，必须先有独立 RFC/goal，并评估：

- `PARSER_VERSION`
- `INDEX_SCHEMA_VERSION`
- snapshot compatibility
- migration / rebuild strategy

## 8. 性能评估

当前性能基础是可控的：

- Markdown 仍是事实源，IndexedDB 是可重建缓存。
- Projection 用于稳定聚合，避免每次 UI 都全量重算。
- Prism sample trace 默认限量，不应全量输出。
- Query/Script 共享 operator 后，pushdown parity 更容易测试。

主要风险：

- Builder suggestion 如果每次输入都全量扫描 tag/link/object，会导致输入卡顿。
- Graph Query 如果无 budget/cycle handling，会在关系密集库里失控。
- Profile debugTrace 如果默认全量展开，会拖慢专业页面。
- Projection payload 拆分如果没有版本和 rebuild 策略，会产生旧缓存不兼容。

建议性能门禁：

- Token suggestion 使用缓存、debounce、limit、最近使用优先。
- Graph Query 强制 budget、timeout、max depth、max nodes、max edges。
- Debug trace 默认 sample limit，完整 trace 只在 debug 模式开启。
- 涉及 projection payload 变化必须跑 projection rebuild 和 perf budget。

## 9. 扩展性评估

当前扩展方向是正确的：app package / application contract 声明业务解释，Core 提供可复用基础设施。

当前扩展缺口：

- semantic definitions 冲突诊断不足。
- app-owned object definitions 动态注册/注销生命周期未完成。
- third-party protocol token owner 冲突策略未完成。
- app package fields / projection fields / action ids 仍需要更严格的 registry guardrail。
- Builder 对第三方 owner metadata 的展示还不够完整。

建议扩展原则：

- 新 app 不直接改 parser。
- 新 protocol token 先进入 app contract semantic definitions。
- 新 projection field 必须声明 owner/applicability/stability。
- 新复杂业务口径优先用 app preset、consumer/projection 或 Script。
- Core 中新增业务关键词必须通过 semantic boundary audit 与 residual register。

## 10. 路线图

### Phase A：Semantic Conflict Diagnostics

优先级：P0

当前状态：M22.25 已交付 registry 级 warning diagnostics，覆盖 `object-type`、`object-supertag`、`protocol-token`、`protocol-alias`。M22.26 已把冲突 marker 接入 Builder 候选和当前条件警告。M22.27 已把冲突 chip 和 owner 冲突边接入 Contract Explorer 图谱。剩余工作是冲突 policy 分级和 App Package Graph 可视化。

目标：

- 在 application contract registry 层诊断 semantic conflicts。
- 不改变 parser 输出，不改变 Prism executor 语义。

交付：

- duplicate objectType diagnostics
- duplicate supertag diagnostics
- protocol token / alias owner conflict diagnostics
- projection namespace / field owner conflict diagnostics
- App Graph / Diagnostics 展示 conflict status

验收：

- 第三方 app 声明冲突 object/protocol token 时能提前看到 warning。
- Builder 候选能显示 owner，不静默 shadow。

### Phase B：Builder Semantic Summary And Native Input V2

优先级：P0/P1

目标：

- 固定头部 summary 不随滚动丢失。
- scope/facet/condition 分层展示。
- tag/link 输入接近 Obsidian 原生体验。

交付：

- sticky semantic summary
- `PrismTokenInputV2`
- custom tag/link popover
- include/exclude token chips
- owner/path/objectType/supertag/match basis candidate display

验收：

- 用户能看懂钱包对象范围不等于 linkRole。
- 多标签和排除标签能键盘完成。
- 重名链接能选择完整 path。

### Phase C：Profile Explanation Productization

优先级：P1

目标：

- 把 debugTrace 转成普通用户可读解释。

交付：

- profile explanation panel
- object identity explanation
- record inclusion reasons
- projection/live fallback source indicator

验收：

- 同一条钱包+项目账单在钱包 profile 和项目 profile 中都能解释自己的纳入依据。
- 不改变 app profile 的业务口径。

### Phase D：Projection Payload Split Decision

优先级：P1

目标：

- 决定是否拆分 legacy flattened object summary。

交付：

- payload split RFC
- `legacyFlattened` / `payloadPath` metadata
- projection version decision
- migration/rebuild plan

验收：

- Field Catalog 不把 app-specific 字段误导成通用字段。
- 如 payload 变化，projection version 和 cache rebuild 策略明确。

### Phase E：Graph Query Runtime

优先级：P2

目标：

- 支持多跳关系，同时不污染 Prism V1 direct-link scope。

交付：

- trusted `query.graph()` 已落地
- edge/direction/depth/budget/cycle/path trace 已落地
- project -> bill -> wallet fixture 已覆盖
- app-owned relation provider 和更丰富 person/project/task fixture 留到下一阶段

验收：

- 多跳结果必须可解释路径。
- 超预算明确失败或截断。
- Builder scope 在没有 trace UI 前不接入 graph query。

### Phase F：Release Line Reconciliation

优先级：P1

目标：

- 把源码线、release zip、acceptance vault 和证据索引对齐。

交付：

- version/package decision
- build/release package
- install simulation
- acceptance install
- perf budget
- UI smoke / screenshot audit
- current-line evidence index update

## 11. 不建议的方向

1. 不建议把 `linked-to-supertag target=钱包` 改成自动排除项目链接。
   - 这会把业务口径写死到 Prism Core。

2. 不建议让 `linkRole=wallet` 等于目标对象是钱包。
   - role 是链接用途；目标身份是 objectType/supertag。

3. 不建议继续向 parser 直接添加 app 业务协议词。
   - 新协议词应进入 app-owned semantic definitions 或 RFC。

4. 不建议把多跳关系塞进 Prism V1 scope。
   - 多跳必须有独立 graph query schema、预算和 path trace。

5. 不建议只靠文档解释 UI 混淆。
   - Builder/Profile 必须在界面上显示执行层级、owner 和纳入原因。

## 12. 推荐下一步

最值得优先推进的是：

1. Builder sticky semantic summary + 原生 tag/link input V2。
2. App Package Graph 消费 M22.25 semantic conflicts，显示 owner/conflict edge/marker。
3. Profile debugTrace 用户化展示。
4. Projection payload split RFC 与 version decision。
5. trusted `query.graph()` runtime prototype。
6. 新 runtime/package 证据刷新。

这条路线的关键价值是：不扩大 Core 业务语义，不破坏 Markdown 兼容性，同时让语义来源、执行顺序、字段 owner、对象身份和结果纳入原因变得可检查、可解释、可扩展。

## 13. 本报告依据

主要参考当前源码与文档：

- `src/core/AtomRuntime.ts`
- `src/contracts/application-contracts.ts`
- `src/parser/semantic-object-registry.ts`
- `src/parser/protocol-token-provenance.ts`
- `src/plugin/prism-builder-modal.ts`
- `src/prism/prism-field-catalog.ts`
- `src/core/semantic-operators.ts`
- `src/projection/projection-field-metadata.ts`
- `docs/concepts/semantic-system.md`
- `docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md`
- `reports/current-semantic-system-issues-and-optimization-report-2026-05-27.zh.md`
- `reports/current-semantic-system-optimization-review-2026-05-27.zh.md`

本报告只新增文档，不改变 runtime 行为、parser 输出、index schema、projection payload 或 Prism schema。
