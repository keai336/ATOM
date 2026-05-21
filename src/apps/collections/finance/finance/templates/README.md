# Finance Templates

## Owned Templates

- `finance.view`
- `finance.bill-heatmap-tag`
- `finance.bill-heatmap-link`

## Usage

`finance.view`:

```atom-view
type: finance-analysis
```

`finance.bill-heatmap-tag`:

```atom-view
type: bill-heatmap
kind: 账单
tags: 零食,!转账
measure: auto
```

`finance.bill-heatmap-link`:

```atom-view
type: bill-heatmap
kind: 全部
link: 04 项目/FSWB.md
measure: auto
```

## Parameters

- `kind`: `账单`, `专注`, `全部`.
- `tags`: include/exclude tag filters, for example `零食,!记账`.
- `link`: page/object link filter.
- `measure`: `auto`, `amount`, `time`, `count`.

Use these templates before writing custom JavaScript.
