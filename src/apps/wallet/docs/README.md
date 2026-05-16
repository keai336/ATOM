# Wallet App

钱包应用维护钱包对象、账单消费契约、钱包资源和钱包视图。

核心边界：

- 账单原子来自共享 `bill` atom definition，不在钱包应用内重复定义。
- 钱包对象来自共享 `wallet` object definition，身份由 `supertag=钱包` 建立。
- 钱包对象只消费链接到自己的账单原子。
- 钱包集合消费钱包对象资源，不重新解释底层账单语义。
