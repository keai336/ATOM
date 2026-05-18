# Finance Resources

## Owned Resources

- `financeDailySummary`
- `financeCategorySummary`

## `financeDailySummary`

Daily aggregate over wallet bill facts:

- income
- expense
- net
- bill count

Transfers are excluded from normal finance analysis summaries.

## `financeCategorySummary`

Category aggregate over bill tags. Protocol tags such as `记账` and `转账` are not used as business categories.

## Heatmap Data

`bill-heatmap` does not create a persistent projection yet. It queries enriched activity records and applies app-owned parameters (`kind`, `tags`, `link`, `measure`) at render time.
