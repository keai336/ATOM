# Living Cost Templates

## Owned Templates

- `living-cost.atom`
- `living-cost.view`

## Usage

`living-cost.atom`:

```markdown
- [[样例现金]] 订阅服务 #生活成本
  - -30
  - BILL:2026-05-15; LIFE:30
```

`living-cost.view`:

```atom-view
type: living-cost
```

## Parameters

- `date`: bill date and service start date.
- `amount`: cost amount.
- `wallet`: wallet link target.
- `days`: number of service days.

The template intentionally keeps the base atom as a bill, organizes it in a tree-like multi-line structure, and aggregates `BILL` and `LIFE` into the second sub-item separated by a semicolon. Single-line formats without proper list prefixes will not be parsed.
