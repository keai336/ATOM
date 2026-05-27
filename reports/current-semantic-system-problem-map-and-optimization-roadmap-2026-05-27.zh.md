# 当前语义系统问题地图与优化路线报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统。覆盖 Markdown Parser、Atom/Object/Link/Tag、Runtime Contract、Application Contract、Projection/Consumer、Prism、Query、Script、Prism Builder UI、语义边界审计、性能与发布影响。

当前基线：

- Runtime：`atom@1.3.0-rc.9`
- Parser：`PARSER_VERSION = 1.0.2`
- Index：`INDEX_SCHEMA_VERSION = 4`
- Prism：`PRISM_SCHEMA_V1 = prism@1`
- 当前 release zip：`dist/atom-1.3.0-rc.9.zip`
- 当前源码线已落地 M22.13-M22.16，但未刷新 release zip。

报告性质：docs/report-only，不改变 runtime 行为，不刷新 release zip。

## 1. 总结判断

当前语义系统的方向是正确的，不需要推倒重来。它已经具备一条完整链路：

```text
Markdown 事实
  -> Parser 抽取 Atom/Object/Link/Tag
  -> Runtime Contract / Application Contract 声明解释边界
  -> Projection / Consumer 形成 app 口径数据
  -> Prism / Query / Script 做只读观察、筛选、聚合和复杂分析
  -> Builder / App View 给用户呈现
```

真正的问题不是“没有语义”，而是语义已经分布在 parser、contract、projection、Prism、Builder、consumer 中，但还没有完全做到：

- 所有权清楚：谁拥有钱包、项目、还款、生活成本等业务含义。
- 来源可解释：一条记录为什么被纳入，字段为什么存在，linkRole 为什么这样。
- UI 可理解：用户能分清 scope、facet、linkRole、objectType/supertag、includeLinks。
- 扩展可控：新增 app、字段、协议词、对象类型不需要继续改 parser/core。
- 迁移可审计：历史兼容逻辑能保留，但不能继续无限增长。

当前最关键的工程原则仍然是：

> Core 提供通用事实模型和只读观察协议；App/Contract/Projection/Consumer/Script 拥有业务解释。Prism Core 不应内置钱包、项目、贷款、还款、生活成本等业务口径。

## 2. 当前能力成熟度

| 维度 | 成熟度 | 现状 | 主要短板 |
| --- | --- | --- | --- |
| 架构分层 | 中高 | Markdown/Index/Atom/Contract/Projection/Prism/Script 分层成立 | parser 与 runtime 仍有历史业务残留 |
| Parser | 中 | 能抽取对象、账单、事件、linkRole、协议词 | 对象定义和协议词仍在 parser 兼容层 |
| Atom/Object/Link/Tag | 中高 | 基础事实模型稳定 | linkRole、objectType、supertag、tag 在 UI 上容易混淆 |
| Runtime Contract | 中 | extension 解释和 source evidence 已有 | provenance 尚未成为统一调试协议 |
| Application Contract | 中 | 已有 app-owned semantic definitions | Builder/parser/consumer 消费不足 |
| Projection/Consumer | 中 | profile、summary、集合视图可用，M22.15 有 debugTrace | projection ownership 和 excluded trace 还不足 |
| Prism | 中高 | scope/facet/condition/trace/field catalog 已成型 | direct-link 语义仍需要更强 UI 教育，不做业务口径 |
| Query/Script | 中高 | 共享 semantic operators 已统一比较语义；Graph Query read-only runtime 已进入 trusted script | app-owned relation provider 与 graph perf budget 仍需补齐 |
| Builder UI | 中 | sticky 条、typed condition、token 输入、trace 已有 | 原生式 tag/link 输入和 metadata owner 提示仍不够 |
| 性能 | 中高 | sample trace、projection、perf budget 已有 | graph query、全量 trace、projection split 前需预算模型 |
| 扩展性 | 中 | app package/contract/preset 有基础 | 第三方语义冲突、字段 ownership、protocol token conflict policy 未完成 |

