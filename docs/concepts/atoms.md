# 原子

最后更新：2026-05-18

原子是从 Markdown 解析得到的最小业务事实单元。IndexedDB 只保存这些事实的可重建索引，事实源仍然是 Markdown。

## 例子

- 账单原子：`bill`，用于金额、钱包、账单日、还款、贷款、生活成本等资金事实。
- 事件原子：`event`，用于时间投入、情绪、活动、会议、日记碎记和对象关联活动。
- LIFE 成本原子

## 关注点

- 来源路径。
- 显示文本。
- 原始文本。
- 结构化 value。

## 事件原子

当前事件最佳实践基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22` 和 `PARSER_VERSION = 1.0.1`。事件原子主要由三类 Markdown 生成：

- 独立事件页的结构化 frontmatter，例如 `值`、`项目`、`关联`、`标签`。
- 日记或正文列表项加数字子项，例如 `- 完成方案 [[项目]]` / `  - 2`。
- link-only 缺省事件，例如 `- [[项目]]` / `  - 2,1`，标题缺省为源文件名。

事件值当前使用：

- `time`：第一个数字。
- `emotion`：第二个数字。
- `valueDefaulted`：没有明确数值时为 `true`。

详细规则见 [事件契约](../apps/events/contract.md) 和 [事件最佳写法](../apps/events/writing-guide.md)。
