# Task Contract

## Consumes

- `objectRef: task`
- `atomRef: event`, `relation: linkedToSelf`
- `atomRef: bill`, `relation: linkedToSelf`
- `atomRef: task`, `relation: linkedToSelf`

## Resources

- `taskSummary`
- `taskTimeline`

## Views

- `task.profile`
- `task.collection`

## Object Contract

任务对象由页面 frontmatter 标识：

```markdown
---
tags: [任务]
状态: 进行中
优先级: P1
截止: 2026-06-01
---
```

`任务` 是身份标签。状态、优先级、截止日期和进度来自任务对象页。

## Query Contract

任务应用的查询边界是“链接到当前任务对象的原子”。共享原子定义由 core 注册，任务应用只声明引用和消费关系。

```markdown
- [[完成插件文档]] 补齐说明
  - 1
```

## Owned Files

- `contracts/runtime.ts`: 任务对象字段扩展。
- `templates/*`: 任务对象、画像和集合模板。
- `views/*`: 任务画像与任务罗盘。
