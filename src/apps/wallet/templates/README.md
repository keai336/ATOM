# Wallet Templates

## Owned Templates

- `wallet.bill.minimal`
- `wallet.bill.example`
- `wallet.object`
- `wallet.view`

## Usage

`wallet.object` creates a wallet object page:

```markdown
---
tags: [钱包]
type: cash
initialBalance: 0
---
# 新钱包
```

`wallet.bill.minimal` inserts a single bill atom:

```markdown
BILL: 2026-05-15 -10 [[样例现金]] #记账
```

`wallet.bill.example` adds source evidence:

```markdown
BILL: 2026-05-15 -36 [[样例现金]] SOURCE:[[发票或订单]] #记账
```

`wallet.view` inserts the wallet collection:

```lifeos-view
type: wallet-collection
```

## Notes

- Use `#贷款` only for loan/liability movements.
- Use a wallet link for every bill that should belong to a wallet.
- Use `SOURCE:[[...]]` when the display text comes from an external receipt/order page.
