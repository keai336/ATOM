export type ProjectionFieldKind = "number" | "date" | "text" | "enum" | "boolean" | "path";
export type ProjectionDateStorage = "timestamp" | "date-string";

export interface ProjectionFieldDefinition {
  field: string;
  label?: string;
  kind: ProjectionFieldKind;
  dateStorage?: ProjectionDateStorage;
  description: string;
  applicabilityScope?: string;
  applicableObjectTypes?: string[];
  payloadPath?: string;
  legacyFlattened?: boolean;
}

export function projectionField(
  field: string,
  label: string,
  kind: ProjectionFieldKind,
  description: string,
  applicableObjectTypes: string[] = [],
  dateStorage?: ProjectionDateStorage,
  payloadPath?: string,
  legacyFlattened?: boolean
): ProjectionFieldDefinition {
  return {
    field,
    label,
    kind,
    description,
    applicabilityScope: applicableObjectTypes.length ? `${applicableObjectTypes.join(", ")} object summary` : undefined,
    applicableObjectTypes,
    dateStorage,
    payloadPath,
    legacyFlattened
  };
}

export function projectionScopedField(
  field: string,
  label: string,
  kind: ProjectionFieldKind,
  description: string,
  applicabilityScope: string,
  dateStorage?: ProjectionDateStorage,
  payloadPath?: string,
  legacyFlattened?: boolean
): ProjectionFieldDefinition {
  return {
    field,
    label,
    kind,
    description,
    applicabilityScope,
    dateStorage,
    payloadPath,
    legacyFlattened
  };
}

export function projectionFields(...groups: ProjectionFieldDefinition[][]): ProjectionFieldDefinition[] {
  const seen = new Set<string>();
  const fields: ProjectionFieldDefinition[] = [];
  for (const group of groups) {
    for (const field of group) {
      if (seen.has(field.field)) continue;
      seen.add(field.field);
      fields.push(field);
    }
  }
  return fields;
}

export const OBJECT_ACTIVITY_SUMMARY_FIELDS: ProjectionFieldDefinition[] = [
  projectionField("objectId", "对象 ID", "text", "Object identity id.", [], undefined, "common.objectId", true),
  projectionField("objectType", "对象类型", "enum", "Object type used for summary applicability.", [], undefined, "common.objectType", true),
  projectionField("name", "对象名称", "text", "Object display name.", [], undefined, "common.name", true),
  projectionField("sourcePath", "来源路径", "path", "Object source note path.", [], undefined, "common.sourcePath", true),
  projectionField("atomCount", "关联原子数", "number", "Count of atoms directly linked to this object.", [], undefined, "common.atomCount", true),
  projectionField("eventCount", "事件数", "number", "Count of event atoms directly linked to this object.", [], undefined, "common.eventCount", true),
  projectionField("transactionCount", "账单数", "number", "Count of bill atoms directly linked to this object.", [], undefined, "common.transactionCount", true),
  projectionField("totalTime", "总时间", "number", "Total event time for this object.", [], undefined, "common.totalTime", true),
  projectionField("averageEmotion", "平均情绪", "number", "Average event emotion value for this object.", [], undefined, "common.averageEmotion", true),
  projectionField("fieldFacets", "字段面", "enum", "Facet values derived from object fields.", [], undefined, "facets.fieldFacets", true),
  projectionField("pageFieldFacets", "页面字段面", "enum", "Facet values derived from object page fields.", [], undefined, "facets.pageFieldFacets", true),
  projectionField("lastActivityAt", "最后活动时间", "date", "Latest linked atom timestamp.", [], "timestamp", "common.lastActivityAt", true)
];
