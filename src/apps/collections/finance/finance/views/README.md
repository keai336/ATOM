# Finance Views

## Owned Views

- `finance.analysis`
- `finance.bill-heatmap`

## `finance-analysis`

```atom-view
type: finance-analysis
```

Shows global financial summaries:

- overview trend and category snapshots
- category drilldown charts, drilldown detail, and expense/income category rank lists
- a dedicated previous-period comparison page with metric deltas and bounded rows
- expense and income Top 10 columns plus a full transaction record list
- account cash-flow summary
- transfer-excluded analysis totals

Long finance lists should use UICore bounded progressive lists or Core record lists. The finance app owns business grouping and labels; Core owns fixed-height scroll, auto-load, load-more fallback, and source-open row behavior.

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
