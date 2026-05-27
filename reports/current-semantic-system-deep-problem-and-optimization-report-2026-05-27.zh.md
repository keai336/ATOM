# 当前语义系统深度问题与优化报告

日期：2026-05-27

范围：`atom` / LifeOS 插件当前语义系统。覆盖 Markdown Parser、Atom/Object/Link/Tag、Runtime Contract、Application Contract、Projection/Consumer、Prism、Query、Script、Prism Builder UI、边界审计与发布影响。

当前基线：

- Runtime：`atom@1.3.0-rc.9`
- Parser：`PARSER_VERSION = 1.0.2`
- Index：`INDEX_SCHEMA_VERSION = 4`
- Prism：`PRISM_SCHEMA_V1 = prism@1`
- 当前 release zip：`dist/atom-1.3.0-rc.9.zip`
- M22.13 / M22.14 已在源码线上落地 metadata registry，但未刷新 release zip。

## 结论摘要

当前语义系统不需要推倒重来。它的核心方向是对的：Markdown 是事实源，Index 是可重建缓存，Atom/Object/Link/Tag 是基础事实，Contract/Application Contract 负责解释，Projection/Consumer/Prism/Query/Script 负责消费。真正的问题不是“没有语义系统”，而是系统已经有了很多语义，但这些语义还没有完全做到可见、可诊断、可迁移、可扩展。

最重要的判断是：

1. Prism Core 应继续保持通用、只读、direct-link、可解释，不承载钱包、项目、还款、生活成本等复杂业务口径。
2. 上层复杂分析应该放到 app-owned preset、consumer/projection 或 `atom-script`，不是继续扩大 Prism scope/filter 的业务含义。
3. 当前 parser 仍保留对象定义、协议词、首链接角色等历史兼容逻辑；这些不是立刻错误，但已经进入迁移债清单。
4. Field Catalog V2 和 app-owned semantic definitions 已经把“迁移目标”变成机器可读 metadata；下一步应让 parser、Builder、consumer 真正消费这些 metadata。
5. Profile/consumer debug trace 已作为 M22.15 第一切片落地，parser semantic object registry prototype 已作为 M22.16 第一切片落地，protocol token neutral provenance helper 已作为 M22.17 第一切片落地，Builder semantic metadata consumption 已作为 M22.18 第一切片落地，Profile debug trace protocol owner 已作为 M22.19 第一切片落地，Projection ownership field metadata 已作为 M22.20 第一切片落地；后续最值得推进的是 Builder trace/chip metadata、runtime projection maintenance registry 和原生式输入体验。

对于钱包/项目混淆案例，当前正确语义仍然是：

> `linked-to-supertag target=钱包` 表示筛选那些直接链接到 `supertag/objectType` 为钱包的对象的 atom。它不会自动排除同一条记录上同时链接项目对象的账单。

一条账单同时链接钱包和项目，是合法的多对象事实。是否排除项目相关记账，是业务口径，应由 app preset、consumer/projection 或 JS 解决。

## 当前架构地图

```text
Markdown 文件
  -> Parser
    -> Source / Object / Atom / Link / Tag
      -> Runtime Contract -> Extension
      -> Projection -> Consumer
      -> Prism / Query / Script
        -> Builder / App View / Dashboard
```

| 层 | 当前职责 | 成熟度 | 主要风险 |
| --- | --- | --- | --- |
| Markdown | 用户事实源 | 高 | 用户写法自由导致 parser 推断压力大 |
| Parser | 抽取基础事实、兼容旧协议 | 中 | 仍有 app 语义、协议词、对象定义旧债 |
| Atom/Object/Link/Tag | 统一事实模型 | 中高 | linkRole、supertag、tag 容易被用户混淆 |
| Runtime Contract | 把基础事实解释成 extension | 中高 | warnings 和解释来源还未产品化 |
| Application Contract | 声明 app 拥有的模板、视图、语义定义 | 中 | metadata 已有但消费链路不足 |
| Projection/Consumer | 聚合和稳定读取视图数据 | 中 | projection payload 跨域混杂，consumer trace 已有第一切片但仍需产品化 |
| Prism | 通用只读观察层 | 中高 | direct-link 语义易被误解成业务范围 |
| Query/Script | 轻量查询与高级逃生口 | 中高 | pushdown parity 需要持续守住 |
| Builder UI | 语义配置与预览 | 中高 | 原生式标签/链接输入、固定头部、解释入口仍可提升 |

