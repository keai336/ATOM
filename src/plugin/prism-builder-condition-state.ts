import {
  compilePrismBuilderConditions,
  parsePrismBuilderConditions,
  parsePrismBuilderValueFilter,
  serializePrismBuilderValueFilter,
  type PrismBuilderCondition
} from "../prism/prism-condition-builder";
import type { PrismFieldCatalogOption } from "../prism/prism-field-catalog";
import type { PrismConditionLogicV1, PrismConditionV1, PrismValueFilterV1 } from "../prism/prism-spec";

const FILTER_PARAM_PATTERN = /^filter(?:\.\d+)?$/i;

export function prismBuilderReadConditions(
  params: Record<string, string>,
  fieldOptions: PrismFieldCatalogOption[] = []
): PrismBuilderCondition[] {
  const filters = Object.entries(params)
    .filter(([key]) => FILTER_PARAM_PATTERN.test(key))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, value]) => parsePrismBuilderValueFilter(value))
    .filter((filter): filter is PrismValueFilterV1 => !!filter);
  return parsePrismBuilderConditions({
    filters,
    condition: parsePrismBuilderConditionParam(params.condition),
    conditionLogic: prismBuilderConditionLogic(params)
  }, { fieldOptions }).conditions;
}

export function prismBuilderWriteConditions(
  params: Record<string, string>,
  conditions: PrismBuilderCondition[],
  logic: PrismConditionLogicV1 = prismBuilderConditionLogic(params),
  fieldOptions: PrismFieldCatalogOption[] = []
): Record<string, string> {
  const next = { ...params };
  for (const key of Object.keys(next)) {
    if (FILTER_PARAM_PATTERN.test(key)) delete next[key];
  }
  delete next.condition;
  delete next.conditionLogic;

  const compiled = compilePrismBuilderConditions(conditions, { logic, fieldOptions });
  if (compiled.condition) {
    const flat = prismBuilderFlattenConditionForParams(compiled.condition);
    if (flat) {
      if (flat.logic === "or") next.conditionLogic = "or";
      flat.filters.forEach((filter, index) => {
        next[`filter.${index + 1}`] = serializePrismBuilderValueFilter(filter);
      });
    } else {
      next.condition = JSON.stringify(compiled.condition);
    }
  } else {
    compiled.filters?.forEach((filter, index) => {
      next[`filter.${index + 1}`] = serializePrismBuilderValueFilter(filter);
    });
    if (logic === "or" && compiled.filters && compiled.filters.length > 1) next.conditionLogic = "or";
  }
  return next;
}

export function prismBuilderFlattenConditionForParams(
  condition: PrismConditionV1
): { logic: PrismConditionLogicV1; filters: PrismValueFilterV1[] } | null {
  if (condition.kind !== "group") return null;
  const filters: PrismValueFilterV1[] = [];
  for (const child of condition.children) {
    if (child.kind !== "rule") return null;
    filters.push({ field: child.field, operator: child.operator, value: child.value });
  }
  return { logic: condition.logic, filters };
}

export function prismBuilderConditionLogic(params: Record<string, string>): PrismConditionLogicV1 {
  if (params.conditionLogic?.trim().toLowerCase() === "or") return "or";
  const condition = parsePrismBuilderConditionParam(params.condition);
  if (condition?.kind === "group" && condition.logic === "or") return "or";
  return "and";
}

function parsePrismBuilderConditionParam(value: string | undefined): PrismConditionV1 | undefined {
  if (!value?.trim()) return undefined;
  try {
    return JSON.parse(value) as PrismConditionV1;
  } catch {
    return undefined;
  }
}
