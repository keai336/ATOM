# 财务应用集契约

## 模型

财务应用集是 suite/package 层。它引用共享原子和对象，再把已有子应用组合成一个可发现、可插入、可说明的入口。

```text
bill atom
  -> wallet app: walletSummary / wallet-collection / wallet-profile
  -> finance app: financeDailySummary / financeCategorySummary / finance-analysis / bill-heatmap
  -> living-cost app: livingCostSummary / living-cost
  -> finance-suite app: overview / docs / relation graph
```

## 标签层级约定

财务域的标签分两类：

- 协议/行为标签：`记账`、`转账`、`贷款`、`还款`。
- 业务分类标签：协议标签之后的第一个业务标签是一级分类，后续业务标签是下钻层级。

例子：

```markdown
- [[支付宝0991]] 手机 #记账 #订阅 #贷款
  - [-3000]
  - BILL:2026-04-03;MULTI:3;LIFE:730
```

解释：

- `记账` 是行为标签。
- `订阅` 是一级分类。
- `贷款` 如果被当前契约解释为行为标签，则进入贷款/还款逻辑；如果处于业务分类位置，则可以作为下钻分类展示。具体冲突优先级由财务/钱包契约说明。

## 外部应用包范式

一个可插拔应用包应尽量维护自己的目录：

```text
my-app/
  manifest.json
  contract.ts
  scripts/register.ts
  views/
    main.ts
    README.md
  templates/
    index.ts
    README.md
  resources/
    README.md
  docs/
    README.md
    contract.md
    relation.mmd
```

如果是应用集，目录仍然是一个 app package。它可以引用子应用，但不应把子应用的契约、资源和视图脚本塞回 core。
