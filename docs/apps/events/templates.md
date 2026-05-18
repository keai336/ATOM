# 事件模板说明

最后更新：2026-05-18

## 版本基线

本页基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22` 和 `PARSER_VERSION = 1.0.1`。当前事件相关模板主要由 application contract infrastructure 提供 view block 模板；本文中的 Markdown 模板是推荐写法样例，不表示已经注册为内置插入模板。

## 模板设计原则

事件模板必须插入真实可解析 Markdown。模板说明不能只展示看起来像协议的伪语法。

每个模板应回答：

- 插入后是否产生 atom。
- 产生什么 `atomType`。
- 关键 `value` 字段是什么。
- 链接进入哪个关系。
- 适合放在日记、独立事件页还是对象页。

## 日记事件模板

```markdown
- {{事件描述}} [[{{关联对象}}]]
  - {{时间投入}}
```

示例：

```markdown
- 完成第二层风管布置 [[04 项目/归档/毕业设计]]
  - 2
```

预期：

- `event`
- `time = 2`
- `emotion = 0`
- 对象链接 role 为 `object`

参数：

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `事件描述` | 是 | 不要为空，除非明确使用 link-only 文件名缺省机制。 |
| `关联对象` | 否 | 人物、项目、任务或其他对象页面。 |
| `时间投入` | 是 | 数字，单位由用户体系决定，当前 parser 只存数值。 |

## 情绪事件模板

```markdown
- {{事件描述}} [[{{关联对象}}]]
  - {{时间投入}},{{情绪值}}
```

示例：

```markdown
- 和[[张远|远]]聊完以后轻松了一点
  - 1,2
```

预期：

- `event`
- `time = 1`
- `emotion = 2`

建议：

- 情绪值保持小范围整数，例如 `-3` 到 `3`。
- 如果没有情绪，不要写第二个数字。

## 独立事件页模板

```markdown
---
tags:
  - 事件
项目:
  - "[[{{项目路径}}]]"
关联:
  - "[[{{关联对象}}]]"
标签:
  - {{分类标签}}
值: {{时间投入}}
创建时间: {{当前时间}}
---

- {{事件正文第一条}}
```

示例：

```markdown
---
tags:
  - 事件
项目:
  - "[[04 项目/毕业设计]]"
关联:
  - "[[张远]]"
标签:
  - 会议
值: 2
创建时间: 2026-05-18 21:00
---

- 会议复盘
  - 讨论风管方案
```

预期：

- frontmatter 产生 `event`。
- `cleanText/displayText` 为文件名。
- `time = 2`。
- `项目` 和 `关联` 链接被提取。
- `标签` 写成 content tag。

注意：

- `值` 可以为空，但此时 `valueDefaulted = true`，不参与时间统计。
- `tags: [事件]` 单独存在时不产生 frontmatter atom。
- 正文列表不会自动全部生成事件。

## Link-only 文件事件模板

```markdown
- [[{{关联对象}}]]
  - {{时间投入}},{{情绪值}}
```

示例：

```markdown
- [[04 项目/验收项目]]
  - 2,1
```

预期：

- `event`
- `cleanText/displayText` 使用源文件名。
- `time = 2`
- `emotion = 1`

使用条件：

- 文件名本身就是清楚的事件标题。
- 行内没有必要重复标题。
- 该行不是复杂嵌套结构的父项。

## 事件页内嵌账单模板

```markdown
- {{上下文}}
  - [[{{钱包}}]] #记账 #{{分类}} [[{{关联对象}}]]
    - {{金额}}
```

示例：

```markdown
- 买会议用水
  - [[支付宝0991]] #记账 #报销 [[华鼎装饰]]
    - -29.9
```

预期：

- 账单行产生 `bill`。
- `amount = -29.9`。
- 第一个链接是钱包，后续链接是对象关联。
- 外层上下文不自动产生事件。

## 视图模板

当前 application contract infrastructure 提供以下 view block 模板。

事件流：

````markdown
```lifeos-view
type: event-stream
```
````

日记画像：

````markdown
```lifeos-view
type: diary-profile
```
````

指定日记路径：

````markdown
```lifeos-view
type: diary-profile
path: 01 日记/2026-05-18 周一.md
```
````

日历热力：

````markdown
```lifeos-view
type: calendar-heatmap
```
````

情绪趋势：

````markdown
```lifeos-view
type: emotion-chart
```
````

对象画像：

````markdown
```lifeos-view
type: person-profile
path: 03 人物/张远.md
```
````

````markdown
```lifeos-view
type: project-profile
path: 04 项目/毕业设计.md
```
````

````markdown
```lifeos-view
type: task-profile
path: 04 项目/任务/提交计算书.md
```
````

## 模板验收

新增或修改事件模板时必须满足：

- 示例用当前 parser 至少跑一次。
- 预期 atom 数、atomType、displayText、links、value 与文档一致。
- 如果模板注册到 contract registry，`tests/application-contracts.test.ts` 应覆盖模板存在和渲染结果。
- 如果模板成为 app package 资产，`tests/app-packages.test.ts` 应覆盖 manifest、docs、templates 和 relation graph。
