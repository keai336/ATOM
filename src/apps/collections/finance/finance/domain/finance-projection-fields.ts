import { projectionScopedField, type ProjectionFieldDefinition } from "../../../../../projection/projection-field-metadata";

export const FINANCE_DAILY_SUMMARY_FIELDS: ProjectionFieldDefinition[] = [
  projectionScopedField("day", "日期", "date", "Finance summary day derived from wallet bill occurrence date.", "finance daily summary", "date-string", "app.finance.day", true),
  projectionScopedField("amount", "金额", "number", "Net non-transfer wallet bill amount for the day.", "finance daily summary", undefined, "app.finance.amount", true)
];

export const FINANCE_CATEGORY_SUMMARY_FIELDS: ProjectionFieldDefinition[] = [
  projectionScopedField("category", "分类", "enum", "Finance category derived from non-protocol bill tags.", "finance category summary", undefined, "app.finance.category", true),
  projectionScopedField("amount", "金额", "number", "Net non-transfer wallet bill amount for the category.", "finance category summary", undefined, "app.finance.amount", true)
];
