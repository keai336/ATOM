# Living Cost Contract

## Consumes

- `atomRef: bill`
- `extensionRef: livingCost`
- `relation: extensionOfAtom`

## Resources

- `livingCostSummary`

## Views

- `living-cost.main`

## Extension Contract

生活成本不是新的原子类型，而是账单原子的扩展：

```markdown
BILL: 2026-05-15 -300 [[支付宝0991]] LIFE:30 #生活成本
```

运行时契约从账单解析出：

- `days`: 覆盖天数。
- `startDate`: 账单日期。
- `endDate`: 服役结束日期。
- `dailyCost`: 日成本。
- `active`: 当前是否在役。

## View Contract

`living-cost.main` 展示在役、退役、总摊销和明细筛选。服役状态是生活成本应用语义，不由 ViewCore 推断。

## Owned Files

- `contracts/runtime.ts`: `LIFE` 协议解析。
- `templates/atom.ts`: 带 `LIFE` 的账单模板。
- `views/living-cost.ts`: 生活成本视图。
