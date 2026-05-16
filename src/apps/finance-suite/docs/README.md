# 财务应用集

财务应用集是钱域的套件层。它把钱包、财务分析、账单热力图、生活成本放进同一个入口和文档范式，但不把这些应用合并成一个大契约。

它的职责：

- 维护应用集入口视图 `finance-suite`。
- 维护钱域关系图和外部应用包组织范式。
- 说明共享账单原子、钱包对象、财务分类、生活成本之间的关系。
- 引导用户优先通过模板参数完成常见需求，只有模板不足时才写 `lifeos-script`。

它不做的事：

- 不重新定义 `bill` 原子。
- 不重新计算 `walletSummary`、`financeCategorySummary`、`livingCostSummary`。
- 不替代钱包、财务分析、生活成本自己的契约和脚本目录。

插入入口：

```lifeos-view
type: finance-suite
```
