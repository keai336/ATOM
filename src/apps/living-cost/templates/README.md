# Living Cost Templates

## Owned Templates

- `living-cost.atom`
- `living-cost.view`

## Usage

`living-cost.atom`:

```markdown
BILL: 2026-05-15 -30 [[样例现金]] LIFE:1 #生活成本
```

`living-cost.view`:

```lifeos-view
type: living-cost
```

## Parameters

- `date`: bill date and service start date.
- `amount`: cost amount.
- `wallet`: wallet link target.
- `days`: number of service days.

The template intentionally keeps the base atom as a bill and adds `LIFE` as an extension directive.
