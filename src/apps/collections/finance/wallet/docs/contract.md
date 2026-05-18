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
- 单钱包只消费链接到自己的账单原子。
- 钱包集合消费钱包资源，不直接重算账单原子。
- 交易视图通过钱包/账单应用层的 `displayTags` hook 隐藏协议标签 `转账`；ViewCore 只渲染应用层交给它的标签 chips。

## Query Contract

账单必须带有钱包链接才归属到钱包：

```markdown
- [[支付宝0991]] 午餐 #记账 #餐饮
  - -38
  - BILL:2026-05-11
```

贷款账单必须显式标注：

```markdown
- [[抖音月付]] 分期手机 #记账 #贷款
  - -3000
  - BILL:2026-04-03;MULTI:3;LIFE:730
```

没有 `#贷款` 的负数消费不会进入贷款负债。

## Resources

- `walletSummary`
- `walletLedger`

## Views

- `wallet.profile`
- `wallet.collection`

## Object Template Contract

钱包对象页的新建模板应当默认包含 `wallet-profile` 视图，并显式说明这些字段的意义：

- `信用 / creditLimit`: 授信额度。
- `还款日 / repaymentTerms`: 推荐三段式数组 `[15, 14, 15]`，兼容旧式单值写法。
- `账单日 / billingDay`: 兼容旧字段，只有在保留简写推算时才需要。
- `初始余额 / initialBalance`: 建档起始余额。

正文模板用于补充字段说明，而不是再次定义钱包身份。

## Owned Files

- `templates/*`: 钱包对象、账单和视图模板。
- `contracts/runtime.ts`: 钱包应用的运行时契约入口。
- `views/*`: 钱包画像和集合视图。
- `resources/README.md`: 钱包资源说明。
