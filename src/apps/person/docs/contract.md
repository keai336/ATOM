# Person Contract

## Consumes

- `atomRef: event`, `relation: linkedToSelf`
- `atomRef: bill`, `relation: linkedToSelf`
- `atomRef: task`, `relation: linkedToSelf`
- `objectRef: person`

## Resources

- `personSummary`
- `personTimeline`

## Views

- `person.profile`
- `person.collection`

## Object Contract

人物对象由页面 frontmatter 标识：

```markdown
---
tags: [人物]
类型: 家人
aliases: [弟弟]
---
```

`人物` 是身份标签，不应作为业务筛选标签暴露给用户。集合筛选应优先使用页面字段，例如 `类型`、`生日类型`。

## Query Contract

人物画像只消费链接到当前人物的原子：

```markdown
- [[弟弟]] 收到卡，说有点卡
  - 1
```

同一页面里没有链接到该人物的事件、账单、任务都不属于该人物。

## Owned Files

- `contracts/runtime.ts`: 人物对象字段扩展。
- `templates/*`: 人物对象、画像和集合模板。
- `views/*`: 人物画像与人物罗盘。