## 3. 最容易误解的核心语义

### 3.1 Scope 与 Facet

Prism 执行顺序是：

```text
source -> scope -> facet -> condition -> transform -> measure -> visual
```

因此：

- `scope=linked-to-current` 是先裁剪全集。
- `includeLinks=[[华鼎装饰]]` 是 link facet，会在 scope 之后继续过滤。
- 两者同时存在是 AND，不是二选一。
- `scope=linked-to-supertag target=钱包` 是“记录直接链接到钱包对象”，不是“钱包流水业务规则”。

### 3.2 linkRole 与 target object

`linkRole` 是“链接在 atom 中承担的用途角色”，例如 `wallet`、`object`、`source`。

`objectType/supertag` 是“被链接页面的对象身份”，例如 `wallet/钱包`、`project/项目`。

这两者不能互相替代：

- `linkRole=wallet` 不等于目标页面一定是钱包对象。
- `linkRole=object` 不等于目标页面是“项目对象”或“普通对象类型”。
- 想表达“目标对象是钱包”，应使用 `linked-to-supertag target=钱包`。

当前源码中，`linked-to-supertag` 的执行路径是按匹配对象集合生成 target candidates，再对记录的非 `source` 直接链接做匹配；它不把 `linkRole` 作为目标对象身份判断条件。这一点符合“筛出那些 link 目标对象的 supertag 是钱包的条目”的语义。

### 3.3 钱包范围出现项目记账不是 Prism Core bug

这条记录是合法多对象事实：

```markdown
- [[中国银行]] [[华鼎装饰]] 付款 #记账 #装修
  - -500
```

它同时链接钱包对象和项目对象。因此：

- `linked-to-supertag target=钱包` 会包含它。
- `linked-to-current` 在华鼎项目页也可能包含它。
- `includeLinks=[[华鼎装饰]]` 也会包含它。

如果业务上要“钱包范围内排除项目相关账单”，这属于上层口径，应由 app preset、consumer/projection 或 `atom-script` 解决，不应写进 Prism Core 的默认语义。

### 3.4 日期字段不能使用通用 contains 语义

用户指出“日期包含”很奇怪，这是正确判断。当前条件 builder 已经有日期专用操作符：`日期为`、`早于`、`晚于`、`日期区间`、`本月`、`最近 N 天`、`为空`、`不为空`。

后续原则：

- 日期字段默认不提供 text contains。
- `occurredAt` 这类 timestamp 字段应按 calendar day 比较，而不是毫秒完全相等。
- `billDate` 这类 date-string 字段应走同一套日期语义。
- Query/Script/Prism pushdown 必须最终回到共享 semantic operators，避免三入口结果不同。

## 4. 当前已落地的重要改善

| 切片 | 已解决的问题 |
| --- | --- |
| Prism semantic chain | Builder 能显示 source/scope/facet/condition/group/measure 的执行顺序 |
| Prism sample trace | 样本记录能解释 scope、facet、condition、parser provenance |
| Shared semantic operators | Prism/Query/Script 的数值、日期、空值、路径比较已统一 |
| Object identity diagnostics | 同名、alias、basename 冲突可诊断，link suggestion 显示 match basis |
| Field Catalog V2 metadata | 字段可带 namespace、ownerApp、applicabilityScope、stability |
| App-owned semantic definitions | wallet/person/project/task 对象定义和协议词 owner 已进入 contract metadata |
| Semantic boundary audit | parser/core 旧债进入 residual register，新增未登记业务残留会 fail |
| Consumer/Profile debugTrace | profile dataset 能解释对象解析、direct-link 纳入、projection/live source、facets |
| Parser semantic object registry prototype | app-owned object definitions 可生成与 parser 默认 registry 等价的 ObjectTypeRegistry |
| Protocol token neutral provenance | app-owned protocol token metadata 可动态抽取 occurrence、value 和 owner metadata |
| Builder semantic metadata consumption | Builder 标签/对象范围候选开始显示 app-owned protocol/object owner metadata |

