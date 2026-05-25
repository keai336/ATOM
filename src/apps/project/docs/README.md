# Project App

项目应用维护项目对象、项目画像、项目罗盘和项目相关时间线。项目页是对象身份，所有行为来自链接到该项目的共享原子。

## 边界

- 项目对象由 frontmatter `tags: [项目]` 建立。
- 事件、账单、任务来自共享原子定义。
- 项目画像只消费链接到当前项目的原子。
- 项目集合消费项目对象资源，不重新扫描任意页面文本。

## 项目对象

```markdown
---
tags: [项目]
状态: 进行中
进度: 60
预算: 5000
aliases: [FSWB]
---
# FSWB
```

常用字段：

- `状态`: 进行中、暂停、完成等。
- `进度`: 0-100 的数值。
- `预算`: 项目预算或成本参考。
- `aliases`: 项目别名。

## 关联原子

```markdown
- [[FSWB]] 原型评审 #工作
  - 2, 1
```

```markdown
- [[支付宝0991]] [[FSWB]] 材料 #记账
  - -80
  - BILL:2026-05-12
```

## 视图

```atom-view
type: project-profile
```

```atom-view
type: project-compass
```

`当前项目活动标签` 是项目应用维护的 Prism 预设，以当前项目的直接链接范围筛选事件，再按标签聚合：

```atom-view
type: prism
schema: prism@1
source: atoms
atomType: event
scope: linked-to-current
linkRole: object
groupBy: tag
measure: count
visual: rank
title: 当前项目活动标签
limit: 20
```

## 模板

- `project.object`: 新建项目页。
- `project.profile-view`: 插入项目画像。
- `project.collection-view`: 插入项目罗盘。

## 排错

- 项目没有出现在罗盘：确认 frontmatter 有 `tags: [项目]`。
- 项目画像缺交易：确认账单中除钱包链接外还有项目链接。
- 进度为空：确认页面字段 `进度` 是可解析数值。