## 关键语义边界

### 1. Scope / Facet / Condition

Prism 执行顺序是：

```text
source -> scope -> facet include/exclude -> field filters/condition -> transform -> measure -> visual
```

这意味着：

- `linked-to-current` 是 scope，先裁剪记录全集。
- `includeLinks=[[华鼎装饰]]` 是 link facet，在 scope 之后继续过滤。
- 两者同时存在是 AND，不是互相替代。
- `linked-to-supertag target=钱包` 是“链接到钱包对象”，不是“钱包流水业务口径”。

当前 Builder 已有执行链路、step counts 和 trace，但仍应继续在 UI 上强化“先范围、再过滤”的顺序。

### 2. linkRole / objectType / supertag

`linkRole` 是 parser 给 atom 内某条链接分配的用途角色。当前规则仍包括：

- `SOURCE:[[...]]` 附近链接是 `source`。
- `bill` atom 中第一条普通链接通常是 `wallet`。
- 其他普通链接通常是 `object`。

`objectType` 和 `supertag` 是被链接页面的身份。二者不是同一个层面。

风险：

- 用户选择 `linkRole=wallet` 时，可能以为筛的是钱包对象。
- 实际筛的是 parser 认为“这条链接承担钱包角色”的链接。
- 如果账单先写项目、再写钱包，首链接规则可能导致 role 与用户直觉不一致。

优化方向：

- Builder 中继续把 `linkRole=wallet` 显示为“账单钱包角色/首链接角色”，不要显示成“钱包对象”。
- Trace 中展示 role 来源：SOURCE 前缀、账单首链接、普通对象链接。
- 对“存在钱包对象链接但不是 wallet role”的账单给 warning。

### 3. tag / protocol tag / supertag

当前 tag 体系至少有三层：

- 普通 atom tag：用户分类，例如 `#装修`、`#餐饮`。
- 协议标签或协议词：例如 `#记账`、`BILL`、`LIFE`、`MULTI`、`REPAY/还款`。
- object supertag：对象页身份，例如 `钱包`、`项目`、`人物`、`任务`。

这些在用户界面里容易压缩成“标签”，但工程语义不同。M22.14 已让 app/contract 声明协议词 owner，下一步应让 Builder 消费这些声明，区分协议标签和普通业务标签。

### 4. Field source / owner / applicability

M22.13 已让 Field Catalog 增加 `namespace`、`ownerApp`、`applicabilityScope`、`stability`。这解决了裸字段列表的一部分问题，但它目前仍是第一版 registry：

- `amount`、`billDate` 等 parser value 字段已有 owner metadata。
- `currentBalance`、`expectedEffort` 等 projection-facing 字段已有静态 metadata。
- 未登记字段仍会作为 sample 字段出现。

剩余问题：

- app package/application contract 尚未自动导出 owned fields。
- projection registry 尚未自动导出 payload field metadata。
- Builder 仍需更明确地区分“当前样本出现过”和“稳定声明字段”。

## 已经解决或明显改善的部分

| 切片 | 状态 | 价值 |
| --- | --- | --- |
| Prism 执行链路与 step counts | 已落地 | 用户能看到 source/scope/facet/condition 数量变化 |
| Prism sample trace | 已落地 | 可解释样本为何纳入或排除 |
| 共享 semantic operators | 已落地 | Prism/Query/Script 的日期、空值、路径等比较语义对齐 |
| Object identity diagnostics | 已落地 | 重名对象、重复 alias、match basis 可诊断 |
| Parser provenance trace 第一版 | 已落地 | 可解释 atomType、日期、金额、linkRole 来源 |
| Semantic boundary audit | 已落地 | Prism Core/App 边界进入自动化门禁 |
| Semantic residual register | 已落地 | parser/core 旧业务残留有 reason 和 migration target |
| Parser object definition ownership guardrail | 已落地 | `wallet/person/project/task` 默认对象定义变成可审计迁移债 |
| Parser protocol token ownership guardrail | 已落地 | `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` 变成可审计迁移债 |
| Field Catalog V2 metadata registry | 已落地 | 字段来源、owner、适用范围有解释 metadata |
| App-owned semantic definitions registry | 已落地 | 对象定义和协议词 owner 已进入 application contract metadata |
| Consumer/Profile debug trace | 已落地第一切片 | Profile dataset 可解释对象解析、direct-link 纳入、projection/live source、facets 和 extensions |