这些能力说明系统已经从“能运行”进入“能解释、能迁移、能守边界”的阶段。

## 5. P0 问题：必须优先收敛

### P0-1：Protocol token 仍停在 parser 兼容层

当前 parser 仍直接识别：

- `#记账`
- `BILL`
- `LIFE`
- `MULTI`
- `SOURCE`
- `REPAY/还款`

这些已经在 `scripts/semantic-boundary-residuals.json` 中登记为 parser protocol token 旧债，也已由 application contract 声明 owner。M22.17 已新增 neutral provenance helper，可以从 app-owned metadata 动态抽取 occurrence、value 和 owner；但 parser 默认路径仍承担部分解释和清洗行为。

优化方向：

- 短期保持 parser 输出兼容，不改 `PARSER_VERSION`。
- M22.19 已把 neutral protocol token provenance helper 接入 Profile debugTrace：只抽取 token、alias、位置、原文值、owner metadata，不在 parser/core 做业务决策。
- Builder 已在 M22.18 第一切片消费 protocol tag owner；后续继续把 owner/provenance 接入 Builder trace/chips，显示“这个 token 属于 wallet/living-cost/source contract”。
- 业务解释继续留在 app/runtime contract。

验收标准：

- `#记账/BILL/MULTI/REPAY` 的 owner 能从 wallet contract 查到。
- `LIFE` 的 owner 能从 living-cost contract 查到。
- `SOURCE` 的 owner 能从 source contract 查到。
- 新增协议词不能直接写进 parser，必须先进入 app-owned semantic definitions 或 residual register。

### P0-2：App-owned semantic definitions 还没有成为默认消费路径

M22.14 已让 app/contract 声明对象定义和协议词。M22.16 已证明 object definitions 可生成与 parser 默认 registry 等价的 registry。

剩余问题：

- `MarkdownParserRuntime` 默认仍使用 parser 自己的 `createDefaultObjectRegistry()`。
- semantic definitions 目前主要是 metadata 和 prototype，不是默认 parser factory 输入。
- 第三方 app 的 object definition conflict policy 还未定义。

优化方向：

- 在 parser runtime factory 层增加可选路径：优先使用 app-owned semantic definitions 生成 registry，fallback 到 parser 默认 registry。
- 用真实 vault fixture 验证结果与旧 parser 完全等价。
- 增加冲突策略：重复 objectType、重复 supertag、同 supertag 不同 owner、同 token 多 owner 如何处理。

### P0-3：Consumer/Profile trace 还没有产品化

M22.15 的 `debugTrace` 已经能解释 profile dataset，但目前更偏 debug metadata。

剩余问题：

- UI 里尚未形成用户友好的“纳入原因/未纳入原因”视图。
- 只有 included sample，excluded/miss 的解释还不足。
- Trace 尚未合并 app-owned semantic definition owner 信息。

优化方向：

- Profile 页面诊断模式显示可读 trace，不只显示 JSON。
- 对“为什么钱包 profile 有这条项目账单”显示 direct link path、target object、role、owner。
- 增加 excluded sample：为什么某条候选记录没进入当前 profile。
- 把 semantic definition owner、projection source、extension namespace 一起显示。

### P0-4：Projection ownership 与 Field Catalog 仍需收口

Field Catalog V2 已有 metadata。M22.20 已把 wallet/project projection-facing 字段 owner metadata 迁入 app/application contract 资源声明，但 projection payload 仍可能把通用活动字段、钱包字段、项目字段放在相近上下文。

风险：

- 用户在项目视图里看到钱包字段，误认为项目字段。
- 用户在钱包视图里看到项目投入字段，误认为钱包字段。
- Builder 如果只看 sample 字段，仍可能把跨域字段展示成同级候选。

