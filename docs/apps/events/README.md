# 事件文档集

最后更新：2026-05-24

## 版本基线

本套事件最佳实践已按当前工作树中的 `atom@1.1.0-beta.9` 复核，核心解析基线为 `PARSER_VERSION = 1.0.2`、`INDEX_SCHEMA_VERSION = 4`。它的目标是把当前已经存在的事件原子、内置 `events` app package、事件视图和对象消费规则写成可执行、可验证、可维护的文档。

如果后续优化修改了 `src/parser/markdown-parser.ts`、`src/apps/events/`、`src/contracts/application-contracts.ts`、`src/consumer/consumers.ts` 或事件相关视图，本目录里的样例必须重新跑解析验证，并在本节更新版本基线。

## 事件是什么

事件是从 Markdown 里解析出来的活动事实原子。它可以表示一次会议、一段专注、一条日记碎记、一次情绪波动、一个和人物或项目有关的活动记录。事件不是人物、项目、任务自己的私有数据；它是共享的 `event` atom，由不同应用按自己的契约消费。

当前系统里只有两个内置事实原子最重要：

- `bill`：金钱流动、账单、还款、贷款、订阅成本。
- `event`：时间投入、情绪、活动、叙事记录。

人物、项目、任务、日记画像、事件流、情绪图和日历热力图都可以消费 `event`。它们的区别不在 parser，而在契约、consumer、projection 和 view 如何解释同一批事件。

## 文档地图

- [事件契约](./contract.md)：字段、解析来源、链接、标签、边界和职责分层。
- [最佳写法](./writing-guide.md)：日记、独立事件页、link-only、时间、情绪、混合账单和迁移写法。
- [测试库案例](./test-vault-examples.md)：基于 `Plugin-Acceptance-Vault` 的真实写法盘点。
- [模板说明](./templates.md)：可插入的事件 Markdown 和 `atom-view` 示例。
- [视图说明](./views.md)：`event-stream`、`diary-profile`、`calendar-heatmap`、`emotion-chart` 和对象画像如何消费事件。
- [关系图](./relation.mmd)：事件原子、账单原子、对象链接和视图的关系。
- [验证记录](./validation.md)：当前文档样例使用 parser 验证的范围和结论。

## 推荐心智

先写自然 Markdown，再让插件把可解析的部分变成事实。不要为了某个视图写一套私有语法，也不要把所有内容都硬塞进 frontmatter。

推荐顺序：

1. 日常活动写在日记列表里。
2. 需要单独沉淀的会议、事件、复盘写成独立事件页。
3. 用 Obsidian 链接连接人物、项目、任务和钱包。
4. 用数字子项记录时间投入和情绪值。
5. 用 `#记账` 或金额协议明确账单，避免账单被当成事件。
6. 视图只消费索引结果，索引结果永远可以从 Markdown 重建。

## 最小可用写法

日记事件：

```markdown
- 完成第二层风管布置 [[04 项目/归档/毕业设计]]
  - 2
```

预期结果：

- 产生一个 `event` atom。
- `cleanText` 为 `完成第二层风管布置`。
- `value.time` 为 `2`。
- 链接 `04 项目/归档/毕业设计` 以 `object` role 进入关系索引。

情绪事件：

```markdown
- 和[[张远|远]]聊完以后轻松了一点
  - 1,2
```

预期结果：

- `value.time` 为 `1`。
- `value.emotion` 为 `2`。
- 人物画像可通过链接消费该事件。

独立事件页：

```markdown
---
tags:
  - 事件
项目:
  - "[[04 项目/毕业设计]]"
值: 2
创建时间: 2026-05-18 21:00
---

- 会议复盘
  - 讨论风管方案
```

预期结果：

- frontmatter 结构化字段产生一个以文件名为描述的 `event` atom。
- `项目` 链接进入对象关系。
- 正文列表是否产生额外 atom，取决于正文是否满足事件或账单识别规则。

事件页内嵌账单：

```markdown
- 买会议用水
  - [[支付宝0991]] #记账 #报销 [[华鼎装饰]]
    - -29.9
```

预期结果：

- 内层 `#记账` 行产生 `bill` atom。
- 外层说明只是上下文，不会因为文件在 `02 事件` 下就被强行解释成账单。

## 当前实现边界

当前 `1.1.0-beta.9` 已有内置 `events` app package。事件能力由以下层共同提供：

- app package：`src/apps/events/manifest.ts` 声明 `events` 包、动作、模板、视图和应用图谱入口。
- parser：从 Markdown 生成 `event` atom、link 和 tag。
- application contracts：`activity`、`calendar-heatmap`、`emotion-chart` 绑定事件视图。
- consumers：`activity.all()`、`activity.events()`、`activity.diary(path)` 提供事件和活动数据集。
- object apps：`person`、`project`、`task` 通过 `linkedToSelf` 消费事件。
- views：`event-stream`、`diary-profile`、`calendar-heatmap`、`emotion-chart` 渲染事件和活动。

这意味着本文档是当前事件最佳实践，而不是新增运行时语义。只有文档变更时不需要 bump 插件版本；如果后续改变 parser、事件 contract、模板注册或视图行为，则必须按发布流程 bump 版本并补测试。

## 维护规则

每次修改本目录时至少检查：

- 文档基线是否仍是当前版本。
- 样例是否仍能被 parser 解析成文档声明的 atom。
- `link-only event` 的文件名缺省描述机制是否仍被覆盖。
- 事件、账单、任务、对象页边界是否没有写混。
- apps、concepts、user guide、developer guide 的入口是否仍能找到本目录。
