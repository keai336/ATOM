# Wallet App

钱包应用维护钱包对象、账单消费契约、钱包摘要资源和钱包视图。它的目标是复刻旧 JS 钱包口径，同时把实现收束到应用包内。

## 边界

- 账单原子来自共享 `bill` atom definition，钱包应用不重复定义账单语法。
- 钱包对象来自共享 `wallet` object definition，身份由页面 frontmatter 的 `tags: [钱包]` 建立。
- 单个钱包只消费链接到自己的账单原子。
- 钱包集合消费钱包对象与钱包资源，不绕过钱包契约重新解释底层账单。

## 账单写法

```markdown
- [[支付宝0991]] 早餐 #记账 #餐饮
  - -12
  - BILL:2026-05-15
```

```markdown
BILL: 2026-05-15 -12 [[支付宝0991]] #记账 #餐饮
```

贷款、分期、还款只在账单带有 `#贷款` 或还款协议字段时进入负债口径。普通信用卡消费是余额流动，不是贷款。

## 钱包对象写法

```markdown
---
tags: [钱包]
信用: 12000
还款日: [15, 14, 15]
---
# 支付宝0991
```

常用字段：

- `信用` / `creditLimit`: 授信额度。
- `初始余额` / `initialBalance`: 初始化余额。
- `还款日`: 还款规则，推荐三段式数组 `[15, 14, 15]`。
- `账单日`: 旧式兼容字段，不是新建对象的默认必填项。

## 视图

```lifeos-view
type: wallet-profile
```

```lifeos-view
type: wallet-collection
dailySpend: 30
forecastDays: 30
safetyLevel: 20
```

`wallet-profile` 用当前文件或选择器定位钱包对象。`wallet-collection` 汇总所有钱包对象，并按钱包契约产出的资源展示余额、贷款、可用额度和近期账单。

## 模板

- `wallet.object`: 新建钱包对象页，默认带 `wallet-profile`。
- `wallet.object.content`: 给已有钱包页补正文骨架和字段说明。
- `wallet.bill.minimal`: 插入最小账单。
- `wallet.bill.example`: 插入带来源证据的账单。
- `wallet.view`: 插入钱包集合视图。

## 排错

- 钱包没有进入集合：确认页面 frontmatter 包含 `tags: [钱包]`。
- 账单没有进入钱包：确认账单显式链接到钱包页或钱包别名。
- 普通消费被当成贷款：检查是否错误打了 `#贷款`。
- 来源跳转错位：检查索引是否已重建，账单必须来自实际列表项而不是代码块示例。
