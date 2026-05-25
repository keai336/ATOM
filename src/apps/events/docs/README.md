# 事件与日记应用

事件与日记应用把旧 JS 里的日记画像迁移为插件版 `diary-profile` 视图，并把事件流、日历热力、情绪图放在同一个应用入口下。

核心边界：

- parser 只负责从 Markdown 解析 `event`、`bill`、链接、标签和来源。
- `activity` 契约负责说明这些原子如何被事件流和日记画像消费。
- `diary-profile` 是源文件画像，不是对象画像；默认读取当前文件，也可以通过 `path` 指定另一个日记。
- 它只展示单日内容，不做 30 天范围聚合。
- 它按当天日期收集事件和账单原子，账单默认排除转账。

日记画像：

```atom-view
type: diary-profile
```

指定日记：

```atom-view
type: diary-profile
path: 01 日记/2026-05-18 周一.md
```

## Prism 预设

`活动关联页面排行` 由事件应用维护，直接按事件原子的对象链接聚合并保留来源记录：

```atom-view
type: prism
schema: prism@1
source: atoms
atomType: event
groupBy: link
linkRole: object
measure: count
visual: rank
title: 活动关联页面排行
limit: 20
```