优化方向：

- Projection registry 导出 payload field metadata。
- App contract 导出 owned fields / owned projections（M22.20 已交付 wallet/project 第一切片）。
- Builder/Field Catalog 合并 static registry、projection metadata、app metadata、sample fields（M22.20 已开始消费 contract projection field metadata）。
- 视图只突出当前 source/app 适用字段，跨域字段默认降权或折叠。

### P0-5：Builder 需要系统消费 app-owned metadata

现在 Builder 已有字段 metadata、link suggestion、semantic warnings，但它还没有系统消费 `ApplicationContractRegistry.semanticDefinitions()`。

优化方向：

- 标签候选区分普通业务标签、协议标签、对象身份标签。
- 协议 token 显示 owner app，例如 `#记账 · wallet protocol`。
- 对象范围候选来自 app-owned object definitions，而不是静态默认列表。
- link suggestion 显示 path、alias、objectType、supertag、match basis、candidate count。
- 当前条件 chips 标注来源：当前上下文、用户自定义、app preset、app-owned protocol。

## 6. P1 问题：体验与一致性优化

### P1-1：标签/链接输入仍不像 Obsidian 原生

当前已有 token 化输入和 datalist，但体验仍偏表单化。

目标形态：

- 标签输入像写 `#餐饮 #会议 !#转账`。
- 链接输入像写 `[[中国银行]]`，支持 `[[path|alias]]`。
- 候选 popover 支持键盘上下、回车、Esc、删除 token。
- 排除标签/排除链接不要求用户记分隔符，UI 上直接表达 include/exclude。
- 保存时尽量保存稳定 path，同时显示友好 label。

### P1-2：sticky 语义头部需要固定到明确容器

用户提出“当前条件”应固定，不受滚动影响。当前 CSS 已有 `.atom-prism-builder-condition-bar { position: sticky; top: 0; }`，但还需要产品级定义和测试：

- 固定的是整个 Builder 配置面板顶部，还是 modal 全局顶部。
- 配置区滚动、预览区滚动、modal 自身滚动三者要明确。
- smoke/视觉测试应验证滚动后 summary 的 bounding box 不变。

建议结构：

```text
modal header
sticky semantic summary
two-pane scroll body
footer actions
```

### P1-3：条件 builder 需要继续类型感知

当前日期、数值、枚举、路径、文本已有不同操作符。下一步应增强：

- 字段切换时自动迁移或重置不适用 operator。
- date range 提供开始/结束两个 date input。
- enum multi 支持 token 化多值。
- path 字段显示 folder/path 操作符说明。
- 对不适合当前字段的旧参数给 warning，而不是静默解释。

### P1-4：linkRole 文案继续降歧义

当前“账单钱包角色”比“钱包”更准确，但还可以继续强化：

- `wallet` role 文案：`账单首普通链接角色` 或 `账单钱包角色（位置约定）`。
- `object` role 文案：`普通对象链接角色`。
- `source` role 文案：`SOURCE 来源证据链接`。
- 对 `linked-to-supertag` 不显示 linkRole 控件，避免把目标对象身份和 linkRole 混在一起。

### P1-5：Query/Script pushdown parity 继续守门

当前 `semantic-operators` 已统一比较语义。后续每个 pushdown 优化都要遵守：

- pushdown 只做 narrowing。
- 最终结果仍由共享 semantic operators 判定。
- 日期、空值、路径、枚举、多值必须有 Prism/Query/Script parity test。

## 7. P2 问题：能力扩展

### P2-1：Graph Query runtime 还未实现

M22.8 已有 `graph-query@1` RFC。多跳关系不应塞进 Prism V1 scope。

推荐路线：

1. 先在 trusted `atom-script` 提供 `query.graph()`。
2. 每次调用必须声明 direction、depth、budget、cycle handling。
3. 返回 path trace，不只返回节点集合。
4. 没有路径 trace UI 前，不接入 Builder scope 下拉。

