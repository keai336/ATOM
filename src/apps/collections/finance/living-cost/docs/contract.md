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

- `days`: 预期覆盖天数。
- `startDate`: 账单日期。
- `endDate`: 显式退役日期；未指定时没有固定结束日。
- `expectedPlan`: 预期曲线，按金额除以 `days`，作用于开始日后一天到 `startDate + days`。
- `actualPlan`: 实际曲线；未声明结束时作用于开始日后一天到今天，除数为 `max(days, elapsedDays)`；声明 `@天数` 或 `@日期` 时作用于声明结束区间。
- `dailyCost`: 兼容字段，等于预期曲线日成本。
- `actualDailyCost`: 兼容字段，等于实际曲线日成本。
- `expectedAnnualCost`: 视图层指标，今天仍处于预期曲线的项目 `expectedTodayCost * 365` 汇总。
- `actualAnnualCost`: 视图层指标，今天仍处于实际曲线的项目 `todayCost * 365` 汇总。
- `active`: 当前是否在役。

## View Contract

`living-cost.main` 展示在役、退役、总摊销和明细筛选。服役状态是生活成本应用语义，不由 ViewCore 推断。

## Owned Files

- `contracts/runtime.ts`: `LIFE` 协议解析。
- `templates/atom.ts`: 带 `LIFE` 的账单模板。
- `views/living-cost.ts`: 生活成本视图。
