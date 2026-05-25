# atom Prism Builder 与脚本体系执行路线评估报告

日期：2026-05-25  
修订日期：2026-05-26（将 Link / Tag 提升为一等筛选与聚合维度）  
报告性质：后续能力规划 / 架构路线评估  
当前基线：`1.2.0-beta.7`，commit `53db001`  
Parser 版本：`1.0.2`  
建议目标版本线：`1.3.0-alpha.x -> 1.3.0-beta.x`  

## 1. 执行摘要

本报告评估三项后期构想：

1. 完善基础脚本体系，使高级用户能表达更多只读分析与可视化需求。
2. 将普通用户创建 `atom-view` 的过程改造成问卷式、可预览的低代码流程，例如选择原子、范围、过滤方式、聚合方式与视图类型，最终生成可保存的视图。
3. 保持现有高级脚本通道稳定，不因低代码能力而破坏已有使用方式。

结论如下：

| 问题 | 结论 |
| --- | --- |
| 是否值得做 | 值得做。它能补齐固定 App View 与自由脚本之间的中间层。 |
| 是否应直接修改现有 `atom-view` 的渲染含义 | 不应。问卷化只发生在“创建/插入过程”，已落盘的 block 继续确定性渲染。 |
| 是否应默认生成 JavaScript | 不应。默认生成声明式、可版本化的 `atom-view type: prism` 规格。 |
| 是否应扩大脚本写入或系统权限 | 不应。脚本继续以只读分析和 UI 表达为主。 |
| 是否破坏当前架构 | 按本报告路线不会推翻架构，而是增加一层通用只读观察能力。 |
| 是否影响插件生态 | 追加式发布时影响低；强制迁移既有 view/script/app 时影响高，应禁止。 |
| Link / Tag 是否为首版必需能力 | 是。二者必须同时支持筛选、聚合和聚合桶钻取，不是可选增强。 |
| 是否适合放进 `1.2.0-beta.8` | 不适合。该能力是新的产品层，建议开 `1.3.0` 功能线。 |

建议引入暂定名称 **棱镜（Prism）**：

```text
Atom    = Markdown 中的事实
Prism   = 面向事实的只读选择、过滤、转换和呈现规格
App     = 拥有业务语义、专业资源和固定工作流的应用
Script  = 高级用户的自由组合入口
```

Prism 的目标不是取代 App，也不是将所有功能塞进 Core。它应成为：

```text
固定专业应用视图 <-> Prism 低代码观察视图 <-> atom-script 自由脚本
```

之间清晰的中间层。

本路线增加一条硬规则：`tag` 与 `link` 不是附属过滤参数，而是 Prism V1 的一等 **facet / dimension**。V1 必须支持按标签和链接筛选、按标签和链接聚合，并从聚合结果钻取回真实原子证据；缺少其中任一环节，都不能认为 Prism 的观察闭环成立。

## 2. 现状基线与事实核对

### 2.1 当前稳定公开入口

当前代码块入口只有三类：

| 入口 | 当前职责 | 证据 |
| --- | --- | --- |
| `atom-view` | 读取 `type + params` 并调用已注册 view renderer | `src/plugin/code-block-processors.ts`、`src/view/view-registry.ts` |
| `atom-query` | 声明式查询并呈现表格、列表、卡片或时间线 | `src/query/query-parser.ts`、`src/query/query-renderer.ts` |
| `atom-script` | 执行受约束的只读脚本并调用共享视图 facade | `src/script/script-context.ts`、`src/script/script-runner.ts` |

旧 `lifeos-view` 与 `lifeos-script` 已不属于 active runtime，不应因 Prism 设计重新引入兼容别名。

说明：构想中提到的 `atomjs` 在当前代码中没有独立公共 block 名称。若其含义是高级脚本能力，现有正式入口应继续称为 `atom-script`，避免新增第二套公共命名。

### 2.2 当前脚本能力

`atom-script` 当前已经具备：

| 能力 | 当前状态 |
| --- | --- |
| 查询 atoms / objects / extensions / projections | 已有 |
| `where` 条件比较、排序、limit | 已有 |
| `views.list()` | 已有 |
| `views.timeline()` | 已有 |
| `views.heatmap()` | 已有，但调用方需自行准备按日汇总数据 |
| `views.chart.line()` / `views.chart.doughnut()` | 已有 |
| raw `ui` / `chart` 高级渲染入口 | 仍保留 |
| raw Obsidian `app` | 未暴露 |
| raw `ViewKit` | 已移除 |
| 写入 Markdown / 写入 IndexStore | 不提供 |

这个基础适合继续增强“只读计算与呈现”，不适合扩成自动写入或任意运行环境。

### 2.3 当前声明式查询能力

`atom-query` 当前覆盖：

| 维度 | 当前支持 |
| --- | --- |
| 数据源 | atoms / objects / extensions / projections |
| 条件 | `=`, `!=`, `>`, `<`, `>=`, `<=`, `contains`, `startsWith` |
| 排序和数量限制 | 支持 |
| 输出 | table / list / cards / timeline |
| 按日或标签聚合 | 不支持 |
| 页面关系范围，如“与当前页面有关” | 不支持为一等概念 |
| heatmap / line / doughnut / rank 直出 | 不支持 |
| 中间步骤预览 | 不支持 |

因此，问卷视图不能仅仅成为 `atom-query` 的可视化表单包装；它需要独立但共享基础查询能力的组合执行模型。

### 2.4 当前最接近 Prism 的已有视图

`bill-heatmap` 已体现出用户所述流程的局部样板：

```text
账单/专注/全部
 -> 标签包含/排除
 -> 链接包含/排除
 -> 金额/时间/次数口径
 -> 日历热力图
 -> 来源时间线
```