## 当前主要问题

### P0-1：app-owned semantic definitions 已有 parser object registry 等价消费原型

当前状态：

- `src/contracts/application-contracts.ts` 已支持 `semanticDefinitions`。
- wallet/person/project/task/living-cost/source 已声明对象定义或协议词 owner。
- `src/parser/registries.ts` 仍有 `createDefaultObjectRegistry()`，直接注册 `wallet/person/project/task`。
- M22.16 已新增 `src/parser/semantic-object-registry.ts`，可从 app-owned semantic object definitions 生成与默认 parser object registry 等价的 registry。

问题：

- app contract 已经能说“这个对象定义归我”，且已有可选 helper 能生成等价 registry。
- `MarkdownParserRuntime` 默认仍使用自己的默认注册表；当前还不是“所有权已真正迁移”。

建议：

- 在 parser/runtime factory 层增加可选消费路径：优先使用 app-owned semantic definitions 生成 object registry，fallback 到 parser 默认 registry。
- 用真实库或更大 fixture 验证对象识别完全等价。
- 验证稳定后，再考虑移除 parser 默认对象定义旧债。

### P0-2：parser protocol token 仍是兼容层旧债

当前 parser 仍识别：

- `#记账`
- `BILL`
- `LIFE`
- `MULTI`
- `SOURCE`
- `REPAY/还款`

这些都已经进入 residual register，并由 M22.14 映射到 app/contract owner。但 parser 仍直接参与解释。

建议：

- 短期保持兼容，避免破坏旧库。
- M22.19 已把 M22.17 neutral protocol token/provenance 接入 Profile debugTrace；业务解释仍交给 app/runtime contract。
- Builder 已在 M22.18 第一切片读取 app-owned protocol tag metadata；后续还需把 owner/provenance 接入 Builder trace/chip 和完整原生式输入体验。

### P0-3：Profile/consumer debug trace 已有第一切片，仍需产品化

Prism Builder 已有 sample trace。M22.15 已为 profile dataset 增加非持久 `debugTrace`，让 object/project/wallet profile 能解释对象解析、direct-link 纳入、projection/live source、facets 和 extensions。

已覆盖的典型问题：

- 钱包页面 summary 为什么包含这条账单？
- 项目页面 activity 为什么把某条记录算进来？
- projection 数据来自哪些 atom/extension？
- live fallback 与 projection 读取路径是否一致？

后续建议：

- 在 UI 上把 trace 从 JSON debug panel 进一步产品化，显示成可读的“纳入原因”列表。
- 增加 excluded sample 或 query miss 解释，帮助判断“为什么没有这条记录”。
- 与 app-owned semantic definitions 合并，显示对象定义与协议词 owner。

当前第一切片已经覆盖“专业 app 页面结果不可解释”的主要盲区，但还不是最终用户级调试体验。

### P0-4：Projection payload 跨域混杂仍会误导 Field Catalog 和用户

当前共享 object summary 让钱包、项目、人物、任务复用一套 projection 逻辑。好处是实现简单、性能可控；问题是 payload 附近容易同时出现通用活动字段、钱包字段、项目字段。

风险：

- 项目对象页面看到钱包字段，误以为项目固有字段。
- 钱包对象页面看到项目字段，误以为钱包固有字段。
- Field Catalog 如果只采样字段，会把跨域字段展示成同级候选。

当前状态：

- M22.20 已把 wallet/project projection-facing 字段 owner metadata 迁入 app/application contract 资源声明，并让 Builder 把这些 metadata 注入 Field Catalog。
- 当前还没有改变 `objectSummaryProjection()` flattened payload；跨域字段的物理兼容层仍存在。

建议：

- 短期继续使用 M22.20 的 contract-owned projection field metadata 标注 owner/applicability。
- 中期拆分 `objectActivitySummary` 和 app-specific summary。
- 任何 projection payload 变更都必须评估 `PROJECTION_VERSIONS`。

