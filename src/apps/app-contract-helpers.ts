import { PROJECTION_VERSIONS } from "../constants";
import type {
  ContractDocsSpec,
  ContractFieldType,
  ContractProjectionFieldKind,
  ContractProjectionFieldSpec,
  ContractProjectionMaintenanceSpec,
  ContractRegistryInput,
  ContractProjectionDateStorage,
  ContractResourceScope,
  ContractTemplateActionMetadata,
  ContractTemplateContext,
  ContractTemplateField,
  ContractTemplateKind,
  ContractTemplateSpec,
  ContractTemplateTarget,
  ContractViewSpec
} from "../contracts/application-contracts";

export function appTemplate(
  id: string,
  label: string,
  description: string,
  kind: ContractTemplateKind,
  source: string,
  fields: ContractTemplateField[] = [],
  target: ContractTemplateTarget = "editor",
  action?: ContractTemplateActionMetadata
): ContractTemplateSpec {
  return {
    id,
    label,
    description,
    kind,
    target,
    fields,
    preview: source,
    action,
    render: (params, context) => renderTemplateString(source, params, context)
  };
}

export function appField(
  name: string,
  label: string,
  type: ContractFieldType,
  required = false,
  fallback?: string | number | boolean,
  options?: string[]
): ContractTemplateField {
  return { name, label, type, required, default: fallback, options };
}

export function appView(
  id: string,
  label: string,
  viewType: string,
  source: "projection" | "query" | "contract-resource" | "mixed",
  templates: string[]
): ContractViewSpec {
  return {
    id,
    label,
    description: `${label} renders ${viewType}.`,
    viewType,
    owner: "contract",
    dataset: { kind: viewType, source },
    templates
  };
}

export function appDocs(
  summary: string,
  mentalModel: string,
  syntax: string,
  fields: ContractDocsSpec["fields"],
  semantics: string[]
): ContractDocsSpec {
  return {
    summary,
    mentalModel,
    syntax,
    fields,
    semantics,
    examples: [{
      id: "primary",
      title: `${summary} example`,
      markdown: syntax,
      explanation: "This example is safe to insert as Markdown and then rebuild through the normal parser/index/projection flow."
    }],
    pitfalls: [{
      title: "Do not edit IndexedDB directly",
      description: "Contract source state belongs in Markdown. IndexedDB resources are rebuildable derived artifacts.",
      safePattern: "Insert or edit Markdown, then rebuild or let the background index process the change."
    }],
    migration: []
  };
}

export function appDocField(name: string, type: string, required: boolean, description: string): ContractDocsSpec["fields"][number] {
  return { name, type, required, description };
}

export function appProjection(
  namespace: keyof typeof PROJECTION_VERSIONS,
  scope: ContractResourceScope,
  description: string,
  input: ContractRegistryInput = {},
  fields: ContractProjectionFieldSpec[] = []
) {
  const projectionNamespaces = new Set((input.projectionDefinitions ?? []).map((projection) => projection.namespace));
  return {
    namespace,
    version: `${namespace}@${PROJECTION_VERSIONS[namespace]}`,
    scope,
    owner: "contract" as const,
    fields,
    description: projectionNamespaces.size && !projectionNamespaces.has(namespace)
      ? `${description} (not registered in current runtime)`
      : description
  };
}

export function appProjectionField(
  field: string,
  label: string,
  kind: ContractProjectionFieldKind,
  description: string,
  applicableObjectTypes: string[] = [],
  dateStorage?: ContractProjectionDateStorage,
  payloadPath?: string,
  legacyFlattened?: boolean
): ContractProjectionFieldSpec {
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

export function appProjectionMaintenance(
  id: string,
  description: string,
  metaKey: string,
  version: number,
  rebuildNamespaces: Array<keyof typeof PROJECTION_VERSIONS>
): ContractProjectionMaintenanceSpec {
  return {
    id,
    description,
    metaKey,
    version,
    rebuildNamespaces
  };
}

function renderTemplateString(source: string, params: Record<string, unknown>, context: ContractTemplateContext): string {
  return source.replace(/\{\{([^}]+)\}\}/g, (_, rawName: string) => {
    const name = rawName.trim();
    if (name === "today") return context.currentDate;
    const value = params[name];
    if (value !== undefined && value !== null && value !== "") return String(value);
    return "";
  });
}
