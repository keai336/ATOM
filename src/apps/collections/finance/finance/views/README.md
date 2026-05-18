# Finance Views

## Owned Views

- `finance.analysis`
- `finance.bill-heatmap`

## `finance-analysis`

```lifeos-view
type: finance-analysis
```

Shows global financial summaries:

- daily income/expense/net summaries
- category summaries
- recent bill timeline
- transfer-excluded analysis totals

## `bill-heatmap`

```lifeos-view
type: bill-heatmap
kind: 账单
tags: 零食,!转账
measure: auto
```

```lifeos-view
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
