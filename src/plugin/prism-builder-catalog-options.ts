import {
  ensurePrismFieldOption,
  fallbackPrismFieldCatalog,
  fallbackPrismNumericFieldCatalog,
  fieldKindLabel,
  type PrismFieldCatalogOption,
  type PrismFieldMetadataRegistry
} from "../prism/prism-field-catalog";

export interface PrismBuilderFieldCatalogOptionState {
  fieldOptions: PrismFieldCatalogOption[];
  numericFieldOptions: PrismFieldCatalogOption[];
  projectionFieldMetadata: PrismFieldMetadataRegistry;
}

export function prismBuilderConditionFieldOptions(state: PrismBuilderFieldCatalogOptionState): PrismFieldCatalogOption[] {
  return state.fieldOptions.length
    ? state.fieldOptions
    : fallbackPrismFieldCatalog(state.projectionFieldMetadata);
}

export function prismBuilderFieldSelectOptions(
  state: PrismBuilderFieldCatalogOptionState,
  current?: string
): Array<[string, string]> {
  return ensurePrismFieldOption(
    prismBuilderConditionFieldOptions(state),
    current,
    state.projectionFieldMetadata
  ).map((option) => [option.field, prismBuilderFieldOptionLabel(option)]);
}

export function prismBuilderNumericFieldSelectOptions(
  state: PrismBuilderFieldCatalogOptionState,
  current?: string
): Array<[string, string]> {
  const options = state.numericFieldOptions.length
    ? state.numericFieldOptions
    : fallbackPrismNumericFieldCatalog(state.projectionFieldMetadata);
  return ensurePrismFieldOption(options, current, state.projectionFieldMetadata)
    .map((option) => [option.field, prismBuilderFieldOptionLabel(option)]);
}

export function prismBuilderFieldOptionLabel(option: PrismFieldCatalogOption): string {
  const name = option.label && option.label !== option.field ? `${option.label} (${option.field})` : option.field;
  return `${name} · ${fieldKindLabel(option.kind)}`;
}

export function prismBuilderDefaultNumericField(state: PrismBuilderFieldCatalogOptionState): string {
  return state.numericFieldOptions[0]?.field ?? "amount";
}

export function prismBuilderDefaultFilterField(state: PrismBuilderFieldCatalogOptionState): string {
  return state.fieldOptions[0]?.field ?? state.numericFieldOptions[0]?.field ?? "amount";
}

export function prismBuilderSortSelectOptions(visual?: string): Array<[string, string]> {
  if (visual === "list" || visual === "timeline") return [["recent", "最近时间"], ["value", "数值"], ["label", "标题"]];
  if (visual === "heatmap" || visual === "line") return [["day", "日期"], ["value", "数值"]];
  return [["value", "数值"], ["count", "数量"], ["label", "名称"]];
}

export function prismBuilderFieldOption(
  state: PrismBuilderFieldCatalogOptionState,
  field?: string
): PrismFieldCatalogOption {
  const value = field?.trim() || prismBuilderDefaultFilterField(state);
  return ensurePrismFieldOption(
    prismBuilderConditionFieldOptions(state),
    value,
    state.projectionFieldMetadata
  ).find((option) => option.field === value)
    ?? fallbackPrismFieldCatalog(state.projectionFieldMetadata)[0];
}
