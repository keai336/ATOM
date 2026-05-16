# Living Cost Views

## Owned Views

- `living-cost.main`

## `living-cost`

```lifeos-view
type: living-cost
```

Shows spending with `LIFE` allocation:

- active service costs
- retired service costs
- daily cost trend
- lifecycle status
- source-linked detail rows

The view only consumes bill atoms that have a `livingCost` extension. Ordinary bills without `LIFE` do not appear.
