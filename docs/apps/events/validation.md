# 事件文档验证记录

最后更新：2026-05-18

## 版本基线

本页验证目标基于 `lifeos-indexeddb-runtime@1.1.0-alpha.22`、`PARSER_VERSION = 1.0.1`、`INDEX_SCHEMA_VERSION = 4`。验证范围只覆盖文档样例和只读测试库观察，不修改 parser、contract、view 或测试库文件。

## 验证范围

需要验证的文档声明：

| 样例 | 预期 |
| --- | --- |
| 日记事件 `- 完成第二层风管布置 ... - 2` | 产生 `event`，`time = 2`。 |
| 情绪事件 `- 和[[张远|远]]... - 1,2` | 产生 `event`，`time = 1`，`emotion = 2`。 |
| 独立事件页 frontmatter | 产生 `event`，line 为 `-1`，描述为文件名。 |
| link-only event | 产生 `event`，描述缺省为源文件名。 |
| 事件页内嵌账单 | 内层 `#记账` 行产生 `bill`。 |
| 历史账本 frontmatter | `tags: [记账]` 加 `值` 产生 `bill`。 |
| 当前年度会员页 | 只有 `tags: [事件]` 不产生 frontmatter event，正文产生 `bill`。 |

## 验证命令

在 `lifeos-plugin` 目录运行临时 parser 验证：

```powershell
node --import tsx -e "<inline parser validation>"
```

本次实际使用 PowerShell here-string 传入 inline module，并通过 `tsx` 加载项目 TS 源码：

```powershell
@'
const { MarkdownParserRuntime, snapshotFromMarkdown } =
  (await import("./src/parser/markdown-parser")).default;
// parse docs examples and assert atomType/value/link expectations
'@ | node --import tsx --input-type=module -
```

也运行当前测试套件：

```powershell
npm test
```

## 验证结果

通过。实际结果摘要：

| 样例 | 实际结果 |
| --- | --- |
| 日记事件 | 1 个 `event`，`cleanText = 完成第二层风管布置`，`time = 2`，项目链接 role 为 `object`。 |
| 情绪事件 | 1 个 `event`，`time = 1`，`emotion = 2`，人物链接 target 为 `张远`、alias 为 `远`。 |
| 独立事件页 frontmatter | 1 个 `event`，`line = -1`，`cleanText = 会议复盘`，`time = 2`，项目链接和 `会议` tag 均存在。 |
| link-only event | 2 个 `event`，两者 `cleanText/displayText = 年度会员`；第一条 `time = 2`、`emotion = 1`，第二条 `valueDefaulted = true`。 |
| 事件页内嵌账单 | 1 个 `bill`，`amount = -29.9`，`支付宝0991` 为 wallet 链接，`华鼎装饰` 为 object 链接。 |
| 历史账本 frontmatter | 1 个 `bill`，`cleanText = 喜茶-5756`，`amount = -41`，`社交` tag 存在。 |
| 当前年度会员页 | 无 frontmatter `event`；正文产生 1 个 `bill`，`amount = -365`，`billDate = 2026-05-11`。 |

`npm test` 结果：

```text
tests 63
suites 11
pass 63
fail 0
duration_ms 3033.0729
```

## 结论

当前文档中的关键事件和账单样例与 `PARSER_VERSION = 1.0.1` 行为一致。本文档集只新增和更新文档，没有修改 runtime、parser、contract、view 或测试库数据，因此不需要版本 bump。
