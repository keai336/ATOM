# Prism 观察视图

最后更新：2026-05-27

Prism 是 `atom-view` 与 `atom-script` 之间的只读观察层。它让用户以声明式规格选择原子、筛选 facet、聚合并展示结果，同时保持 App 对业务解释的所有权。

## 边界

```text
Markdown -> Parser / Index -> PrismSpec + Executor -> UICore
                                      -> atom-view type: prism
                                      -> Builder preview
                                      -> atom-script prism facade
```

- Prism 不写回原始 Markdown，只有用户确认插入 block 的动作会修改编辑器。
- Prism 不改变 parser、atom id 或 index schema。
- 专业业务规则仍属于 App/Preset，例如财务视图是否默认排除 `#转账`。
- 旧 `lifeos-view` / `lifeos-script` 不恢复，公共入口仍为 `atom-view` 与 `atom-script`。

## Script Facade

`atom-script` 可选使用单一 `prism` facade。`prism.execute(spec)` 返回 records、facet buckets、aggregate buckets 与来源证据供脚本继续组合；`prism.render(spec)` 直接走相同 UICore 呈现。两者不暴露写入、底层 store、网络或任意导入能力。

```js
const result = await prism.execute({
  schema: "prism@1",
  source: { kind: "atoms", atomType: "event" },
  scope: { kind: "linked-to-current" },
  transform: { kind: "group", groupBy: "link" },
  measure: { kind: "count" },
  visual: { kind: "rank", title: "直接链接聚合" }
});
views.list(result.buckets, {
  title: "链接桶",
  item: (bucket) => ({ title: bucket.label, meta: [`${bucket.count} 条`] })
});
```

## 一等 Facet

`tag` 与 `link` 是 V1 必须支持的一等维度，不只是附加过滤字段。

| Facet | 必须能力 | 典型用途 |
| --- | --- | --- |
| `tag` | include/exclude、any/all、按标签聚合、点击桶查看来源原子 | 类别排行、标签占比、活动筛选 |
| `link` | 当前页/指定目标 scope、include/exclude、按直接链接聚合、角色约束、点击桶查看来源原子 | 按项目、人物或钱包观察记录 |

Core 负责批量读取 `queryTags()` / `queryLinks()`、归一和分桶。App 负责协议标签默认值、链接角色的业务解释与专业度量。

## App-Owned Presets

可复用业务入口以 `prism-preset@1` 注册在应用包上，而不是写入 Core 默认值。内置首批 preset：

| 应用 | Preset | Facet 口径 |
| --- | --- | --- |
| `finance` | 支出标签排行 | `bill` 支出、排除 `#转账`、按 `tag` 汇总金额 |
| `events` | 活动关联页面排行 | `event` 按 direct object `link` 聚合次数 |
| `project` | 当前项目活动标签 | direct link 限定当前项目，再按 `tag` 聚合事件 |

外部应用可在 `AppPackageManifest.prismPresets` 声明同一版本化规格，并用 app-owned action 将其暴露到插入流程。设置应用中心与应用图谱会显示 preset 的归属。

## PrismSpec V1

V1 的交付矩阵：

| 部分 | 支持 |
| --- | --- |
| source | `atoms` 和可选 `atomType` |
| scope | `all`、`current-file`、`linked-to-current`、`linked-to-target`、`linked-to-supertag` |
| facet | `tag` / `link` 筛选、单轴聚合、钻取 |
| filter | 类型感知字段过滤，包含日期、数值、枚举、路径和文本字段 |
| condition | 简单 AND/OR 逻辑与条件树执行层 |
| measure | `count`、`sum`、`average` |
| sort | `value`、`count`、`label`、`day`、`recent` |
| visual | `list`、`timeline`、`heatmap`、`rank`、`doughnut`、`line` |
| evidence | `none`、`selected`、`panel` |

声明式示例：

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: bill
excludeTags: 转账
groupBy: tag
measure: sum
valueField: amount
visual: rank
sortBy: value
sortOrder: desc
evidence: selected
title: 消费分类排行
```
````

链接聚合示例：

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: event
includeTags: 工作
groupBy: link
linkRole: object
measure: count
visual: rank
title: 关联页面活动排行
```
````

