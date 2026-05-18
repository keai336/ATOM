# Wallet Views

## Owned Views

- `wallet.profile`
- `wallet.collection`

## `wallet-profile`

```lifeos-view
type: wallet-profile
```

Shows a single wallet object:

- wallet configuration and identity
- current balance, debt, net worth, available credit
- upcoming repayment bills
- wallet-linked transaction list
- related events

The view resolves the current file as the wallet object when possible.

## `wallet-collection`

```lifeos-view
type: wallet-collection
dailySpend: 30
forecastDays: 30
safetyLevel: 20
```

Shows all wallet objects and wallet summaries:

- wallet count and aggregate balance
- cash flow, debt, and available credit
- forecast controls
- upcoming bills
- transaction details

`dailySpend`, `forecastDays`, and `safetyLevel` are header-level view parameters. They do not change source atoms.

## Implementation

View registration lives in `views.ts`. Current implementation files are `views/wallet-profile.ts` and `views/wallet-collection.ts`.