问题在于，该流程目前位于 finance app view 内部实现。如果直接复制到新的问卷 UI 或脚本 API，会产生三套过滤、聚合与渲染规则：

```text
bill-heatmap 内部实现
Prism Builder 内部实现
atom-script 用户或 facade 实现
```

正确路线应先提取通用、只读、无业务含义的执行规格；finance 与 events 等 app 可以在其上发布预设，而不是将业务逻辑搬入 Core。

### 2.5 已具备的普通用户入口

`1.2.0-beta.7` 已建立 `AppRecipeDescriptor`，让普通用户插入/新建路径消费 Recipe，同时保留 app-owned action 为唯一执行来源。

这提供了正确接入点：

```text
现有 Recipe：创建页面 / 写入事实 / 插入固定视图
新增 Recipe：插入棱镜视图
```

Prism Builder 不需要发明第三套入口系统。

### 2.6 Link / Tag 已是现有索引资产

`tag` 与 `link` 的升格不是凭空增加一套数据模型，当前实现已经具备可复用的索引和消费证据：

| 已有事实 | 代码证据 | 对 Prism 的含义 |
| --- | --- | --- |
| 索引输出分别保留 links 与 tags | `src/types.ts` 中的 `links` / `tags` 输出与查询类型 | 二者是独立 facet，而非普通文本字段 |
| IndexStore 提供 `queryLinks()` 与 `queryTags()` | `src/index/index-store.ts`、`src/index/indexeddb-index-store.ts` | Executor 可批量读取 facet，无需 parser 新能力 |
| Consumer 已为 atom 补充 tag/link facet | `src/consumer/consumer-utils.ts` | 现有上层已消费同一事实边界 |
| 关系查询已有 target/path/name/alias 归一处理 | `src/consumer/query-services.ts` | link 分组需复用既有身份匹配口径 |
| finance 热力图已支持 tag/link include/exclude | `src/apps/collections/finance/finance/views/bill-heatmap.ts` | Prism 应抽取通用交互能力，而非重复实现 |

因此，Prism 的首版任务不是修改 Markdown 解析含义，而是建立统一的 facet 执行语义：`tag` 用于分类筛选与分类聚合，`link` 同时用于关联范围、对象维度聚合和结果钻取。

## 3. 目标架构判断

### 3.1 推荐目标架构

```mermaid
flowchart LR
  MD["Markdown Source"] --> Parser["Parser / Atom & Object"]
  Parser --> Contract["Contract / Extension"]
  Contract --> Index["Index / Projection"]
  Index --> AppView["App Consumer + Professional View"]
  Index --> Prism["PrismSpec + PrismExecutor"]
  Prism --> Core["UICore Renderers"]
  Core --> Block["atom-view type: prism"]
  Core --> Preview["Prism Builder Preview"]
  Prism --> Script["atom-script prism facade"]
  Recipe["Recipe / Insert Modal"] --> Builder["Prism Builder"]
  Builder --> Block
```

新增层的位置是：

```text
Index / Projection / Consumer 之后
UICore 之前
```

它不应插入 parser、atom id 或 Markdown 源事实生成链路。

### 3.2 问卷化的准确边界

“`atom-view` 变成问卷类”需要改写为以下产品定义：

| 阶段 | 行为 |
| --- | --- |
| 创建视图时 | 用户打开 Builder，以问卷式流程形成 PrismSpec，并实时预览 |
| 插入笔记时 | Builder 输出声明式 `atom-view` block |
| 日常阅读时 | `atom-view` 直接读取规格并渲染，不再次弹出问卷 |
| 修改配置时 | 用户通过编辑入口重新打开 Builder，读取现有规格并更新 block |

这一边界非常重要。否则每次渲染都要求交互输入，会使嵌入在笔记中的视图不稳定、不可导出、不可截图验收，也无法可靠同步到移动端。

### 3.3 不建议的替代方案

| 方案 | 问题 | 结论 |
| --- | --- | --- |
| 每次打开 `atom-view` 自动弹窗配置 | 破坏确定性渲染与阅读体验 | 禁止 |
| Builder 默认生成 `atom-script` JS | 难审计、难迁移、普通用户无法维护 | 禁止 |
| Prism 将还款、项目状态等专业语义内置到 Core | 破坏 app contract 所有权 | 禁止 |
| 强制把所有现有 app views 迁到 Prism | 变更范围过大且无必要 | 禁止 |
| 用 `atom-query` 简单堆字段完成全部能力 | 缺少聚合、关系 scope 与可视视图模型 | 不足 |

## 4. 核心概念与责任边界

### 4.1 四类能力分工

| 能力层 | 用途 | 示例 | 是否可写入 Markdown |
| --- | --- | --- | --- |
| Action / Recipe | 创建或写入事实、插入配置 block | 记一笔账、新建钱包、插入棱镜 | 通过明确动作写入 |
| App View | 专业业务语义与固定工作台 | 财务分析、钱包集合、项目画像 | 否 |
| Prism | 通用的只读筛选、聚合、呈现 | 当前项目相关事件热力图 | 否 |
| `atom-script` | 高级自由组合与特殊展示 | 两种资源合并后自定义趋势 | 否 |

### 4.2 Core 与 App 的所有权

Prism Core 可以拥有：

- 选择 atom / object / declared resource 数据源。
- 依据基础字段进行筛选。
- 当前文件、指定链接、标签、时间窗等通用范围规则。
- 标签与链接 facet 的通用 include/exclude、匹配计数、分桶聚合和证据钻取。
- 通用按日、按周、按标签、按链接或按字段分组。
- count / sum / average 等基础度量。
- 绑定 UICore 的列表、时间线、热力图、折线、占比、排行呈现。