对象标签范围示例：

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: bill
scope: linked-to-supertag
target: 钱包
groupBy: day
measure: sum
valueField: amount
visual: heatmap
title: 钱包账单热力图
```
````

Builder 会把 `scope: linked-to-supertag` 视为“筛选那些直接链接到某类对象的原子”。例如 `target: 钱包` 会先找到 supertag 或 objectType 为钱包的钱包对象，再筛选直接链接到这些对象的账单或事件；它不会把项目对象的业务语义混入钱包范围。`linkRole` 只在 direct link scope、link facet 或 link 聚合相关时显示。

Builder 的执行顺序是 `source/atomType -> scope -> facet -> field filters/condition -> transform/group -> measure -> visual`。`链接到当前文件` 是 scope，`包含链接 [[页面]]` 是 link facet；两者同时存在时是 AND 关系。`linked-to-supertag target=钱包` 表示“直接链接到钱包对象”，不表示自动排除同时链接项目、人物或任务的记录。完整术语见 [语义系统词典](./semantic-system.md)。

Builder 的字段过滤器会根据当前 scope 样本识别字段类型。`occurredAt`、`billDate`、`createdAt`、`updatedAt` 显示日期输入和日期操作符，不显示文本 `contains`；`amount`、`time`、`emotion`、`line` 显示数值输入和区间控件；`atomType`、`parserVersion` 等低基数字段显示枚举候选和多值 token。`occurredAt` 的当天和区间条件会编译成明确的时间戳边界；数值区间会编译成 `>=` 与 `<=`；枚举多选会编译成 OR/AND 条件组；空值判断使用 `isEmpty` / `isNotEmpty`。

Builder Preview 的“语义解释”面板读取 Prism executor 的 sample trace。它解释样本记录是否被包含、在哪个阶段被排除，以及 scope、tag/link facet、字段 filter、condition 的命中原因。`linked-to-supertag` trace 会显示命中的链接和对象 `supertag/objectType`，用于区分“链接目标是钱包对象”和“同一条记录还链接项目对象”。

`1.3.0-rc.9` 之后，“语义解释”还会显示非持久 parser provenance。它不会改变 Markdown parser 输出，只在 trace 中说明 `atomType`、`occurredAt`、`amount`、`linkRole` 这类基础事实可能来自 `#记账`、`BILL`、路径日期、金额值、`SOURCE` 前缀或账单首链接规则。

标签和链接筛选在 Builder 中使用 token 输入。标签可写 `#餐饮 #会议 !#转账`，链接可写 `[[中国银行]]` 或 `[[04 项目/FSWB|FSWB]]`；保存到 Prism block 时仍保持 `includeTags`、`excludeTags`、`includeLinks`、`excludeLinks` 这些稳定参数。

## 版本规则

- 文档与 RFC 收口停留在 `1.2.0-beta.7`，不提升 runtime 版本。
- Prism runtime 首次进入 `1.3.0-alpha.1`。
- App-owned Prism presets 与 beta readiness 在 `1.3.0-beta.1` 交付。
- Builder 条件透明化、字段候选和用户自定义预设在 `1.3.0-beta.2` 交付。
- Workflow Shell 起步、条件逻辑、排序、来源显隐和防回顶交互在 `1.3.0-beta.3` 交付。
- 单指标 heatmap 与跟随 period/day 的来源面板在 `1.3.0-beta.5` 交付；原计划 `beta.4` 的动态热力图范围随本切片一并发布，未单独产出 artifact。
- 插入/新建共享 Workflow Shell 抽象、显式 selection/work pane 和三端截图证据在 `1.3.0-beta.6` 交付。
- Builder 结构重渲染后的内部 pane 滚动保持在 `1.3.0-beta.7` 交付。
- Builder sticky 条、类型感知过滤、token 化标签/链接输入、对象标签范围 UX 和 `occurredAt` 当天比较在 `1.3.0-rc.2` 交付。
- Prism 条件 builder、日期/数值区间、枚举多值、空值操作符和高级条件 round-trip 在 `1.3.0-rc.3` 交付。
- Builder 语义执行链路、预览 step counts、linkRole/supertag 边界提示和语义词典在 `1.3.0-rc.4` 交付。
- Prism sample-level Semantic Trace 与 Builder“语义解释”面板在 `1.3.0-rc.5` 交付。
- Prism、atom-query 与 atom-script 共享 semantic operators，并把 Query `isEmpty/isNotEmpty` 纳入同一比较语义，在 `1.3.0-rc.6` 交付。
- Object identity diagnostics、Builder 链接建议元数据和 Prism trace match basis 在 `1.3.0-rc.7` 交付。
- Field Catalog 字段来源与样本适用性 metadata 在 `1.3.0-rc.8` 交付。
- Parser provenance trace 与 Script query occurredAt day-equality pushdown parity 在 `1.3.0-rc.9` 交付。
- Parser 输出、atom identity 与 index schema 不改变时，`PARSER_VERSION` 保持 `1.0.2`。
- `v1.0.0` final 不属于此能力线。