### P0-5：linkRole 顺序规则仍需强诊断

账单首链接作为 `wallet` role 是兼容性设计，但它对书写顺序敏感。

建议：

- Trace 显示“wallet role 来自账单第一普通链接”。
- 如果账单中存在 wallet object link，但它不是 wallet role，提示“钱包链接顺序可能不符合 parser 规则”。
- 不要把 `linkRole=wallet` 重定义成“目标对象是钱包”；目标对象应由 `linked-to-supertag target=钱包` 判断。

### P1-1：Builder 原生式输入体验仍可升级

当前 token/datalist 已比纯文本好，但仍与 Obsidian 原生 `#`、`[[` 的体验有差距。

建议：

- 自定义 tag/link suggestion popover。
- 支持 `#` 触发标签、`[[` 触发链接。
- 支持键盘上下、回车、删除 token。
- 链接建议显示页面名、路径、alias、objectType、supertag、match basis。
- 排除标签也 token 化，不要求用户记 `!`、逗号、空格等语法细节。

### P1-2：Application Contract metadata 已进入 Builder 候选，仍未成为完整解释源

M22.14 已提供 semantic definitions。M22.18 已让 Builder 标签候选和对象范围候选消费其中一部分 metadata；M22.19 已让 Profile debugTrace 消费 protocol token owner；M22.20 已让 Builder/Field Catalog 消费 app-owned projection field metadata。剩余缺口是 Builder trace/chips、完整 link suggester、对象身份冲突提示和 projection payload 物理分层。

建议：

- Builder 继续扩大 `ApplicationContractRegistry.semanticDefinitions()` 的消费面。
- 标签候选已可标注 protocol token owner，后续应进入 chips/trace。
- 对象范围候选已可标注 object definition owner，后续应进入可读解释面板。
- 当前条件 chips 可以显示“此条件来自 app-owned preset / 用户自定义 / 当前上下文”。

### P1-3：runtime projection maintenance 仍有 app-specific 残留

`AtomRuntime` 仍调度 finance projection dependency compaction 和 finance namespace rebuild。它已登记为 residual warning。

建议：

- 增加 app-owned projection maintenance registry。
- Runtime 只调度通用 maintenance task。
- finance app 声明自己的 projection maintenance 行为。

### P1-4：Graph Query 仍停留在 RFC

M22.8 已把多跳关系定义为独立 `graph-query@1`，这是正确方向。当前 runtime/API 尚未实现。

建议：

- 先做 trusted `atom-script query.graph()` prototype。
- 必须带 direction、depth、budget、cycle handling 和 path trace。
- 在没有路径 trace UI 前，不接入 Prism Builder scope 下拉。

### P2-1：外部 app/package 语义冲突策略还不完整

未来第三方 app 可能引入：

- 重复 namespace。
- 同 supertag 不同 objectType。
- 同协议词不同 owner。
- 同 projection namespace。
- 同 template/action id。

建议：

- contract/package registry 给出冲突诊断。
- owner metadata 必须显示 package id。
- semantic definitions 需要 conflict policy：fail、warn、shadow、namespace qualify。

## 优化路线图

### Phase 1：解释能力补齐

优先级：P0

目标：让专业页面和 Builder 一样可解释。

交付：

- Consumer/Profile debug trace。
- linkRole 顺序 warning。
- Builder 消费 app-owned semantic definitions。
- 标签/链接候选显示 owner、路径、objectType/supertag。

验收：

- 钱包 profile 能解释某条账单为什么被纳入。
- 项目 profile 能解释某条 activity/账单为什么与项目相关。
- Builder 能区分 protocol tag 与 business tag。

### Phase 2：所有权迁移原型

优先级：P0/P1

目标：把已登记旧债从“文档和审计”推进到“等价消费”。

交付：

- Parser object registry 从 app-owned semantic definitions 等价生成。
- Protocol token neutral extraction prototype（M22.17 已交付中立 occurrence/provenance helper）。
- Parser 输出保持兼容。
- strict audit 继续 0 fail，warning 数量不增加。

验收：

- 生成 registry 与 `createDefaultObjectRegistry()` 对 wallet/person/project/task 完全等价。
- `#记账/BILL/LIFE/MULTI/SOURCE/REPAY/还款` owner 能从 application contract 查到。
- 不改变 `PARSER_VERSION`，除非持久输出发生变化。

