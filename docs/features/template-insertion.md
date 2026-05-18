# 模板插入

最后更新：2026-05-18

## 说明

- 模板用于快速插入符合协议的 Markdown。
- 模板可以带参数。
- 模板应尽量复用 app-owned 文件。

## 目标

- 让插入结果稳定。
- 让模板说明足够清楚。

## 事件模板

事件写法必须能被当前 parser 解析，不能只插入看起来像协议的文本。当前事件最佳实践基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22` 和 `PARSER_VERSION = 1.0.1`。

推荐事件模板见 [事件模板说明](../apps/events/templates.md)，覆盖：

- 日记事件。
- 情绪事件。
- 独立事件页。
- link-only 文件事件。
- 事件页内嵌账单。
- `event-stream`、`diary-profile`、`calendar-heatmap`、`emotion-chart` 视图块。
