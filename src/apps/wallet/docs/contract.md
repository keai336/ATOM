# Wallet Contract

## Consumes

- `atomRef: bill`
- `objectRef: wallet`
- `relation: linkedToSelf`
- `extensionRef: wallet`

## Semantics

- `#贷款` 才进入贷款/还款语义。
- 普通信用卡消费是余额流动，不是贷款。
- `REPAY`、`MULTI`、`BILL`、还款日由钱包契约解释。

## Resources

- `walletSummary`
- `walletLedger`

## Views

- `wallet.profile`
- `wallet.collection`
