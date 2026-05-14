# lifeos-query DSL

`lifeos-query` 是面向索引数据的声明式查询代码块。它读取 LifeOS IndexedDB 索引，不直接扫描 Markdown。

## 示例

````markdown
```lifeos-query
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

支持 `=`、`!=`、`>`、`<`、`>=`、`<=`、`contains`、`startsWith`。

字段会先读取记录顶层属性，再读取常见载荷对象中的同名字段：`value`、`payload`、`props`。例如 `amount` 可以匹配 atom 的 `value.amount`，`creditLimit` 可以匹配 object 的 `props.creditLimit`。

## 错误处理

解析错误会显示为代码块内的友好错误信息，不会让视图白屏。