Prism Core 不应拥有：

- 转账排除是否是财务默认口径。
- 债务、还款、可用额度、现金流安全水位。
- 项目状态含义、任务逾期逻辑、人物关系强度。
- 特定 app 的 projection 计算规则。

对于这些业务概念，应由 app 提供 **Preset** 或继续由专业 App View 呈现。

### 4.3 Preset 的意义

同一个 Prism 引擎可以支持两种用法：

| 类型 | 来源 | 适用对象 |
| --- | --- | --- |
| 通用构建 | 用户从原子和基础筛选开始配置 | 高自由度探索 |
| App Preset | app contract 定义已校验的起始规格 | 普通用户常见需求 |

例如 finance app 可以提供：

```text
消费热力图
项目账单趋势
订阅类别占比
```

Preset 可以预设合法的默认范围与度量，但不把财务业务规则硬编码进 Prism Core。

### 4.4 Link / Tag 一等维度边界

将 `link` 只作为“当前页范围”会低估原子体系的价值。对 Prism 而言，两类 facet 的最低能力如下：

| 维度 | 通用语义 | V1 必做交互 | 示例 |
| --- | --- | --- | --- |
| `tag` | 原子上的分类标记 | include/exclude、any/all、按标签聚合、排行/占比、点击桶查看原子 | 消费标签排行、情绪标签趋势 |
| `link` | 原子与页面/对象的直接关系 | 当前页/指定目标范围、include/exclude、按目标聚合、按角色限定、点击桶查看原子 | 按项目支出、按人物事件、按钱包流水 |

责任必须保持分层：

| 能力 | Prism Core 负责 | App / Preset 负责 |
| --- | --- | --- |
| tag facet | 读取索引标签、标准筛选/分桶/计数/钻取 | 哪些协议标签默认排除，例如财务中的转账口径 |
| link facet | 读取索引链接、目标身份归一、直接关系筛选/分桶/钻取 | `wallet`、`project`、`person` 等 link role 的业务意义和默认范围 |
| 度量 | count / sum / average 与基础字段适配 | 现金流、风险、安全水位等专业指标 |

结论：`link` 同时是 scope 输入和聚合坐标轴；`tag` 同时是过滤条件和类别坐标轴。Core 应提供一致的 facet 能力，App 仅发布业务默认值、口径和专业 preset。

## 5. PrismSpec V1 设计建议

### 5.1 原则

`PrismSpecV1` 必须满足：

- 可序列化到 Markdown block。
- 可版本化和校验。
- 同一个规格在 Builder 预览、`atom-view` 渲染和脚本执行中含义一致。
- 默认只读。
- 未识别参数应给出诊断，不得静默改变语义。
- 初版控制范围，不以支持所有场景为目标。

### 5.2 建议类型模型

以下为目标接口草案，不是当前已存在 API：

```ts
type PrismFacetDimensionV1 = "tag" | "link";

interface PrismFacetFilterV1 {
  dimension: PrismFacetDimensionV1;
  include?: string[];
  exclude?: string[];
  match?: "any" | "all";
  linkRole?: string;
}

interface PrismGroupV1 {
  dimension: "day" | "week" | "tag" | "link" | "field";
  field?: string;
  linkRole?: string;
}

interface PrismSpecV1 {
  schema: "prism@1";
  source: {
    kind: "atoms" | "objects" | "projection";
    atomType?: string;
    objectType?: string;
    namespace?: string;
  };
  scope?: {
    kind: "all" | "current-file" | "linked-to-current" | "linked-to-target";
    target?: string;
  };
  facets?: PrismFacetFilterV1[];
  filters?: PrismValueFilterV1[];
  transform?: {
    kind: "records" | "group";
    groups?: PrismGroupV1[];
  };
  measure?: {
    kind: "count" | "sum" | "average";
    field?: string;
  };
  visual: {
    kind: "list" | "timeline" | "heatmap" | "line" | "doughnut" | "rank";
    title?: string;
  };
  limit?: number;
}
```

### 5.3 首版支持矩阵

| 规格部分 | V1 支持 | 暂缓 |
| --- | --- | --- |
| source | `atoms`, 可选 `atomType`；具备证据后加入 objects | 跨资源 join、任意 consumer |
| scope | all、current-file、linked-to-current、linked-to-target | 图遍历、多跳关系 |
| facet dimensions | `tag` 与 `link` 的筛选、聚合、桶计数及钻取 | 多跳关系图和推断关系 |
| filters | tag/link include/exclude 与 any/all、date range、基础数值比较 | 自定义函数、正则脚本 |
| transform | records、单轴 group-by-day / tag / link | 多轴透视、窗口函数 |
| measure | count、sum(amount/time/emotion) | 自定义公式 |
| visual | list、timeline、heatmap、line、doughnut、rank | 任意组件编排、多图 dashboard |

V1 必须闭环覆盖三种场景：

```text
选择 event 或 bill 原子
 -> 仅查看当前页面有关记录
 -> 按标签/时间范围筛选
 -> 按日聚合
 -> 热力图或趋势图呈现

选择 bill 原子
 -> 排除业务 preset 指定的协议标签
 -> 按 tag 聚合金额
 -> 类别排行或占比呈现
 -> 点击类别回看真实账单

选择 event / bill 原子
 -> 按 link role 限定为 project / wallet / person
 -> 按 link 目标聚合次数或金额
 -> 排行呈现
 -> 点击目标回看直接关联原子
```

### 5.4 Markdown 落盘格式

