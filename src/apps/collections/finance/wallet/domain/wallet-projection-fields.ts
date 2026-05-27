import { projectionField, type ProjectionFieldDefinition } from "../../../../../projection/projection-field-metadata";

export const WALLET_SUMMARY_FIELDS: ProjectionFieldDefinition[] = [
  projectionField("availableCredit", "可用额度", "number", "Wallet credit available after current balance.", ["wallet"], undefined, "app.wallet.availableCredit", true),
  projectionField("balance", "余额", "number", "Wallet balance compatibility field.", ["wallet"], undefined, "app.wallet.balance", true),
  projectionField("creditLimit", "信用额度", "number", "Configured wallet credit limit.", ["wallet"], undefined, "app.wallet.creditLimit", true),
  projectionField("currentBalance", "当前余额", "number", "Current wallet balance derived from wallet-linked bill atoms.", ["wallet"], undefined, "app.wallet.currentBalance", true),
  projectionField("debt", "负债", "number", "Wallet debt derived from liability movements.", ["wallet"], undefined, "app.wallet.debt", true),
  projectionField("futureBillCount", "未来账单数", "number", "Future scheduled wallet bill count.", ["wallet"], undefined, "app.wallet.futureBillCount", true),
  projectionField("futureInflow", "未来流入", "number", "Future wallet inflow from scheduled movements.", ["wallet"], undefined, "app.wallet.futureInflow", true),
  projectionField("futureOutflow", "未来流出", "number", "Future wallet outflow from scheduled movements.", ["wallet"], undefined, "app.wallet.futureOutflow", true),
  projectionField("initialBalance", "初始余额", "number", "Configured wallet initial balance.", ["wallet"], undefined, "app.wallet.initialBalance", true),
  projectionField("liabilities", "负债额", "number", "Wallet liability amount.", ["wallet"], undefined, "app.wallet.liabilities", true),
  projectionField("netWorth", "净值", "number", "Wallet net worth projection field.", ["wallet"], undefined, "app.wallet.netWorth", true),
  projectionField("positiveBalance", "正向余额", "number", "Positive wallet balance component.", ["wallet"], undefined, "app.wallet.positiveBalance", true)
];
