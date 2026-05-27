# Project Contract

## Consumes

- `atomRef: event`, `relation: linkedToSelf`
- `atomRef: bill`, `relation: linkedToSelf`
- `atomRef: task`, `relation: linkedToSelf`
- `objectRef: project`

## Resources

- `projectConfig@2`
- `projectSummary@12`
- `projectTimeline`

## Views

- `project.profile`
- `project.collection`

## Prism Preset

- `project.prism-current-activity-tags`: app-owned `prism-preset@1`; scopes `event` atoms by direct link to the current project and groups indexed `tag` facets.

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

`项目` 是身份标签。项目标签、期望努力值、期望投入值等业务字段来自项目对象页的 frontmatter 定义。`projectSummary@12` 会把 `项目标签` / `projectTag` / `项目分类` 等显式字段作为业务标签，并把项目字段持久写入 `projection-payload@2` 的 `app.project` 层；只写在 `tags` / `标签` 中时，会跳过 `项目`、`project` 等身份标签后取第一个业务标签。`类型` / `type` 只进入 facet，不再被当作项目业务标签。status 为“归档”时代表已归档项目，其余均为活跃/其他。

`project.collection` 的 live dataset 与 `projectSummary@12` 共享项目标签、期望努力值和期望投入值的归一规则，并保留关联账单汇总的 `totalAmount` compatibility view。项目罗盘因此不依赖另一套临时推断逻辑。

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
