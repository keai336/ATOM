# Finance Views

## Owned Views

- `finance.analysis`
- `finance.bill-heatmap`

## `finance-analysis`

```atom-view
type: finance-analysis
```

Shows global financial summaries:

- daily income/expense/net summaries
- category summaries
- expense and income Top 10 columns
- bounded progressive category rank lists with previous-period comparison
- transfer-excluded analysis totals

## `bill-heatmap`

```atom-view
type: bill-heatmap
kind: 账单
tags: 零食,!转账
measure: auto
```

```atom-view
type: bill-heatmap
kind: 专注
link: 04 项目/FSWB.md
measure: auto
```

Parameters:

- `kind`: `账单`, `专注`, `全部`.
- `tags`: include/exclude tag filters.
- `link`: linked page/object filter.
- `excludeLink`: linked page/object exclusion.
- `match`: `all` or `any`.
- `measure`: `auto`, `amount`, `time`, `count`.

The UICore heatmap provides date navigation and mode switching; the finance app owns the filtered source list.
