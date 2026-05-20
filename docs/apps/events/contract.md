# 事件契约

最后更新：2026-05-18

## 版本基线

本页基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22`、`PARSER_VERSION = 1.0.1`、`INDEX_SCHEMA_VERSION = 4`。当前仍处于 M9 审计后优化延续阶段，因此本文把实现中已经稳定的行为写成最佳实践，不声明尚未落地的新 parser 能力。

## 契约一句话

`event` atom 是 Markdown 中可重建的活动事实。parser 只负责识别事实、值、链接、标签和来源；应用契约负责解释这些事实对人物、项目、任务、日记、日历、情绪和事件流意味着什么。

## AtomRecord 字段

事件和账单共用 `AtomRecord` 结构。事件文档里最关键的字段如下：

| 字段 | 事件语义 |
| --- | --- |
| `atomId` | 由来源路径、行号或 frontmatter 标记、文本和 parser 版本生成的稳定索引 ID。 |
| `atomType` | 事件固定为 `event`。 |
| `sourcePath` | 事件来自哪个 Markdown 文件。 |
| `blockId` | 如果 Obsidian metadata 提供列表块 ID，则记录块 ID。 |
| `line` | 正文事件为列表行号；frontmatter 事件为 `-1`。 |
| `occurredAt` | 优先从显式 `@YYYY-MM-DD` 或路径日期推断；frontmatter 事件还会使用 `创建时间`、`created`、`createdAt`。 |
| `text` | 原始列表项文本或独立事件页文件名。 |
| `cleanText` | 用于业务展示和搜索的纯描述。 |
| `displayText` | 展示层标题；link-only 缺省事件会使用源文件名。 |
| `displayParts` | 保留链接结构的展示片段，供 ViewKit/UICore 渲染可点击链接。 |
| `value` | 事件值对象，当前包含 `money`、`time`、`emotion`、`valueDefaulted`。 |
| `rawText` | 用于契约和链接提取的完整原始片段。 |
| `sourceHash` | 来源文件内容哈希。 |
| `parserVersion` | 当前为 `1.0.1`。 |

## 事件值

当前事件值由 `parseEventValue()` 生成：

| 写法 | `time` | `emotion` | `valueDefaulted` |
| --- | ---: | ---: | --- |
| 没有数值子项 | `0` | `0` | `true` |
| 一个数字子项，例如 `2` | `2` | `0` | `false` |
| 两个数字子项，例如 `1,2` | `1` | `2` | `false` |
| 三个或更多数字 | 只稳定使用前两个数字 | 只稳定使用前两个数字 | `false` |

`money` 当前保留为 `0`，不要用事件记录金额。涉及金额、还款、贷款、订阅、生活成本时写成 `bill`，再由钱包、财务、生活成本契约解释。

## 事件来源

### 1. Frontmatter 结构化事件

当 frontmatter 含有以下任一结构化字段，且 `tags` 不含 `记账` 时，parser 会生成一个 frontmatter `event` atom：

- `值` 或 `value`
- `关联` 或 `related`
- `项目`、`projects` 或 `project`
- `标签`、`category` 或 `categories`

示例：

```markdown
---
tags:
  - 事件
项目:
  - "[[04 项目/毕业设计]]"
值: 2
创建时间: 2026-05-18 21:00
---
```

预期：

- `atomType = event`
- `line = -1`
- `cleanText/displayText = 文件名`
- `value.time = 2`
- `occurredAt` 来自 `创建时间`
- `项目` 和 `关联` 中的链接进入 `AtomLinkRecord`
- `标签` 字段进入 `AtomTagRecord`

注意：`tags: [事件]` 是页面身份信号，但不是生成 frontmatter event 的唯一条件。`tags: [笔记]` 的页面如果有 `项目`、`关联`、`值` 等结构化字段，也可能产生 frontmatter event。不要把 `tags: [事件]` 写成唯一入口。

### 2. 正文数值子项事件

普通列表项没有账单信号，但有数值子项时，会形成 `event`：

```markdown
- 完成第二层风管布置 [[04 项目/归档/毕业设计]]
  - 2
```

parser 判断重点：

- 当前行不是纯数字值行。
- 当前行或祖先没有 `#记账`。
- 当前行没有内联金额信号。
- 子项存在一个数值行。
- 数值向量非零。

#### ⚠️ 警告：多数值子行导致的心情值丢失隐患
在底层事件数值解析器 `parseEventValue()` 的规则中，**仅期望接收一个唯一的数值子项 `valueChild`** 作为数值输入。如果像以下示例一样将其拆分为两个子行：
```markdown
- 错误示例 (会导致心情分被系统直接丢弃)
  - 30
  - 心情:5
```
因为第二行 `  - 心情:5` 含有中文字符，不满足 `isValueLine` 规则，且解析器只读取第一个合法的数值子行，导致第二行的心情数值在底层被直接丢弃过滤！

#### 💡 最佳实践：单子行合并语法
为了 100% 对齐系统解析契约，插入向导或物理模板必须将“专注时间”与“心情分”合并到 **同一个数值子行** 中：
* 同时有专注和心情时，输出 `  - 专注, 心情` (例如 `  - 30, 5`)。
* 只有专注时间时，输出 `  - 专注` (例如 `  - 30`)。
* 只有心情时，采用 0 占位输出 `  - 0, 心情` (例如 `  - 0, 5`)。

正文事件适合写日记碎记、专注投入、活动记录和情绪记录。

### 3. Link-only 缺省事件