建议延续 `atom-view`，新增 view type，而不是增加新的 code block 名：

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: event
scope: linked-to-current
facet.tag.include: 工作
facet.tag.exclude: 休息
groupBy: day
measure: count
visual: heatmap
title: 当前页面相关活动
```
````

标签与链接聚合也必须能被稳定序列化，例如：

````markdown
```atom-view
type: prism
schema: prism@1
source: atoms
atomType: bill
facet.tag.exclude: 转账
groupBy: tag
measure: sum
valueField: amount
visual: rank
title: 消费分类排行
```

```atom-view
type: prism
schema: prism@1
source: atoms
atomType: event
facet.tag.include: 工作
groupBy: link
linkRole: project
measure: count
visual: rank
title: 项目活动排行
```
````

字段最终拼写应在 RFC 与 serializer 测试中定稿；这里表达的是必须保留的能力边界，而不是提前固定未经实现验证的文本协议。

优点：

- 与现有 block processor 兼容。
- 笔记中可读、可复制、可版本管理。
- 无需让用户接触 JavaScript。
- 可以通过 Builder 反向载入修改。

### 5.5 规格版本与兼容策略

| 情况 | 处理 |
| --- | --- |
| `schema: prism@1` 的新增可选字段 | 保持向后兼容 |
| 规格语义变化 | 新增 `prism@2`，保留 V1 executor |
| 未知 schema | 显示可操作诊断，不猜测执行 |
| 已落盘的固定 app view | 不自动转换为 Prism |
| 旧 `atom-script` | 不受 PrismSpec 影响 |

## 6. PrismExecutor 与脚本体系协同

### 6.1 统一执行管道

建议实现一条通用且纯只读的管道：

```text
validate spec
 -> resolve source
 -> hydrate indexed tag/link facets
 -> normalize tag identity and direct link target/role identity
 -> resolve page/link scope
 -> apply facet and value filters
 -> sample records and facet buckets
 -> transform/group by day/tag/link
 -> measure
 -> shape visual dataset
 -> render or return result
```

Builder、block renderer 与脚本应共享前六步，不应分别复制过滤规则。

### 6.2 分阶段结果模型

为了实现“每选一步都看到实际结果”，executor 应能够输出阶段摘要：

```ts
interface PrismExecutionTraceV1 {
  selected: PrismSample;
  scoped: PrismSample;
  faceted: PrismSample;
  filtered: PrismSample;
  facetBuckets?: PrismFacetBucket[];
  transformed: PrismSample;
  visual: PrismVisualDataset;
  diagnostics: PrismDiagnostic[];
}
```

每个 `PrismSample` 至少包含：

- 当前匹配数量。
- 最多若干真实记录的显示文本、来源路径与时间。
- 与上一阶段相比被排除的数量。
- 可选择的 tag/link facet 桶、桶计数与当前选择状态。
- 聚合桶钻取后对应的真实原子样本。
- 警告，如某标签无匹配、该 measure 不适用于所选原子。

这比仅显示最终图表更适合普通用户理解数据发生了什么。

### 6.3 对 `atom-script` 的追加能力

当前脚本通道应保持不变，仅在成熟后追加可选 facade：

```js
const result = await prism.execute({
  schema: "prism@1",
  source: { kind: "atoms", atomType: "event" },
  scope: { kind: "linked-to-current" },
  transform: { kind: "group-by-day" },
  measure: { kind: "count" },
  visual: { kind: "heatmap", title: "活动热力" }
});