### Phase 3：Projection / Field Catalog 收口

优先级：P1

目标：降低跨域 payload 对用户和 Builder 的误导。

交付：

- App contract/package 导出 owned fields（M22.20 已交付第一切片）。
- Builder/Field Catalog 自动合并 static registry + projection metadata + app metadata（M22.20 已覆盖 wallet/project projection-facing 字段）。
- Projection registry 也导出 payload field metadata，减少 contract 与 runtime definition 分离。
- 决策是否拆 `objectActivitySummary` 与 app-specific summary。

验收：

- 项目场景不会把钱包余额字段显示成项目通用字段。
- 钱包场景不会把项目投入字段显示成钱包通用字段。
- 如改 projection payload，必须更新 projection version 决策。

### Phase 4：Graph Query runtime prototype

优先级：P2

目标：支持多跳关系，但不污染 Prism V1 direct-link 语义。

交付：

- `query.graph()` trusted script facade。
- edge/direction/depth/budget/cycle/path trace。
- 最小测试覆盖项目 -> 钱包 -> 账单、人物 -> 项目 -> 任务等模式。

验收：

- `linked-to-current`、`linked-to-target`、`linked-to-supertag` 行为不变。
- graph query 有独立 schema 和预算。
- 结果能解释路径，不只返回节点集合。

### Phase 5：发布线收口

优先级：P1

目标：把 M22.13/M22.14 之后的 runtime source changes 与 release artifact 对齐。

交付：

- 决定下一 runtime version。
- 重新跑 typecheck/test/build/smoke/audit gates。
- 刷新 release zip。
- 更新 current-line evidence index。

注意：

- M22.13/M22.14 已改变 runtime source 的 metadata 行为，但未刷新 release zip。
- 任何正式签发都需要重新走 release package、install、acceptance、perf、UI smoke 等门禁。

## 不建议做的事

1. 不建议把 `linked-to-supertag=钱包` 改成自动排除项目链接。
   - 这会把业务口径塞进 Prism Core。
   - 一条账单同时关联钱包和项目是合法事实。

2. 不建议让 `linkRole=wallet` 等同于目标对象是钱包。
   - role 是链接用途。
   - objectType/supertag 是目标对象身份。

3. 不建议继续把更多业务协议词直接塞进 parser。
   - 新协议应先进入 app contract 或 RFC。
   - parser 只保留兼容提取和 neutral provenance。

4. 不建议在 Prism V1 里加入多跳图遍历。
   - Prism V1 的价值是 direct-link、可解释、可序列化、可预算。
   - 多跳应走独立 graph query。

5. 不建议用文档替代 UI 解释。
   - 文档是基线，Builder/Profile 必须显示当前执行语义和匹配原因。

## 建议验收门禁

报告和 docs-only 改动：

- `git diff --check`
- 相关静态文档测试：`node --test --import tsx tests/current-line-evidence-index.test.ts tests/graph-query-rfc.test.ts`

涉及源码 metadata / Builder / consumer trace：

- `npm run typecheck`
- `node --test --import tsx tests/application-contracts.test.ts tests/prism-field-catalog.test.ts tests/prism-executor.test.ts tests/semantic-boundary.test.ts`
- `npm run audit:semantic-boundary`
- `npm test`

涉及 UI 布局或交互：

- `npm run smoke:ui`
- `npm run audit:ui-screenshots -- --strict`

涉及发包：

- `npm run build`
- `npm run audit:bundle-budget`
- `npm run audit:release-package`
- `npm run audit:install-simulation`
- `npm run audit:acceptance-install`
- `npm run audit:perf-budget`

## 最终判断

当前语义系统已经从“能索引和执行”进入“需要解释、诊断、所有权迁移”的阶段。M22 的前半部分已经把 Prism 的核心混淆点、对象身份、字段来源、parser provenance、consumer/profile trace 和边界审计做出基础闭环；接下来最关键的是让这些 metadata 继续进入 parser consumption、Builder explanation/chips 和 app-owned projection maintenance。

短期不要扩大 Core 业务语义。正确路线是小核心、大解释层、app-owned semantics、Script 处理复杂业务、Graph Query 独立建模。
