# atom-query DSL

`atom-query` 是面向索引数据的声明式查询代码块。它读取 atom IndexedDB 索引，不直接扫描 Markdown。

## 示例

````markdown
```atom-query
from: atoms
where: atomType = "bill"
where: amount < -100
sort: occurredAt desc
limit: 20
display: table
columns: displayText, amount, occurredAt
```
````

## 字段

- `from`：必填，支持 `atoms`、`objects`、`extensions`、`projections`。
- `where`：可重复，多个条件按 AND 组合。
- `sort`：可选，格式为 `field asc` 或 `field desc`。
- `limit`：可选，正整数。
- `display`：可选，支持 `table`、`list`、`cards`、`timeline`，默认 `table`。
- `columns`：可选，逗号分隔字段列表。

## where 操作符

支持 `=`、`!=`、`>`、`<`、`>=`、`<=`、`contains`、`startsWith`、`isEmpty`、`isNotEmpty`。

字段会先读取记录顶层属性，再读取常见载荷对象中的同名字段：`value`、`payload`、`props`。例如 `amount` 可以匹配 atom 的 `value.amount`，`creditLimit` 可以匹配 object 的 `props.creditLimit`。

`atom-query`、Prism 和 `atom-script` 共用同一套标量比较语义：

- 日期字段在等值比较时按日历日处理，避免要求时间戳正好落在午夜。
- 路径字段会规范化斜杠方向后再执行 `startsWith`。
- `isEmpty` 与 `isNotEmpty` 不需要显式值；缺失值、`null`、空字符串和空数组都按空值处理。

示例：

````markdown
```atom-query
from: atoms
where: cleanText isNotEmpty
where: amount <= -100
display: list
```
````

## 错误处理

解析错误会显示为代码块内的友好错误信息，不会让视图白屏。