### P2-2：第三方 app 语义冲突策略不足

未来第三方 app 会带来：

- 同 namespace。
- 同 protocol token 不同 owner。
- 同 supertag 不同 objectType。
- 同 projection namespace。
- 同 field id 不同含义。

需要 contract registry 产出 conflict diagnostics，并在 Builder/diagnostics 中显示 package id、owner、shadow/fail/warn 策略。

### P2-3：发布线与源码线需要重新对齐

当前 packaged runtime 仍是 `dist/atom-1.3.0-rc.9.zip`。M22.13-M22.16 已改变源码线 metadata、debug trace 或 helper，但未刷新 release zip。

正式签发前必须决定：

- 是否 bump runtime version。
- 是否刷新 `main.js`、`manifest.json`、release zip。
- 是否重新跑 release package、install、acceptance、perf、UI smoke、screenshot gates。

## 8. 针对当前截图问题的判定

### 8.1 “链接到当前文件”与“包含链接 [[华鼎装饰]]”

二者不同：

- `linked-to-current` 是 scope，目标来自当前文件上下文。
- `includeLinks=[[华鼎装饰]]` 是 facet，目标写死。
- 两者同时存在会叠加为 AND。
- 如果当前文件就是 `华鼎装饰.md`，它们常常接近，但 path、alias、basename、linkRole、current context 仍可能导致差异。

### 8.2 “链接角色：对象”是否有问题

语义上没有问题，但文案和出现时机容易误导。

正确含义是：筛选 link record 的 role 为 `object`。它不是“目标对象类型为对象”，更不是“目标是项目对象”。对于 `linked-to-supertag target=钱包` 这种对象身份范围，核心执行应按目标对象的 supertag/objectType 判断，不应要求 linkRole=wallet。

当前优化方向应是：

- `linked-to-supertag` 场景不显示 linkRole 控件。
- 如果其他 facet/scope 需要 linkRole，文案必须明确“链接用途角色”。
- Trace 中显示该 role 来自 `SOURCE`、账单首普通链接或普通对象链接。

### 8.3 “钱包范围为什么有项目账单”

不是 linked-to-supertag 的核心错误。它表示记录直接链接到钱包对象；同一条记录也能链接项目对象。

如果目标是“钱包流水但排除项目成本”，应通过：

- app-owned preset 加 exclude project links。
- 项目/钱包 consumer 定义业务口径。
- `atom-script` 写复杂条件。
- 未来 graph query 或 app projection 做口径数据集。

不应把“排除项目对象”写进 Prism Core 的钱包范围默认行为。

## 9. 优化路线图

### Phase A：解释链补齐

优先级：P0

交付：

- protocol token neutral provenance helper（M22.17 已交付第一切片）。
- Builder/Profile 显示 token owner（Builder 候选 M22.18 已交付第一切片，Profile debugTrace M22.19 已交付第一切片）。
- Profile trace 产品化显示 included/excluded reason。
- linkRole 顺序/来源 warning 继续加强。

验收：

- 能解释 `#记账/BILL/LIFE/SOURCE` 属于哪个 contract。
- 能解释钱包 profile 为什么纳入某条项目相关账单。
- 不改变 parser 输出和 PrismSpec 持久 schema。

### Phase B：metadata 消费闭环

优先级：P0/P1

交付：

- Parser runtime factory 可选使用 app-owned object definitions。
- Builder object scope 候选来自 semantic definitions。
- Field Catalog 合并 app/projection metadata。
- Contract registry 输出 semantic conflict diagnostics。

验收：

- `wallet/person/project/task` 默认 registry 与 app-owned registry 等价。
- 新 app object definition 不需要直接改 parser 默认表。
- 新 protocol token 不允许绕过 contract metadata。

### Phase C：Builder 原生输入 V2

优先级：P1

交付：

