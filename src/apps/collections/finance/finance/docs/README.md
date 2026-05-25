# Finance App

财务应用引用共享 `bill` 原子和钱包扩展，产出财务汇总、分类趋势和参数化活动热力图。它不重新定义账单原子，只消费已经解析出来的账单、标签、链接和钱包扩展。

## 边界

- `bill` 原子由 core/shared atom 解析。
- 钱包事实由 wallet 应用契约提供。
- 财务应用负责更上层的聚合、分类、热力图和查询模板。
- 常规热力图优先使用参数化 `atom-view`，只有模板无法表达时才写 `atom-script`。

## 财务分析视图

```atom-view
type: finance-analysis
```

该视图按任务拆为 `总览`、`分类`、`对比`、`交易`、`钱包` 五个工作面：

- `总览`：现金流趋势和支出/收入快照。
- `分类`：支出/收入饼图下钻、下钻明细、支出/收入分类排行。
- `对比`：独立展示本期与上期的支出、收入、净流量和分类差异。
- `交易`：左右分栏支出/收入 Top 10，并在下方提供全部交易滚动懒加载列表。
- `钱包`：按钱包聚合账户现金流。

长列表统一走 UICore 固定高度渐进列表或 Core record list，下滚自动加载并保留“加载更多”回退；转账默认不进入财务分析汇总。

## Prism 预设

`支出标签排行` 是财务应用维护的 `prism-preset@1` 入口。它筛选金额小于零的 `bill` 原子、排除 `#转账`，并按真实索引标签汇总金额和来源证据。协议标签与业务标签仍会如实显示；业务分类层级解释继续由财务分析视图负责。

```atom-view
type: prism
schema: prism@1
source: atoms
atomType: bill
excludeTags: 转账
filter.1: amount < 0
groupBy: tag
measure: sum
valueField: amount
visual: rank
title: 支出标签排行
limit: 20
```

## 参数化热力图

按标签查账单：

```atom-view
type: bill-heatmap
kind: 账单
tags: 零食
measure: auto
```

按标签查专注事件，并排除某类标签：

```atom-view
type: bill-heatmap
kind: 专注
tags: 零食,!记账
measure: auto
```

按链接对象查活动：

```atom-view
type: bill-heatmap
kind: 全部
link: 04 项目/FSWB.md
measure: auto
```

参数说明：

- `kind`: `账单`、`专注`、`全部`。默认 `账单`。
- `tags`: 逗号、顿号、竖线分隔；`!标签` 或 `-标签` 表示反选。
- `link` / `links` / `path`: 限定链接到某个页面或对象。
- `excludeLink` / `excludeLinks`: 链接反选。
- `match`: 默认 `all`，可设为 `any` / `or`。
- `measure`: `auto`、`amount`、`time`、`count`。

热力图里的“净值 / 专注 / 全部”切换会同步刷新下方“热力来源”列表。

## 模板

- `finance.view`: 插入财务分析视图。
- `finance.bill-heatmap-tag`: 插入按标签筛选的活动热力图。
- `finance.bill-heatmap-link`: 插入按链接筛选的活动热力图。

## 排错

- 热力图来源不对：先检查 `kind`，账单只看金额，专注只看时间。
- 标签反选不生效：确认写法是 `tags: 零食,!记账`，不要把 `!` 写成中文感叹号后带空格。
- 链接筛选为空：可使用完整路径 `04 项目/FSWB.md`，也可使用页面名 `FSWB`。