当列表项只有对象链接，没有描述，且没有被完整子事件或细节抑制规则排除时，当前 parser 会生成缺省事件：

```markdown
- [[华鼎装饰]]
  - 2,1
- [[验收项目]]
```

预期：

- `cleanText/displayText` 缺省为源文件名。
- `displayParts` 可指向源文件，避免视图显示空标题。
- 链接仍以 `object` role 进入关系索引。
- 第一条的 `time = 2`、`emotion = 1`。
- 第二条没有数值时 `valueDefaulted = true`。

这条规则是“文件即事件”的关键机制。独立事件页可以把文件名当成主描述，正文只放关联对象或简短补充。

### 4. 自定义 atom 信号

`AtomTypeRegistry.resolve()` 会优先匹配非 `event` 的自定义 atom definition。当前默认 registry 里除 `event` 外还有 `bill`。如果未来注册了新的 atom 类型，事件文档必须重新审计该类型是否会抢占原本的事件行。

## 账单边界

以下信号会把记录解释为 `bill`，而不是 `event`：

- 当前行含 `#记账`。
- 祖先行含 `#记账` 且没有直接数值事件边界。
- 当前行含内联金额信号，例如 `-29.9 元`。
- frontmatter `tags` 含 `记账` 且 `值` 非零。

账单值使用 `amount` 和 `billDate`。事件值使用 `time` 和 `emotion`。不要把金额写进事件数值子项，也不要让 `#记账` 出现在想作为事件解释的父行上。

## 链接契约

事件链接通过 Markdown 双链提取：

```markdown
- 和[[张远|远]]讨论方案 [[04 项目/毕业设计]]
  - 1,2
```

生成规则：

- 普通事件链接的 `role = object`。
- `SOURCE:[[...]]` 附近的链接会被标为 `source`。
- `bill` 的第一个链接通常是 `wallet`，但这条钱包角色规则不适用于 `event`。
- 祖先链接可以被子事件继承，用于把嵌套记录关联到上层对象。

对象应用通过链接消费事件。`person`、`project`、`task` 的 manifest 均声明消费 `event`，关系为 `linkedToSelf`。consumer 会用对象路径、对象名、别名和 basename 作为匹配候选。

## 标签契约

正文内联标签会进入 `AtomTagRecord`：

```markdown
- 复盘会议 #学业 #协作 [[04 项目/毕业设计]]
  - 2
```

标签角色当前为 `content`。不要把 `#事件` 当成必须写的协议标签；它更适合页面身份或人工分类。对事件来说，真正决定对象画像和视图归属的是 atom 类型、日期、数值和链接。

## 时间契约

事件日期由以下来源决定：

1. 正文或 raw text 中的 `@YYYY-MM-DD` 或 `@YYYYMMDD`。
2. 来源路径中的 `YYYY-MM-DD`。
3. frontmatter 事件的 `创建时间`、`created`、`createdAt`。

如果没有日期，事件仍可被索引，但日历热力、情绪趋势和按日期排序的视图会受影响。推荐在日记文件中写日常事件，在独立事件页中保留 `创建时间` 或在文件路径/文件名中带日期。

## 职责分层

| 层 | 负责什么 | 不负责什么 |
| --- | --- | --- |
| Markdown | 人写事实、链接、标签、数字和上下文 | 不直接存 IndexedDB 状态 |
| parser | 生成 atom、link、tag、source file | 不解释人物、项目、任务业务规则 |
| contract | 声明 app 拥有什么、消费什么、模板和视图是什么 | 不强行改变 Markdown 事实 |
| projection | 从 atom/object 聚合摘要 | 不成为事实源 |
| consumer | 组装 view 所需 dataset | 不写回业务状态 |
| view | 渲染事件、账单、对象画像和图表 | 不重新解析 Markdown |

## 当前内置契约

当前事件相关 contract 分为两类。

基础设施 contract：

- `activity`：绑定 `event-stream` 和 `diary-profile`。
- `calendar-heatmap`：绑定 `calendar-heatmap`。
- `emotion-chart`：绑定 `emotion-chart`。

对象 app contract：

- `person`：拥有人物对象和人物配置，消费链接到人物的事件、账单、任务。
- `project`：拥有项目对象和项目配置，消费链接到项目的事件、账单、任务。
- `task`：拥有任务对象和任务配置，消费链接到任务的事件、账单、任务。

注意：对象 app contract 目前主要声明对象和配置 extension；事件消费边界更多体现在 manifest、consumer 和 view。后续如果补强 metadata，应优先在 app contract binding/docs 中补充事件消费说明，而不是改 parser。

## 与任务的边界

Obsidian Tasks 语法可以出现在日记里：

```markdown
- [ ] 完成 水系统 [[04 项目/归档/毕业设计]] #学业 📅 2025-04-20
```

当前 parser 会剥掉 task marker，但是否产生 `event` 仍取决于事件规则。如果这行没有数值子项、没有 link-only 默认事件条件，也没有自定义 task atom 信号，它不会自动成为任务事实。任务对象页和任务 app 消费的 `task` 事实需要另行契约化，不能把所有 checklist 都写成事件。

## 版本管理

只改本文档集，不需要 bump：

- `package.json`
- `package-lock.json`
- `manifest.json`
- `src/core/version.ts`
- `PARSER_VERSION`

需要 bump 的情况：

- 修改 parser 对 Markdown 的解释。
- 新增或修改内置事件 app package、模板注册、命令或视图。
- 改变 `event` value 字段语义。
- 改变 object consumer 对事件链接的匹配规则。