- 自定义 tag/link suggestion popover。
- include/exclude token 一体化。
- link 候选显示 path/alias/objectType/supertag/match basis。
- sticky summary 的布局和视觉测试。

验收：

- `#餐饮 #会议 !#转账` 连续输入可正确形成 include/exclude tokens。
- `[[中国银行]]` 能显示重名候选与路径。
- 滚动配置区后当前条件条固定。

### Phase D：Projection ownership split

优先级：P1

交付：

- 通用 `objectActivitySummary` 与 app-specific summary 分层。
- projection payload field metadata（M22.20 已交付 app contract resource 第一切片）。
- Field Catalog 根据当前 source/app 降权跨域字段。

验收：

- 项目场景不把钱包字段当项目固有字段。
- 钱包场景不把项目投入字段当钱包固有字段。
- 如改变 payload shape，明确 projection version 决策。

### Phase E：Graph Query runtime

优先级：P2

交付：

- `query.graph()` read-only trusted script facade。
- direction/depth/budget/cycle/path trace。
- 多跳 fixture：project -> wallet -> bill、person -> project -> task。

验收：

- Prism V1 direct-link scope 保持不变。
- graph query 结果有路径解释。
- 无路径 trace UI 前不接入 Builder scope。

### Phase F：发布收口

优先级：P1

交付：

- runtime version/package 决策。
- build/release/install/acceptance/perf/UI/screenshot 全部门禁刷新。
- evidence index 对齐新 artifact。

验收：

- 源码线和 release zip 不再混淆。
- current-line evidence index 明确哪些是 docs-only、source-only、packaged runtime。

## 10. 不建议做的修补

1. 不建议把 `linked-to-supertag target=钱包` 改成自动排除项目链接。
   - 这会把业务口径写死进 Prism Core。

2. 不建议让 `linkRole=wallet` 等同于目标对象是钱包。
   - role 是链接用途；目标对象身份是 objectType/supertag。

3. 不建议继续向 parser 直接添加新业务协议词。
   - 新协议词必须先进 app-owned semantic definitions 或 RFC。

4. 不建议把多跳关系藏进 Prism V1 scope。
   - 多跳必须有 graph query schema、budget、path trace。

5. 不建议只靠文档解释 UI 混淆。
   - Builder/Profile 必须直接显示当前执行语义和匹配原因。

## 11. 建议门禁

Docs/report-only：

- `git diff --check`
- `node --test --import tsx tests/current-line-evidence-index.test.ts tests/graph-query-rfc.test.ts`

Semantic metadata/source：

- `npm run typecheck`
- `node --test --import tsx tests/application-contracts.test.ts tests/semantic-boundary.test.ts tests/parser-semantic-object-registry.test.ts`
- `npm run audit:semantic-boundary`
- `npm test`

Builder/UI：

- `npm run smoke:ui`
- `npm run audit:ui-screenshots -- --strict`

Release：

- `npm run build`
- `npm run audit:bundle-budget`
- `npm run audit:release-package`
- `npm run audit:install-simulation`
- `npm run audit:acceptance-install`
- `npm run audit:perf-budget`

## 12. 最终建议

下一步不应扩大 Prism Core 业务能力，而应推进四个收口：

1. Protocol token neutral provenance：M22.17 已完成 helper，M22.19 已接入 Profile debugTrace；下一步接入 Builder trace/chips，让协议词 owner 可解释但不改变 parser 输出。
2. Builder metadata consumption：让 app-owned semantic definitions 进入候选、chip、warning、trace。
3. Profile trace 产品化：在专业 app 页面暴露纳入、排除、owner 和 projection/source 解释。
4. Projection/Field ownership：M22.20 已让 wallet/project projection-facing 字段 owner 成为可消费 metadata；下一步处理 projection registry/runtime metadata 与 payload 物理分层。

这条路线可以继续保留现有 Markdown 兼容性，同时把系统从“功能能跑”推进到“语义可解释、边界可审计、扩展可治理”。
