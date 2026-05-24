# Project Contract

## Consumes

- `atomRef: event`, `relation: linkedToSelf`
- `atomRef: bill`, `relation: linkedToSelf`
- `atomRef: task`, `relation: linkedToSelf`
- `objectRef: project`

## Resources

- `projectSummary`
- `projectTimeline`

## Views

- `project.profile`
- `project.collection`

## Object Contract

项目对象由页面 frontmatter 标识：

```markdown
---
tags: [项目]
status: active
项目标签: 学习
期望努力值: 100
期望投入值: 5000
aliases: [FSWB]
---
```

`项目` 是身份标签。项目标签、期望努力值、期望投入值等业务字段来自项目对象页的前缀定义。 status 为“归档”时代表已归档项目，其余均为活跃/其他。

## Query Contract

项目画像只消费链接到当前项目的原子：

```markdown
- [[FSWB]] 评审方案
  - 2, 1
```

账单若要进入项目，除钱包链接外也要带项目链接：

```markdown
- [[支付宝0991]] [[FSWB]] 材料 #记账
  - -80
```

## Owned Files

- `contracts/runtime.ts`: 项目对象字段扩展。
- `templates/*`: 项目对象、画像和集合模板。
- `views/*`: 项目画像与项目罗盘。
