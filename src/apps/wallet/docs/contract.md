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
- 交易视图通过钱包/账单应用层的 `displayTags` hook 隐藏协议标签 `转账`；ViewCore 只渲染应用层交给它的标签 chips。

## Resources

- `walletSummary`
- `walletLedger`

## Views

- `wallet.profile`
- `wallet.collection`
