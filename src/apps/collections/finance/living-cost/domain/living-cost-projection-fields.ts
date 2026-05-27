import { projectionScopedField, type ProjectionFieldDefinition } from "../../../../../projection/projection-field-metadata";

export const LIVING_COST_SUMMARY_FIELDS: ProjectionFieldDefinition[] = [
  projectionScopedField("count", "记录数", "number", "Count of deduplicated living-cost bill atoms.", "living-cost global summary", undefined, "app.livingCost.count", true),
  projectionScopedField("totalDays", "总天数", "number", "Total allocated living-cost days.", "living-cost global summary", undefined, "app.livingCost.totalDays", true),
  projectionScopedField("totalAmount", "总金额", "number", "Total living-cost amount from deduplicated source bills.", "living-cost global summary", undefined, "app.livingCost.totalAmount", true),
  projectionScopedField("dailyAverage", "日均", "number", "Average living cost per allocated day.", "living-cost global summary", undefined, "app.livingCost.dailyAverage", true)
];
