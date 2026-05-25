# Finance Contract

## Consumes

- `atomRef: bill`
- `extensionRef: wallet`
- optional `resourceRef: walletSummary`
- `tags` and `links` emitted by shared atom parsing

## Resources

- `financeDailySummary`
- `financeCategorySummary`

## Views

- `finance.analysis`
- `finance.bill-heatmap`

## Prism Preset

- `finance.prism-expense-tags`: app-owned `prism-preset@1`; filters expenses, excludes `转账`, groups indexed `tag` facets, and sums `amount`.

## Query Contract

财务分析消费钱包账单事实，默认排除 `转账` 标签。分类优先取业务标签，忽略协议标签 `记账` 和 `转账`。

参数化热力图消费活动原子，可用少量参数表达常见查询：

```atom-view
type: bill-heatmap
kind: 账单
tags: 零食,!转账
measure: amount
```

```atom-view
type: bill-heatmap
kind: 专注
link: 04 项目/FSWB.md
measure: time
```

`kind` 是大筛选，决定消费账单、专注事件还是全部活动。`tags` 和 `links` 是应用层查询条件。ViewCore 只负责热力图、来源列表和跳转基础设施。

## Owned Files

- `views/finance-analysis.ts`: 财务汇总视图。
- `views/bill-heatmap.ts`: 参数化活动热力图。
- `templates/*`: 财务视图和热力图模板。
- `resources/README.md`: 财务资源说明。
