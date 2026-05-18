# 事件视图说明

最后更新：2026-05-18

## 版本基线

本页基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22`、`PARSER_VERSION = 1.0.1`。当前事件视图是 infrastructure view 和对象 app view 的组合，不是独立 `events` app package。

## 视图总览

| 视图 | 数据来源 | 主要用途 |
| --- | --- | --- |
| `event-stream` | `consumers.activity.events()` | 全局事件流、时间投入、情绪均值、来源文件统计。 |
| `diary-profile` | `consumers.activity.diary(path)` + `activity.all()` + `livingCost.items()` | 单篇日记画像，混合展示事件、账单、日均成本、近 30 天活动热力。 |
| `calendar-heatmap` | `consumers.activity.all()` | 按日期查看所有活动，包含事件时间和账单净值。 |
| `emotion-chart` | `consumers.activity.events()` 且 `emotion != 0` | 情绪趋势和 E-I 累积评分。 |
| `person-profile` | 对象 consumer | 人物相关事件和交易。 |
| `project-profile` | 对象 consumer | 项目相关事件、交易、进度和投入。 |
| `task-profile` | 对象 consumer | 任务相关事件和交易。 |

## event-stream

插入：

````markdown
```lifeos-view
type: event-stream
```
````

数据：

- 调用 `context.consumers.activity.events()`。
- 只查询 `atomType = event`。
- 使用 `activityFilterAtoms()` 转成 view item。

界面指标：

- `事件`：事件数量。
- `总时长`：`value.time` 求和。
- `情绪均值`：非零 `value.emotion` 平均值。
- `来源文件`：去重 `sourcePath` 数量。

适合：

- 全局回看最近活动。
- 检查哪些事件已经被 parser 识别。
- 调试对象链接和 source 跳转。

不适合：

- 查看账单净值。
- 按单个人物或项目做完整画像。
- 替代日记页内的上下文阅读。

## diary-profile

插入：

````markdown
```lifeos-view
type: diary-profile
```
````

指定路径：

````markdown
```lifeos-view
type: diary-profile
path: 01 日记/2026-05-18 周一.md
```
````

数据：

- 默认使用当前活动文件路径。
- `consumers.activity.diary(sourcePath)` 取该文件所有 atom。
- `consumers.activity.all()` 用于关联同日其他来源。
- `consumers.livingCost.items()` 用于日均成本计算。

界面结构：

- 今日关联：同日来源文件和当前日记中出现的对象链接。
- Dashboard：专注投入、情绪均值、今日支出、净收支、日均成本。
- 近 30 天活动热力。
- 左列日记事件。
- 右列日记账单。

适合：

- 替代旧日记里的 Dataview 账本/事件反查。
- 查看一天内事件和账单的合并画像。
- 从日记出发打开相关对象或来源。

注意：

- 如果当前文件不是日记，必须显式传 `path`。
- 没有日期的事件会影响热力和排序。
- `diary-profile` 同时消费 `event` 和 `bill`，不是纯事件视图。

## calendar-heatmap

插入：

````markdown
```lifeos-view
type: calendar-heatmap
```
````

数据：

- 调用 `consumers.activity.all()`。
- 包含 `event` 和非转账 `bill` 等活动数据。
- 按日期聚合 `totalTime`、`net`、`averageEmotion` 和记录数。

界面指标：

- `天数`：有活动的日期数。
- `原子`：当前筛选范围内 atom 数。
- `时间`：事件时间和可用时间字段合计。
- `净值`：账单净值合计。

适合：

- 查看活动密度。
- 对比专注投入和资金流动。
- 通过日历单元跳回来源文件。

注意：

- 它不是只看事件的视图。
- 没有 `occurredAt` 的 atom 不会进入日期 bucket。

## emotion-chart

插入：

````markdown
```lifeos-view
type: emotion-chart
```
````

数据：

- 调用 `consumers.activity.events()`。
- 过滤 `emotion != 0`。
- 按天计算情绪均值和 E-I 累积评分。

界面指标：

- `记录`：非零情绪事件数。
- `天数`：有情绪事件的日期数。
- `情绪均值`：非零情绪平均值。
- `总时长`：这些情绪事件的时间合计。

适合：

- 观察情绪趋势。
- 找到情绪波动的来源事件。
- 检查情绪写法是否进入 parser。

注意：

- 没写第二个数字的事件不会进入情绪趋势。
- 情绪图左轴按 `-3` 到 `3` 的心智设计，极端大数会破坏可读性。

## 对象画像

人物、项目、任务画像都通过对象链接消费事件。

人物画像：

````markdown
```lifeos-view
type: person-profile
path: 03 人物/张远.md
```
````

项目画像：

````markdown
```lifeos-view
type: project-profile
path: 04 项目/毕业设计.md
```
````

任务画像：

````markdown
```lifeos-view
type: task-profile
path: 04 项目/任务/提交计算书.md
```
````

数据路径：

- object consumer 先解析对象 identity。
- `profileAtomsForObject()` 查找链接到该对象的 atoms。
- timeline 同时包含 `event` 和 `bill`。
- view 中分成事件时间线和交易列表。

对象匹配候选：

- 对象 `sourcePath`
- 对象 `name`
- 对象 `aliases`
- 对象文件 basename

写作建议：

- 事件行里直接写对象链接。
- 独立事件页的 `项目` 和 `关联` 字段保留链接。
- alias 可以用于显示短名，但目标路径要稳定。

## 视图调试

支持 debug 的视图可传：

````markdown
```lifeos-view
type: diary-profile
path: 01 日记/2026-05-18 周一.md
debug: true
```
````

调试重点：

- dataset 里是否有预期 atom。
- atom 的 `atomType` 是否正确。
- `value.time`、`value.emotion`、`value.amount` 是否正确。
- `links` 是否含目标对象。
- `sourcePath` 和 `line` 是否能跳回来源。

## 何时新增事件 app

当前不急于新增 `events` app package。只有出现以下需求时再考虑：

- 需要事件自己的 manifest、docs、templates、resources 和 relation graph 作为可加载 app package。
- 需要事件集合入口，类似 `finance-suite`。
- 需要事件专属 projection，而不是使用 activity consumer 现场查询。
- 需要把事件写作模板注册为 app-owned templates。

如果新增，应保持对象 app 边界：事件 app 不拥有人物、项目、任务对象，也不重新定义共享 `event` atom。
