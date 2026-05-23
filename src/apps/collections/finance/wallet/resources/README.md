# Wallet Resources

## Owned Resources

- `walletSummary`
- `walletLedger`

## `walletSummary`

Per-wallet projection built from wallet-linked bill atoms and wallet object config:

- `positiveBalance`
- `debt`
- `currentBalance`
- `netWorth`
- `availableCredit`
- future inflow/outflow
- repayment bills

JS-era rules:

- ordinary credit-card spending is balance movement.
- only explicit `#贷款` enters liabilities and repayment planning.

## `walletLedger`

Wallet-scoped transaction ledger. The ledger keeps source path and line so views can jump back to source atoms.

## Ownership

Current projection implementation remains in shared projection/consumer modules, but this folder owns the resource contract and is the target for app-local resource adapters.
