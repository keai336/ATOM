# Wallet Templates

## Owned Templates

- `wallet.bill.minimal`
- `wallet.bill.example`
- `wallet.object`
- `wallet.object.content`
- `wallet.view`

## Usage

`wallet.object` creates a wallet object page:

```markdown
---
tags: [钱包]
type: cash
信用: 12000
还款日: [15, 14, 15]
初始余额: 0
---
# 新钱包

```atom-view
type: wallet-profile
```
```

`wallet.object.content` inserts the body of a wallet page into an existing note:

```markdown
# 新钱包

```atom-view
type: wallet-profile
```
```

`wallet.bill.minimal` inserts a single bill atom:

```markdown
- [[样例现金]] 日常支出 #记账
  - -10
  - BILL:2026-05-15
```

`wallet.bill.example` adds source evidence:

```markdown
- [[样例现金]] 日常支出 #记账
  - -36
  - BILL:2026-05-15; SOURCE:[[发票或订单]]
```

`wallet.view` inserts the wallet collection:

```atom-view
type: wallet-collection
```

## Notes

- Use `#贷款` only for loan/liability movements.
- Use a wallet link for every bill that should belong to a wallet.
- Use `SOURCE:[[...]]` in the configuration sub-item when the display text comes from an external receipt/order page.
- Always use the tree-like multi-line nested structure for bills. Single-line formats without proper list prefixes will not be parsed.
