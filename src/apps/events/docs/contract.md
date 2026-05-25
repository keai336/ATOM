# 事件与日记契约

## 契约

- `activity`
- 视图：`event-stream`、`diary-profile`
- 消费原子：`event`、`bill`
- Prism preset：`activity.prism-related-links`，按事件的 direct object `link` 聚合来源记录。

## `diary-profile`

`diary-profile` 对齐旧 JS 的日记 profile。它以一个 Markdown 源文件为边界：

- 读取当前文件或 `path` 指定文件对应日期的原子。
- 左侧展示日记事件。
- 右侧展示日记账单。
- 顶部展示当天变动文件和对象链接。
- KPI 展示专注投入、情绪均值、今日支出、净收支、日均成本。
- 不展示 30 天范围聚合。

## 写法

```atom-view
type: diary-profile
```

```atom-view
type: diary-profile
path: 01 日记/2026-05-18 周一.md
```

## 注意

- `diary-profile` 不是人物、项目、任务对象 profile。
- 没有 `path` 时必须放在真实日记文件中，否则无法定位源文件。
- 账单展示来自当天的 `bill` atom，自动排除转账。