views.heatmap(result.visual.days, { title: result.visual.title });
```

或提供更窄的稳定入口：

```js
const result = await prism.run(spec);
views.prism(result);
```

最终名称应在 RFC 阶段决定；不得同时暴露大量临时方法。

### 6.4 脚本保持不变的具体承诺

| 项目 | 承诺 |
| --- | --- |
| 现有 `query.*` | 不删除、不重解释 |
| 现有 `views.list/timeline/heatmap/chart.*` | 不删除 |
| raw `ui` 和 `chart` | 不因 Prism 立即移除 |
| `container` / 格式化 helper / `openSource` | 保持 |
| 脚本 block 名称 | 继续为 `atom-script` |
| 脚本权限 | 不扩张到写入、网络或任意 import |

## 7. Builder 交互方案

### 7.1 入口

新增普通用户 Recipe：

```text
插入棱镜视图
```

可放入现有“视图快捷指令”路径，不单独发明主导航。

此外，已有 Prism block 可提供“编辑棱镜配置”操作，重新打开 Builder 并载入当前规格。

### 7.2 问卷步骤

| 步骤 | 用户选择 | 右侧/下方预览 |
| --- | --- | --- |
| 1. 看什么 | 账单、事件；后续对象/资源 | 一组实际原子与总数量 |
| 2. 关联范围 | 全部、当前文件、与当前页面有关、指定对象 | 关系范围后的样本与减少数量 |
| 3. 筛选 | 标签、链接、包含/排除、时间段、数值条件 | 可选 tag/link facet 及命中数、筛选后原子 |
| 4. 怎么算 | 原始记录、按日、按标签、按链接；次数/金额/时间 | 聚合桶、占比/排行及桶内证据钻取 |
| 5. 怎么看 | 列表、时间线、热力图、折线、占比、排行 | 最终 UICore 视图 |
| 6. 确认 | 标题、保存/插入 | 生成 Markdown block 预览 |

其中 `tag` / `link` 选择不能退化成手填字符串。Builder 应在范围确定后展示可用 facet 值与命中数，用户点击某个标签或链接目标即可加入筛选或选择为聚合维度；聚合结果中的桶也必须可打开对应原子样本。

### 7.3 桌面布局

建议桌面端采用工作区布局，而非宣传型大卡片：

```text
┌──────────────────────────────────────────────┐
│ 标题 / 返回 / 插入                            │
├────────────────────┬─────────────────────────┤
│ 步骤导航            │ 实时预览                 │
│ 当前配置控件        │ 样本 / 汇总 / 最终视图   │
│ 诊断提示            │                         │
└────────────────────┴─────────────────────────┘
```

交互要求：

- 步骤导航固定且可返回。
- 修改筛选只刷新预览区域，不重建整个 modal。
- 最终插入按钮在每个步骤均不可误触，直到规格有效。
- 不用大量静态说明卡片占据操作空间。

### 7.4 手机布局

手机端禁止将桌面双栏压缩成横向溢出界面。建议：

```text
顶部：标题 / 关闭
中部：配置 | 预览 分段切换
配置页：当前步骤控件 + 上一步/下一步
预览页：样本或最终视图
底部：插入按钮
```

手机验收重点：

- 控件一列布局，无文字截断和横向滚动。
- 预览区域高度有约束，可内部滚动。
- 长标签、长来源路径与长标题可换行。
- 热力图、列表和图表不会遮挡底部操作。

### 7.5 预览性能策略

| 场景 | 策略 |
| --- | --- |
| 用户输入文字过滤 | `150-250ms` debounce |
| 阶段样本 | 仅展示前 `5-10` 条及总数 |
| 最终列表 | 沿用 UICore 渐进加载 |
| 热力图/趋势聚合 | 在 executor 中一次聚合，避免每个组件重复查询 |
| tag/link facet 面板 | 一次批量查询并缓存当前 preview 的 facet map；限制首屏桶数量并支持继续加载 |
| projection-backed preset | 优先读 projection，必要时显示数据来源 |
| 规格无效 | 不执行昂贵查询，直接给诊断 |

## 8. 插件生态与兼容影响

### 8.1 生态对象影响矩阵

| 生态对象 | 是否被迫迁移 | 影响 | 策略 |
| --- | ---: | --- | --- |
| 现有 `atom-view` 笔记 | 否 | 无行为变化 | 旧 type renderer 全保留 |
| 现有 `atom-script` 脚本 | 否 | 无行为变化 | Prism API 仅追加 |
| 内置 app views | 否 | 可选择发布 preset | 不强制改写 |
| 外部 app package | 否 | 可选注册 preset/Recipe | 新 API 版本化 |
| Extension SDK `registerView()` | 否 | 保持可用 | 不重命名/删除 |
| 用户的 Markdown 事实 | 否 | 无 parser 迁移 | Prism 只读取 |

### 8.2 新的生态扩展面

若需要第三方 app 暴露 Prism 常用入口，应新增窄的、版本化的声明式扩展面，例如：

```ts
interface PrismPresetV1 {
  id: string;
  appId: string;
  label: string;
  description: string;
  spec: PrismSpecV1;
  allowedOverrides?: Array<"scope" | "filters" | "visual" | "title">;
}
```

第三方 app 可以提供“阅读活动热力”“课程复习趋势”等 preset，而不需创建完整自定义 renderer。

限制：

- 外部 manifest 可声明 preset 元数据，但可执行逻辑仍遵守当前 trusted runtime 边界。
- app preset 不能覆盖 Core validator 禁止的组合。
- 专业业务计算如需新 projection，仍走 app contract / projection 注册，而不是在 preset 中内嵌代码。

### 8.3 与现有 SDK 的关系

| 现有 SDK 能力 | Prism 后的定位 |
| --- | --- |
| `registerAtomType()` | 新低层事实，仅真正新增原子时使用 |
| `registerContract()` / `registerApplicationContract()` | 业务解释与应用契约，保持 |
| `registerProjection()` | 专业聚合资源，保持 |
| `registerView()` | 自定义复杂渲染，保持 |
| `registerAppActions()` | 创建/插入业务动作，保持；可包含打开 Prism preset 的 action |
| 新增 preset 注册 | 可选新增，不替代已有扩展点 |

### 8.4 必须先修的文档生态问题

当前 active 开发资料中仍存在旧示例：

```text
src/apps/README.md 使用 lifeos.registerAtomType(...)
```

在推出 Prism 或新 SDK 文档前，需要先修正该公开示例为当前 `atom` API，并核对文档中的 contract shape 示例是否与当前源码接口一致。此项为 docs-only，可留在 `1.2.0-beta.7`，不触发 runtime version bump。

## 9. 安全、性能与稳定性边界

### 9.1 安全边界

Prism 必须是只读能力：

| 能力 | 允许 |
| --- | --- |
| 读取 indexed atoms / objects / approved resources | 是 |
| 按通用字段过滤与聚合 | 是 |
| 打开来源 Markdown | 是 |
| 通过 Recipe 插入 Prism block | 是，这是明确用户动作 |
| Executor 自动修改原始 Markdown | 否 |
| 直接修改 IndexedDB | 否 |
| 由规格执行任意 JavaScript | 否 |
| 网络请求或文件系统读取 | 否 |

现有 `atom-script` 以动态函数执行加规则预检实现，适合高级用户只读脚本，但不应用作普通用户配置的默认存储格式。

### 9.2 性能风险

| 风险 | 级别 | 防控 |
| --- | --- | --- |
| Builder 每次输入重新查询全部记录 | 中 | debounce、样本截断、查询复用 |
| 当前页关联 scope 或 link 分桶反复扫描 | 中 | 批量使用已有 `queryLinks()`、复用归一结果并记录耗时 |
| tag/link facet 逐原子 N+1 查询 | 中 | 对候选 atomIds 批量执行 `queryTags()` / `queryLinks()`，在一次 preview 生命周期缓存映射 |
| 高频图表重绘 | 中 | 局部更新与 Chart lifecycle 清理 |
| 无界列表渲染 | 低 | 强制使用 UICore bounded/progressive surface |
| 任意 projection join | 高 | V1 不开放 |

### 9.3 可观测性

初版应记录以下非业务诊断：

- spec 校验失败原因。
- source、scope、facet、filter、transform 后的记录数量和 facet 桶数量。
- executor 执行耗时。
- 是否使用 projection 或 raw atom query。
- preview 是否因输入 debounce 被合并。

这些指标只用于诊断和性能验收，不应泄漏到普通视图的默认界面。

## 10. 文件级实现规划

以下文件路径为建议组织，不代表已实施。

### 10.1 Core/Prism 层

| 新增文件 | 责任 |
| --- | --- |
| `src/prism/prism-spec.ts` | `PrismSpecV1`、filter/transform/visual 类型 |
| `src/prism/prism-validator.ts` | 规格校验、组合约束、诊断 |
| `src/prism/prism-facets.ts` | 复用 index 的 tag/link 批量读取、身份归一、分桶与钻取映射 |
| `src/prism/prism-executor.ts` | 只读执行管道和阶段 trace |
| `src/prism/prism-serializer.ts` | block 参数序列化与反向解析 |
| `src/prism/prism-presets.ts` | 内置/注册 preset 的通用 registry，仅存声明 |

### 10.2 View 与 UI 层

| 新增/调整文件 | 责任 |
| --- | --- |
| `src/view/views/prism.ts` | 注册 `type: prism` renderer，执行规格并交给 UICore |
| `src/view/views.ts` | 注册 prism renderer |
| `src/plugin/prism-builder-modal.ts` | Builder shell、步骤状态、局部预览更新 |
| `src/apps/app-recipes.ts` | 增加打开 Prism Builder 的 view Recipe 类别或 descriptor |
| `src/apps/template-wizard-renderer.ts` | 在视图快捷指令中展示 Prism 入口 |
| `styles.css` | Builder 的 desktop/mobile 受控布局 |

### 10.3 脚本与 SDK 层

| 新增/调整文件 | 责任 |
| --- | --- |
| `src/script/script-context.ts` | 成熟阶段追加只读 `prism` facade |
| `src/api.ts` | 若第三方 app 需要 preset 注册，追加版本化 API |
| `src/contracts/application-contracts.ts` | 如采用 contract-owned presets，仅追加可选声明字段 |

### 10.4 App Preset 层

| 应用 | 首批候选 preset | 原因 |
| --- | --- | --- |
| events/activity | 当前页面活动热力、情绪事件趋势 | 接近通用 atom 观察，不牵涉复杂财务语义 |
| finance | 消费标签热力或按链接账单趋势 | 已有 `bill-heatmap` 可验证抽取价值 |
| project | 与项目页面有关的事件热力 | 可验证 linked-to-current scope |

首批不建议用 wallet collection 或完整 finance analysis 作为迁移对象，它们包含专业业务资源和复杂信息架构，继续由固定 App View 拥有更合理。

## 11. 分期执行路线

### Phase 0：稳定线收口与 RFC

目标：在不改变 runtime 的前提下，先修正事实和定规格。

版本策略：继续停留 `1.2.0-beta.7`，docs-only 不 bump。

工作项：

| 工作项 | 产出 |
| --- | --- |
| 清理 active docs 中旧 `lifeos.*` 公共示例 | 文档与当前 atom-only API 一致 |
| 审计 docs 中 contract/schema 示例与实际接口差异 | 列出需修正文档清单 |
| 编写 Prism RFC | `PrismSpecV1`、兼容策略、非目标项，以及 tag/link facet 一等维度语义 |
| 定义 facet 口径 RFC | tag identity、include/exclude any/all；link target/path/name/alias/role 归一和直接关系范围 |
| 制作 Builder 桌面/手机流程线框与验收清单 | 确定交互而非直接编码 |
| 确认 `atom-script` 的追加 API 名称 | 避免后期 API 反复更名 |

通过门禁：

- active docs 不再推荐旧公开命名。
- RFC 明确 Core/App/Preset/Script 的责任边界。
- RFC 明确 tag/link 的筛选、单轴聚合、桶钻取语义以及业务 preset 的默认口径所有权。
- `v1.0.0 final` 与 `1.2.0-beta.7` 发布线均不被混入新功能实现。

### Phase 1：PrismSpec 与纯执行内核

建议版本：`1.3.0-alpha.1`

目标：不先做漂亮 Builder，先证明共享执行规格成立。

实现范围：

- `PrismSpecV1` 类型、校验器和 serializer。
- atom source、基础 scope、tag/link facet filter 与 date/value filter。
- tag/link 批量 facet 装载、归一、桶计数和钻取数据映射。
- records 与单轴 group-by-day / group-by-tag / group-by-link transform。
- count / amount / time 三类 measure。
- 阶段 trace 数据结构。
- 不暴露第三方公开 preset 注册。

测试门禁：

| 测试 | 覆盖 |
| --- | --- |
| spec parse/serialize round-trip | Markdown 可复现 |
| validator tests | 非法 source/visual/measure 组合 |
| executor tests | scope、tag/link filter/group/drilldown、transform/measure 结果 |
| facet identity tests | tag any/all；link role/path/name/alias 归一与直接关系边界 |
| boundary tests | 不写入 store、不改变 parser/index |
| typecheck/full test | 现有行为不回退 |

版本说明：

- 用户可感知的新执行能力，runtime 进入 `1.3.0-alpha.1`。
- `PARSER_VERSION` 仍保持 `1.0.2`。

### Phase 2：声明式 Prism View

建议版本：`1.3.0-alpha.2`

目标：让手写 `atom-view type: prism` 能稳定渲染。

实现范围：

- `prism` view renderer 注册。
- list、timeline、heatmap 与满足 tag/link 聚合闭环所需的 rank/doughnut 呈现。
- UICore source-open、bounded list、空状态与诊断状态复用。
- 当前页 scope 在 Markdown 视图中的真实验证。

不在本阶段实现：

- Builder modal。
- script facade。
- 第三方 preset API。
- line 与多轴组合可视化的完整矩阵。

验收门禁：

- 新 block 能在桌面和手机端渲染。
- 既有 `atom-view` 类型完全不改变。
- `atom-view type: prism` 在错误规格下提供可读诊断。
- strict UI 审计新增 Prism 示例页面与截图证据。

### Phase 3：问卷式 Prism Builder 与 Recipe 接入

建议版本：`1.3.0-alpha.3`

目标：交付普通用户可用的“插入棱镜视图”体验。

实现范围：

- Builder modal 与步骤状态模型。
- Recipe 入口接入现有插入/新建流程。
- 每一步的样本、数量变化与最终视图预览。
- tag/link 可选 facet 桶、命中数和聚合桶回看原子证据的交互。
- 已存在 Prism block 的重新编辑能力。
- 手机端单栏配置/预览模式。

验收门禁：

| 验收面 | 标准 |
| --- | --- |
| 桌面 | 配置与预览布局稳定，局部刷新不清空输入 |
| 手机 | 无横向溢出，可顺利完成插入 |
| 生成内容 | 输出稳定、可读的 `atom-view type: prism` block |
| 回读编辑 | block -> Builder -> 保存后规格语义一致 |
| 空数据 | 能解释哪个阶段过滤成空，不只显示空白图 |

### Phase 4：脚本协同能力

建议版本：`1.3.0-alpha.4`

目标：让高级用户调用相同执行内核，而不改变旧脚本含义。

实现范围：

- 在 `atom-script` 上下文追加只读 `prism` facade。
- 提供执行 result、facet bucket / drilldown evidence 与可呈现 dataset。
- 根据真实重复决定是否补 `views.rank()` 等窄 facade。
- 更新脚本指南，给出 Builder 规格迁移为高级脚本组合的示例。

验收门禁：

- 既有 script runner tests 全部通过。
- 新 Prism script tests 验证查询、输出与权限边界。
- 不暴露 raw store mutation、raw app 或新网络能力。

### Phase 5：App Preset 与生态 Beta

建议版本：`1.3.0-beta.1`

目标：验证 Prism 在真实上层应用生态中有效，而非仅为 demo。

实现范围：

- events、finance、project 至少各一个 preset，并验证 tag 或 link 聚合的真实价值。
- app graph / settings / Recipe 能清楚标识 preset 来源。
- 如确定需要外部 app 扩展，发布版本化 preset registration API。
- 发布迁移与开发文档。

Beta 门禁：

- 完整测试、export、parity、release prepare、验收库同步通过。
- 桌面、平板、手机的 Prism Builder 与 Prism view 截图审计通过。
- 现有 app view 与 script fixture 无行为破坏。
- API 文档和 external app package 示例可复现。

## 12. 版本管理方案

### 12.1 版本线判断

| 变化 | 版本处理 |
| --- | --- |
| 本报告与 RFC、文档旧命名修正 | 留在 `1.2.0-beta.7` |
| PrismSpec / executor 进入 runtime | 切换为 `1.3.0-alpha.1` |
| Prism renderer / Builder / script facade | 按 `1.3.0-alpha.N` 递增 |
| 功能门禁通过，进入应用生态验证 | `1.3.0-beta.1` |
| `v1.0.0 final` | 仍只可由已有 rc.1 证据线人工授权签发 |

### 12.2 必须同步的版本文件

任何用户可见 runtime 或 API 变化均需同步：

```text
package.json
package-lock.json
manifest.json
src/core/version.ts
CHANGELOG.md
相关 goal/report 文档
dist artifact 与验收库
```

### 12.3 不触发 Parser 版本变化的条件

以下 Prism 变更不应提升 `PARSER_VERSION`：

- 新增只读规格。
- 新增筛选或呈现方式。
- 新增 Builder。
- `atom-script` 追加只读 facade。
- app 发布 Prism preset。

只有以下变化才需重新判断 parser/index 版本：

- Markdown 原子解析输出改变。
- atom id 生成或身份语义改变。
- index schema 或持久化记录语义改变。

## 13. 测试与验收总矩阵

| 类别 | 必须覆盖 |
| --- | --- |
| Spec | parse、serialize、版本识别、非法字段诊断 |
| Executor | 原子选择、页面 scope、tag/link include/exclude any/all、按 tag/link 分组、聚合桶钻取、date filter 与 measure |
| Facet identity | tag 身份；link target/path/name/alias/role 归一和直接关系边界 |
| Renderer | UICore 映射、空状态、来源打开、错误规格提示 |
| Builder | 分步状态、tag/link 候选桶与命中数、聚合桶回看证据、生成 block、载入编辑 |
| Mobile UI | 单栏布局、长文本、滚动区域、按钮可达性 |
| Script | 追加 facade、旧 API 不回退、权限不扩张 |
| App Preset | app ownership、资源来源、默认配置与可覆盖范围 |
| Ecosystem | extension API 兼容、external app 示例、文档真实性 |
| Release | typecheck、全量测试、release prepare、export、parity、strict screenshots、hash sync |

### 13.1 必需的人工验收

自动测试和现有视图截图不能替代以下人工检查：

- Obsidian 编辑器内插入 Prism 的完整过程。
- 从已有 Prism block 重新打开 Builder 编辑。
- 手机上完成选择、筛选、预览和插入。
- 当前页面关系 scope 在真实链接笔记中的结果。
- 同一组真实原子分别按 tag 和 link 聚合后，点击桶可追溯回来源记录。
- 空结果、非法配置和大型数据量时的反馈。

## 14. 风险登记与回退方案

| 风险 | 发生信号 | 预防方案 | 回退方案 |
| --- | --- | --- | --- |
| Prism 吞并 app 业务语义 | Core 出现还款、项目状态等字段逻辑 | preset 归 app；评审时检查 ownership | 删除相关 preset/generalization，保留专业 view |
| Spec V1 过宽不可稳定 | 组合异常增多、validator 复杂度暴涨 | V1 限制 source/transform/visual 矩阵 | 缩减 V1，未发布能力延后 |
| Builder 性能差 | 输入卡顿或预览反复重绘 | debounce、采样、局部刷新、telemetry | 关闭实时最终图，仅展示样本至确认 |
| 手机端不可用 | modal 溢出或按钮不可见 | 移动端独立验收门禁 | 延迟发布 Builder，保留手写 prism |
| 外部生态被迫迁移 | 旧 app/view/script 测试失败 | 追加 API、不自动迁移 | 保留旧 renderer/API，撤回新注册扩展点 |
| 用户概念过多 | 不清楚 App / Prism / Script 何时使用 | 文档和 UI 严格分层 | 减少入口，只保留 app preset + 高级入口 |

## 15. 明确非目标项

Prism 首个版本不负责：

- 替换现有固定业务看板。
- 建立通用写入自动化系统。
- 执行任意 JavaScript 或网络数据源。
- 支持跨多 app 的任意 join/dashboard 编辑器。
- 为旧 `lifeos-*` 公共入口恢复兼容层。
- 清理所有内部 `LifeOS*` TypeScript 名称。
- 改动 parser 或将新事实类型混入本能力线。

## 16. 第一批可执行 backlog

### 16.1 在当前 `1.2.0-beta.7` 线上执行

| 优先级 | 任务 | 类型 | 版本 |
| ---: | --- | --- | --- |
| P0 | 修正 `src/apps/README.md` 的旧 `lifeos.registerAtomType()` 公共示例及不准确接口示例 | docs-only | 不 bump |
| P0 | 写 `PrismSpecV1` RFC，明确字段、矩阵、序列化、tag/link facet 与兼容策略 | docs-only | 不 bump |
| P0 | 写 tag/link facet 口径附录，冻结筛选、单轴聚合、钻取和 link identity/role 规则 | docs-only | 不 bump |
| P1 | 输出 Builder 桌面/手机交互验收稿 | docs/design-only | 不 bump |
| P1 | 补 beta.7 设置页与 Recipe 弹窗原生 Obsidian 手工验收记录 | acceptance-only | 不 bump，除非发现并修代码 |

### 16.2 在 `1.3.0-alpha.1` 开始执行

| 优先级 | 任务 | 类型 |
| ---: | --- | --- |
| P0 | 新建 `src/prism/` 基础类型、validator、serializer、executor | runtime |
| P0 | 实现基于现有 `queryTags()` / `queryLinks()` 的 facet adapter 与 tag/link 分桶钻取 | runtime |
| P0 | 添加 executor/round-trip/boundary tests | tests |
| P1 | 以 events/finance/project fixture 验证 tag/link scope/filter/group/drilldown 能力 | tests |
| P1 | 写 `CHANGELOG` 与 release goal，严格标识不改 parser | version/docs |

## 17. 决策点

进入实现前需要形成明确结论的项目：

| 决策 | 推荐默认值 | 最晚决定阶段 |
| --- | --- | --- |
| 用户名词是否正式使用“棱镜 / Prism” | 建议采用，先作为 RFC 暂定名 | Phase 0 |
| 是否复用 `atom-view type: prism` | 是 | Phase 0 |
| V1 source 是否包含 objects | 初期可只交付 atoms，objects 视实现证据加入 | Phase 1 |
| current page scope 的语义 | 仅当前文件和直接链接，不支持多跳 | Phase 1 |
| tag/link 是否为 V1 聚合维度 | 是；筛选、单轴聚合、桶钻取同时交付 | Phase 0 |
| link identity 与角色口径 | 复用已有 target/path/name/alias 匹配；业务 role 默认由 preset 定义 | Phase 0 |
| script API 名称 | 只暴露一个稳定 `prism` facade | Phase 4 |
| 第三方 preset API 是否首发 | 延后到 app preset 价值验证后 | Phase 5 |

## 18. 最终执行建议

该构想应推进，但必须作为独立的新能力线推进，而不是继续堆叠在当前 beta 修补中。

建议顺序为：

```text
1.2.0-beta.7
  -> docs/API 事实清理 + Prism RFC + native UI 验收

1.3.0-alpha.1
  -> PrismSpecV1 + Validator + Executor

1.3.0-alpha.2
  -> atom-view type: prism

1.3.0-alpha.3
  -> Prism Builder + Recipe + mobile

1.3.0-alpha.4
  -> additive atom-script prism facade

1.3.0-beta.1
  -> app presets + ecosystem validation + release evidence
```

硬性原则：

1. 问卷化创建过程，不改变已存在 block 的确定性渲染。
2. 默认生成声明式 Prism block，不默认生成脚本。
3. `atom-script` 保持现有能力可用，新能力只追加且继续只读。
4. Core 负责通用观察能力，App 继续拥有业务解释。
5. `tag` 与 `link` 是 V1 必须支持的筛选、聚合和证据钻取维度，不能降级成只在个别 App 中存在的筛选项。
6. 现有插件、app package、view 与用户笔记不被强制迁移。
7. Prism 首次落地属于 `1.3.0` 新功能线，`PARSER_VERSION` 默认继续保持 `1.0.2`。

按此路线执行，Prism 不会破坏当前生态，而会补齐目前“固定专业视图”与“自由脚本”之间缺失的可视化配置层。
