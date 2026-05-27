import { projectionField, type ProjectionFieldDefinition } from "../../../projection/projection-field-metadata";

export const PROJECT_SUMMARY_FIELDS: ProjectionFieldDefinition[] = [
  projectionField("expectedCost", "期望投入值", "number", "Expected project financial budget from project object frontmatter.", ["project"], undefined, "app.project.expectedCost", true),
  projectionField("expectedEffort", "期望努力值", "number", "Expected project effort value from project object frontmatter.", ["project"], undefined, "app.project.expectedEffort", true),
  projectionField("projectTag", "业务标签", "enum", "Project business tag derived from project object config.", ["project"], undefined, "app.project.projectTag", true),
  projectionField("totalAmount", "合计金额", "number", "Total project-linked bill amount.", ["project"], undefined, "app.project.totalAmount", true)
];
