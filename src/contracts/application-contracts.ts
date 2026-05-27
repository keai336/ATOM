import { CONTRACT_VERSIONS, PARSER_VERSION, PROJECTION_VERSIONS } from "../constants";
import { createBuiltInAppApplicationContracts } from "../apps/application-contracts";
import type { AppPackageRegistry } from "../apps/app-registry";
import type { AtomTypeDefinition, ObjectTypeDefinition } from "../parser/registries";
import type { ProjectionDefinition } from "../projection/projection-engine";
import type { ProjectionDateStorage, ProjectionFieldDefinition, ProjectionFieldKind } from "../projection/projection-field-metadata";

export type ContractResourceScope = "global" | "object" | "time-window" | "parameterized";
export type ContractCacheScope = "runtime" | "session" | "rebuildable-index";
export type ContractTemplateKind = "atom" | "object" | "view" | "example" | "migration";
export type ContractTemplateTarget = "editor" | "new-note" | "clipboard";
export type ContractFieldType = "string" | "number" | "boolean" | "date" | "select" | "markdown";
export type ContractViewOwner = "contract" | "infrastructure";
export type ContractProjectionFieldKind = ProjectionFieldKind;
export type ContractProjectionDateStorage = ProjectionDateStorage;
export type ContractRelationEndpointKind = "object";
export type ContractRelationSourceKind = "object-prop";

export interface ContractTemplateField {
  name: string;
  label: string;
  type: ContractFieldType;
  required?: boolean;
  default?: string | number | boolean;
  options?: string[];
  description?: string;
}

export interface ContractTemplateContext {
  currentPath?: string;
  currentDate: string;
}

export interface ContractTemplateActionMetadata {
  actionId: string;
  mode?: "simple" | "advanced" | "developer";
  category?: "object" | "record" | "view" | "developer";
}

export interface ContractTemplateSpec {
  id: string;
  label: string;
  description: string;
  kind: ContractTemplateKind;
  target: ContractTemplateTarget;
  fields?: ContractTemplateField[];
  preview?: string;
  action?: ContractTemplateActionMetadata;
  render(params: Record<string, unknown>, context: ContractTemplateContext): string | Promise<string>;
}

export interface ContractBindingSpec {
  atoms?: Array<{
    type: string;
    atomRef?: string;
    required?: boolean;
    description?: string;
    filters?: {
      tags?: string[];
      links?: string[];
      extensionNamespaces?: string[];
    };
  }>;
  objects?: Array<{
    objectType: string;
    objectRef?: string;
    supertags?: string[];
    required?: boolean;
    description?: string;
  }>;
  extensions?: Array<{
    namespace: string;
    ownerType?: "atom" | "object";
    required?: boolean;
    description?: string;
  }>;
  tags?: Array<{
    tag: string;
    role?: string;
    description?: string;
  }>;
  links?: Array<{
    role?: string;
    targetObjectType?: string;
    description?: string;
  }>;
}

export interface ContractResourceSpec {
  projections?: Array<{
    namespace: string;
    version: string;
    scope: ContractResourceScope;
    owner?: "contract";
    description: string;
    fields?: ContractProjectionFieldSpec[];
  }>;
  projectionMaintenance?: ContractProjectionMaintenanceSpec[];
  relations?: ContractRelationSpec[];
  caches?: Array<{
    namespace: string;
    scope: ContractCacheScope;
    keyParts: string[];
    invalidatesOn: string[];
    description: string;
  }>;
  indexes?: Array<{
    namespace: string;
    rebuildable: boolean;
    description: string;
  }>;
  metrics?: Array<{
    key: string;
    unit?: "ms" | "count" | "boolean" | "string";
    description: string;
  }>;
}

export interface ContractProjectionFieldSpec extends ProjectionFieldDefinition {}

export interface ContractProjectionMaintenanceSpec {
  id: string;
  description: string;
  metaKey: string;
  version: number;
  rebuildNamespaces: string[];
}

export interface ContractRelationEndpointSpec {
  kind: ContractRelationEndpointKind;
  objectTypes?: string[];
  supertags?: string[];
}

export interface ContractRelationObjectPropSourceSpec {
  kind: ContractRelationSourceKind;
  field: string;
  multiple?: boolean;
}

export interface ContractRelationSpec {
  id: string;
  label: string;
  description: string;
  namespace?: string;
  relation: string;
  from: ContractRelationEndpointSpec;
  to: ContractRelationEndpointSpec;
  source: ContractRelationObjectPropSourceSpec;
}

export interface ContractViewSpec {
  id: string;
  label: string;
  description: string;
  viewType: string;
  owner?: ContractViewOwner;
  params?: ContractTemplateField[];
  dataset?: {
    kind: string;
    source: "projection" | "query" | "contract-resource" | "mixed";
  };
  templates?: string[];
}

export interface ContractDocsSpec {
  summary: string;
  mentalModel: string;
  syntax: string;
  fields: Array<{
    name: string;
    type: string;
    required?: boolean;
    default?: string;
    description: string;
    examples?: string[];
  }>;
  semantics: string[];
  examples: Array<{
    id: string;
    title: string;
    markdown: string;
    explanation: string;
    expectedEffects?: string[];
  }>;
  pitfalls: Array<{
    title: string;
    description: string;
    safePattern?: string;
  }>;
  migration?: Array<{
    from: string;
    to: string;
    notes: string;
  }>;
  relatedContracts?: string[];
}

export interface ContractDiagnosticsSpec {
  hitNamespaces?: string[];
  dirtyProjectionNamespaces?: string[];
  warningCodes?: string[];
}

export interface ContractInvalidationSpec {
  invalidatesOn: string[];
  notes?: string;
}

export type ContractSemanticDefinitionSource = "app-contract" | "runtime-contract" | "parser-compat";
export type ContractProtocolTokenKind = "tag" | "directive" | "link-role" | "protocol-line";

export interface ContractSemanticObjectDefinition {
  objectType: string;
  supertags: string[];
  source?: ContractSemanticDefinitionSource;
  description: string;
  migrationTarget?: string;
}

export interface ContractSemanticProtocolToken {
  token: string;
  aliases: string[];
  kind: ContractProtocolTokenKind;
  source?: ContractSemanticDefinitionSource;
  appliesToAtomTypes?: string[];
  description: string;
  migrationTarget?: string;
}

export interface ContractSemanticDefinitionsSpec {
  objectDefinitions?: ContractSemanticObjectDefinition[];
  protocolTokens?: ContractSemanticProtocolToken[];
}

export type ContractSemanticConflictKind = "object-type" | "object-supertag" | "protocol-token" | "protocol-alias";
export type ContractSemanticConflictSeverity = "fail" | "warn" | "shadowed";

export interface ContractSemanticConflict {
  kind: ContractSemanticConflictKind;
  key: string;
  severity: ContractSemanticConflictSeverity;
  ownerApps: string[];
  contractIds: string[];
  message: string;
}

export interface ContractSemanticPreflightCandidate {
  id: string;
  label?: string;
  namespace?: string;
  semanticDefinitions?: ContractSemanticDefinitionsSpec;
}

export interface ContractSemanticPreflightIssue {
  severity: ContractSemanticConflictSeverity;
  code: ContractSemanticConflictKind;
  message: string;
  conflict: ContractSemanticConflict;
}

export interface ContractSemanticPreflightResult {
  candidateId: string;
  accepted: boolean;
  summary: {
    total: number;
    failed: number;
    warned: number;
    shadowed: number;
  };
  issues: ContractSemanticPreflightIssue[];
  semanticConflicts: ContractSemanticConflict[];
}

export interface LifeOSApplicationContractDefinition {
  id: string;
  label: string;
  version: string;
  namespace: string;
  description: string;
  bindings: ContractBindingSpec;
  resources: ContractResourceSpec;
  templates: ContractTemplateSpec[];
  views: ContractViewSpec[];
  docs: ContractDocsSpec;
  diagnostics?: ContractDiagnosticsSpec;
  invalidation?: ContractInvalidationSpec;
  semanticDefinitions?: ContractSemanticDefinitionsSpec;
}

export interface ContractResourceStatus {
  contractId: string;
  namespace: string;
  kind: "projection" | "cache" | "index" | "metric" | "maintenance" | "relation";
  version?: string;
  dirty?: boolean;
  count?: number;
  description: string;
}

export interface ContractDiagnosticsSnapshot {
  contractCount: number;
  templateCount: number;
  viewCount: number;
  resourceCount: number;
  warningCount: number;
  warnings: string[];
  semanticConflictCount: number;
  semanticConflicts: ContractSemanticConflict[];
  contracts: Array<{
    id: string;
    label: string;
    namespace: string;
    version: string;
    bindings: number;
    resources: number;
    templates: number;
    views: number;
    docsReady: boolean;
  }>;
}

export interface ContractExplorerInventory {
  atoms: AtomTypeDefinition[];
  objects: ObjectTypeDefinition[];
  projections: ProjectionDefinition[];
  appPackages?: AppPackageRegistry;
  views: Array<{ id: string; owner: ContractViewOwner; contractId?: string; label?: string; description?: string }>;
}

export interface ContractOwnedSemanticObjectDefinition extends ContractSemanticObjectDefinition {
  contractId: string;
  namespace: string;
  ownerApp: string;
}

export interface ContractOwnedProtocolToken extends ContractSemanticProtocolToken {
  contractId: string;
  namespace: string;
  ownerApp: string;
}

export interface ContractOwnedProjectionField extends ContractProjectionFieldSpec {
  contractId: string;
  namespace: string;
  ownerApp: string;
  projectionNamespace: string;
  projectionVersion: string;
  scope: ContractResourceScope;
}

export interface ContractOwnedProjectionMaintenance extends ContractProjectionMaintenanceSpec {
  contractId: string;
  namespace: string;
  ownerApp: string;
}

export interface ContractOwnedRelation extends ContractRelationSpec {
  contractId: string;
  namespace: string;
  ownerApp: string;
}

export interface ContractSemanticDefinitionInventory {
  objectDefinitions: ContractOwnedSemanticObjectDefinition[];
  protocolTokens: ContractOwnedProtocolToken[];
}

export interface ContractRegistryInput {
  atomTypes?: AtomTypeDefinition[];
  objectTypes?: ObjectTypeDefinition[];
  projectionDefinitions?: ProjectionDefinition[];
}

export class ApplicationContractRegistry {
  private readonly definitions = new Map<string, LifeOSApplicationContractDefinition>();
  private readonly warnings = new Map<string, string[]>();

  register(definition: LifeOSApplicationContractDefinition): () => void {
    const normalized = normalizeDefinition(definition);
    this.definitions.set(normalized.id, normalized);
    this.warnings.set(normalized.id, validateDefinition(normalized));
    return () => this.unregister(normalized.id);
  }

  unregister(id: string): boolean {
    const normalizedId = normalizeId(id);
    this.warnings.delete(normalizedId);
    return this.definitions.delete(normalizedId);
  }

  list(): LifeOSApplicationContractDefinition[] {
    return [...this.definitions.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  get(id: string): LifeOSApplicationContractDefinition | null {
    return this.definitions.get(normalizeId(id)) ?? null;
  }

  templates(id?: string): ContractTemplateSpec[] {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    return contracts.flatMap((contract) => contract.templates.map((template) => ({
      ...template,
      id: templateId(contract.id, template.id)
    })));
  }

  async renderTemplate(templateIdOrId: string, params: Record<string, unknown> = {}, context: Partial<ContractTemplateContext> = {}): Promise<string> {
    const found = this.findTemplate(templateIdOrId);
    if (!found) throw new Error(`Unknown atom contract template: ${templateIdOrId}`);
    const today = new Date();
    const fullContext: ContractTemplateContext = {
      currentDate: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
      ...context
    };
    return found.template.render({ ...defaultTemplateParams(found.template), ...params }, fullContext);
  }

  findTemplate(templateIdOrId: string): { contract: LifeOSApplicationContractDefinition; template: ContractTemplateSpec } | null {
    const id = normalizeId(templateIdOrId);
    for (const contract of this.list()) {
      for (const template of contract.templates) {
        if (normalizeId(template.id) === id || normalizeId(templateId(contract.id, template.id)) === id) {
          return { contract, template };
        }
      }
    }
    return null;
  }

  resources(id?: string): ContractResourceStatus[] {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    return contracts.flatMap(contractResourceStatuses);
  }

  semanticDefinitions(id?: string): ContractSemanticDefinitionInventory {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    return {
      objectDefinitions: contracts.flatMap((contract) => (contract.semanticDefinitions?.objectDefinitions ?? []).map((definition) => ({
        ...definition,
        contractId: contract.id,
        namespace: contract.namespace,
        ownerApp: contract.id
      }))).sort((left, right) => left.objectType.localeCompare(right.objectType) || left.contractId.localeCompare(right.contractId)),
      protocolTokens: contracts.flatMap((contract) => (contract.semanticDefinitions?.protocolTokens ?? []).map((definition) => ({
        ...definition,
        contractId: contract.id,
        namespace: contract.namespace,
        ownerApp: contract.id
      }))).sort((left, right) => left.token.localeCompare(right.token) || left.contractId.localeCompare(right.contractId))
    };
  }

  projectionFields(id?: string): ContractOwnedProjectionField[] {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    return contracts.flatMap((contract) => (contract.resources.projections ?? []).flatMap((projection) => (projection.fields ?? []).map((field) => ({
      ...field,
      contractId: contract.id,
      namespace: contract.namespace,
      ownerApp: contract.id,
      projectionNamespace: projection.namespace,
      projectionVersion: projection.version,
      scope: projection.scope
    })))).sort((left, right) => left.field.localeCompare(right.field) || left.projectionNamespace.localeCompare(right.projectionNamespace));
  }

  projectionMaintenance(id?: string): ContractOwnedProjectionMaintenance[] {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    return contracts.flatMap((contract) => (contract.resources.projectionMaintenance ?? []).map((task) => ({
      ...task,
      contractId: contract.id,
      namespace: contract.namespace,
      ownerApp: contract.id
    }))).sort((left, right) => left.id.localeCompare(right.id) || left.contractId.localeCompare(right.contractId));
  }

  relations(id?: string): ContractOwnedRelation[] {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    return contracts.flatMap((contract) => (contract.resources.relations ?? []).map((relation) => ({
      ...relation,
      namespace: relation.namespace || contract.namespace,
      contractId: contract.id,
      ownerApp: contract.id
    }))).sort((left, right) => left.namespace.localeCompare(right.namespace) || left.relation.localeCompare(right.relation) || left.id.localeCompare(right.id));
  }

  semanticConflicts(id?: string): ContractSemanticConflict[] {
    const conflicts = semanticDefinitionConflicts(this.list());
    if (!id) return conflicts;
    const contractId = normalizeId(id);
    return conflicts.filter((conflict) => conflict.contractIds.includes(contractId));
  }

  preflight(definition: LifeOSApplicationContractDefinition): ContractSemanticPreflightResult {
    const normalized = normalizeDefinition(definition);
    const existing = this.list().filter((contract) => contract.id !== normalized.id);
    return preflightSemanticDefinitions(existing, normalized);
  }

  diagnostics(id?: string): ContractDiagnosticsSnapshot {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    const semanticConflicts = this.semanticConflicts(id);
    const warnings = [
      ...contracts.flatMap((contract) => this.warnings.get(contract.id) ?? []),
      ...semanticConflicts.map((conflict) => `${conflict.severity}: ${conflict.message}`)
    ];
    return {
      contractCount: contracts.length,
      templateCount: contracts.reduce((sum, contract) => sum + contract.templates.length, 0),
      viewCount: contracts.reduce((sum, contract) => sum + contract.views.length, 0),
      resourceCount: contracts.reduce((sum, contract) => sum + contractResourceStatuses(contract).length, 0),
      warningCount: warnings.length,
      warnings,
      semanticConflictCount: semanticConflicts.length,
      semanticConflicts,
      contracts: contracts.map((contract) => ({
        id: contract.id,
        label: contract.label,
        namespace: contract.namespace,
        version: contract.version,
        bindings: bindingCount(contract.bindings),
        resources: contractResourceStatuses(contract).length,
        templates: contract.templates.length,
        views: contract.views.length,
        docsReady: docsReady(contract.docs)
      }))
    };
  }
}

export function createDefaultApplicationContractRegistry(input: ContractRegistryInput = {}): ApplicationContractRegistry {
  const registry = new ApplicationContractRegistry();
  for (const definition of builtInApplicationContracts(input)) registry.register(definition);
  return registry;
}

export function preflightSemanticDefinitions(
  existingContracts: LifeOSApplicationContractDefinition[],
  candidate: ContractSemanticPreflightCandidate
): ContractSemanticPreflightResult {
  const normalizedCandidate = semanticPreflightContract(candidate);
  const existing = existingContracts
    .filter((contract) => normalizeId(contract.id) !== normalizedCandidate.id)
    .map(normalizeDefinition);
  const conflicts = semanticDefinitionConflicts([...existing, normalizedCandidate])
    .filter((conflict) => conflict.contractIds.includes(normalizedCandidate.id));
  const issues = conflicts.map((conflict) => preflightIssueForConflict(conflict, normalizedCandidate.id));
  const summary = {
    total: issues.length,
    failed: issues.filter((issue) => issue.severity === "fail").length,
    warned: issues.filter((issue) => issue.severity === "warn").length,
    shadowed: issues.filter((issue) => issue.severity === "shadowed").length
  };
  return {
    candidateId: normalizedCandidate.id,
    accepted: summary.failed === 0,
    summary,
    issues,
    semanticConflicts: conflicts
  };
}

export function builtInApplicationContracts(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition[] {
  return [
    ...createBuiltInAppApplicationContracts(input),
    contract({
      id: "source",
      label: "Source Evidence",
      namespace: "source",
      version: CONTRACT_VERSIONS.source,
      description: "Evidence links attached to atoms through SOURCE directives.",
      bindings: {
        atoms: [{ type: "event", atomRef: "event", description: "Any atom can include SOURCE evidence." }],
        extensions: [{ namespace: "source", ownerType: "atom", required: true, description: "Evidence link payload." }],
        links: [{ role: "source", description: "Link to supporting evidence note." }]
      },
      resources: {
        indexes: [{ namespace: "source-links", rebuildable: true, description: "Evidence link lookup through indexed atom links/extensions." }]
      },
      templates: [
        template("source.evidence", "Source evidence", "Insert SOURCE evidence on the current line.", "atom", "SOURCE:[[{{source}}]]", [
          field("source", "Source note", "string", true, "??")
        ])
      ],
      views: [],
      docs: docs("Source Evidence", "SOURCE keeps evidence links visible without storing semantic state in IndexedDB.", "SOURCE:[[?????]]", [
        docField("source", "link", true, "Evidence note link.")
      ], ["Evidence links stay Markdown-first and can be rebuilt."]),
      semanticDefinitions: {
        protocolTokens: [{
          token: "SOURCE",
          aliases: ["SOURCE"],
          kind: "link-role",
          source: "parser-compat",
          description: "Evidence link role directive preserved by parser compatibility; source contract owns the evidence-link semantics.",
          migrationTarget: "Parser should expose neutral protocol/link-role provenance while source contract owns SOURCE semantics."
        }]
      }
    }),
    infrastructureContract("calendar-heatmap", "Calendar Heatmap", ["calendar-heatmap"], "Calendar density visualization over indexed activity."),
    infrastructureContract("emotion-chart", "Emotion Chart", ["emotion-chart"], "Emotion trend visualization over indexed event atoms.")
  ];
}

function objectContract(
  id: "person" | "project" | "task",
  label: string,
  extensionNamespace: string,
  version: string,
  projectionNamespace: keyof typeof PROJECTION_VERSIONS,
  collectionView: string,
  profileView: string,
  supertag: string,
  description: string
): LifeOSApplicationContractDefinition {
  return contract({
    id,
    label,
    namespace: id,
    version,
    description,
    bindings: {
      objects: [{ objectType: id, objectRef: id, supertags: [supertag], required: true, description: `${label} object page.` }],
      extensions: [{ namespace: extensionNamespace, ownerType: "object", required: true, description: `${label} object frontmatter config.` }]
    },
    resources: {
      projections: [{
        namespace: projectionNamespace,
        version: `${projectionNamespace}@${PROJECTION_VERSIONS[projectionNamespace]}`,
        scope: "object",
        owner: "contract",
        description: `${label} object summary projection.`
      }]
    },
    templates: [
      template(`${id}.object`, `${label} page`, `Create a ${label.toLowerCase()} object page skeleton.`, "object", "---\ntags: [{{supertag}}]\nstatus: active\n---\n# {{name}}\n", [
        field("name", "Name", "string", true, `新${supertag}`),
        field("supertag", "Supertag", "string", true, supertag)
      ], "new-note"),
      template(`${id}.profile-view`, `${label} profile view`, `Insert ${label.toLowerCase()} profile view block.`, "view", `\`\`\`atom-view\ntype: ${profileView}\n\`\`\`\n`),
      template(`${id}.collection-view`, `${label} collection view`, `Insert ${label.toLowerCase()} collection view block.`, "view", `\`\`\`atom-view\ntype: ${collectionView}\n\`\`\`\n`)
    ],
    views: [
      view(`${id}.collection`, `${label} collection`, collectionView, "projection", [`${id}.collection-view`]),
      view(`${id}.profile`, `${label} profile`, profileView, "mixed", [`${id}.profile-view`])
    ],
    docs: docs(label, `${label} pages are object identities; related atoms provide activity.`, `---\ntags: [${supertag}]\n---\n# Example ${label}`, [
      docField("tags", "array", true, `Must include ${supertag}.`),
      docField("status", "string", false, "Operational status.")
    ], [`${label} summaries are rebuildable from object frontmatter and linked atoms.`])
  });
}

function infrastructureContract(id: string, label: string, viewTypes: string[], description: string): LifeOSApplicationContractDefinition {
  return contract({
    id,
    label,
    namespace: id,
    version: `infra@${PARSER_VERSION}`,
    description,
    bindings: { atoms: [{ type: "event", atomRef: "event", description: "Indexed event/activity atoms." }] },
    resources: { metrics: [{ key: `${id}.renderCount`, unit: "count", description: `${label} render count.` }] },
    templates: viewTypes.map((viewType) => template(`${id}.${viewType}.view`, `${viewType} view`, `Insert ${viewType} view block.`, "view", `\`\`\`atom-view\ntype: ${viewType}\n\`\`\`\n`)),
    views: viewTypes.map((viewType) => ({
      id: `${id}.${viewType}`,
      label: viewType,
      description: `${label} view.`,
      viewType,
      owner: "infrastructure" as const,
      dataset: { kind: viewType, source: "mixed" as const },
      templates: [`${id}.${viewType}.view`]
    })),
    docs: docs(label, description, `\`\`\`atom-view\ntype: ${viewTypes[0]}\n\`\`\``, [
      docField("type", "string", true, "atom-view type.")
    ], ["Infrastructure views are classified separately from domain contracts."])
  });
}

function contract(definition: LifeOSApplicationContractDefinition): LifeOSApplicationContractDefinition {
  return definition;
}

function template(
  id: string,
  label: string,
  description: string,
  kind: ContractTemplateKind,
  source: string,
  fields: ContractTemplateField[] = [],
  target: ContractTemplateTarget = "editor"
): ContractTemplateSpec {
  return {
    id,
    label,
    description,
    kind,
    target,
    fields,
    preview: source,
    render: (params, context) => renderTemplateString(source, params, context)
  };
}

function field(name: string, label: string, type: ContractFieldType, required = false, fallback?: string | number | boolean): ContractTemplateField {
  return { name, label, type, required, default: fallback };
}

function view(id: string, label: string, viewType: string, source: "projection" | "query" | "contract-resource" | "mixed", templates: string[]): ContractViewSpec {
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

function docs(summary: string, mentalModel: string, syntax: string, fields: ContractDocsSpec["fields"], semantics: string[]): ContractDocsSpec {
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

function docField(name: string, type: string, required: boolean, description: string): ContractDocsSpec["fields"][number] {
  return { name, type, required, description };
}

function normalizeDefinition(definition: LifeOSApplicationContractDefinition): LifeOSApplicationContractDefinition {
  return {
    ...definition,
    id: normalizeId(definition.id),
    templates: (definition.templates ?? []).map((template) => ({ ...template, id: normalizeId(template.id) })),
    views: definition.views ?? []
  };
}

function normalizeId(id: string): string {
  return String(id ?? "").trim().toLowerCase();
}

function validateDefinition(definition: LifeOSApplicationContractDefinition): string[] {
  const warnings: string[] = [];
  if (!definition.id) warnings.push("Contract id is required.");
  if (!definition.label) warnings.push(`${definition.id}: label is required.`);
  if (!definition.namespace) warnings.push(`${definition.id}: namespace is required.`);
  if (!definition.version) warnings.push(`${definition.id}: version is required.`);
  if (!definition.docs?.summary || !definition.docs?.fields || !definition.docs?.examples || !definition.docs?.pitfalls) {
    warnings.push(`${definition.id}: docs summary, fields, examples, and pitfalls are required.`);
  }
  const templateIds = new Set<string>();
  for (const template of definition.templates ?? []) {
    if (!template.id) warnings.push(`${definition.id}: template id is required.`);
    if (templateIds.has(template.id)) warnings.push(`${definition.id}: duplicate template ${template.id}.`);
    templateIds.add(template.id);
    if (template.target !== "editor" && template.target !== "new-note" && template.target !== "clipboard") {
      warnings.push(`${definition.id}.${template.id}: unsupported target ${String(template.target)}.`);
    }
  }
  if (!bindingCount(definition.bindings)) warnings.push(`${definition.id}: at least one binding is expected.`);
  warnings.push(...validateProjectionFields(definition));
  warnings.push(...validateProjectionMaintenance(definition));
  warnings.push(...validateRelations(definition));
  warnings.push(...validateSemanticDefinitions(definition));
  return warnings;
}

function validateProjectionFields(definition: LifeOSApplicationContractDefinition): string[] {
  const warnings: string[] = [];
  for (const projection of definition.resources.projections ?? []) {
    for (const field of projection.fields ?? []) {
      if (!field.field) warnings.push(`${definition.id}.${projection.namespace}: projection field needs field.`);
      if (!field.kind) warnings.push(`${definition.id}.${projection.namespace}.${field.field}: projection field needs kind.`);
      if (!field.description) warnings.push(`${definition.id}.${projection.namespace}.${field.field}: projection field needs description.`);
    }
  }
  return warnings;
}

function validateProjectionMaintenance(definition: LifeOSApplicationContractDefinition): string[] {
  const warnings: string[] = [];
  for (const task of definition.resources.projectionMaintenance ?? []) {
    if (!task.id) warnings.push(`${definition.id}: projection maintenance task needs id.`);
    if (!task.description) warnings.push(`${definition.id}.${task.id}: projection maintenance task needs description.`);
    if (!task.metaKey) warnings.push(`${definition.id}.${task.id}: projection maintenance task needs metaKey.`);
    if (!Number.isFinite(task.version) || task.version < 1) warnings.push(`${definition.id}.${task.id}: projection maintenance task needs positive version.`);
    if (!Array.isArray(task.rebuildNamespaces) || !task.rebuildNamespaces.length) warnings.push(`${definition.id}.${task.id}: projection maintenance task needs rebuildNamespaces.`);
  }
  return warnings;
}

function validateRelations(definition: LifeOSApplicationContractDefinition): string[] {
  const warnings: string[] = [];
  const ids = new Set<string>();
  for (const relation of definition.resources.relations ?? []) {
    if (!relation.id) warnings.push(`${definition.id}: relation needs id.`);
    if (relation.id && ids.has(relation.id)) warnings.push(`${definition.id}: duplicate relation ${relation.id}.`);
    if (relation.id) ids.add(relation.id);
    if (!relation.label) warnings.push(`${definition.id}.${relation.id}: relation needs label.`);
    if (!relation.description) warnings.push(`${definition.id}.${relation.id}: relation needs description.`);
    if (!relation.relation) warnings.push(`${definition.id}.${relation.id}: relation needs relation.`);
    if (relation.from?.kind !== "object") warnings.push(`${definition.id}.${relation.id}: relation from.kind must be object.`);
    if (relation.to?.kind !== "object") warnings.push(`${definition.id}.${relation.id}: relation to.kind must be object.`);
    if (relation.source?.kind !== "object-prop") warnings.push(`${definition.id}.${relation.id}: relation source.kind must be object-prop.`);
    if (!relation.source?.field) warnings.push(`${definition.id}.${relation.id}: relation source.field is required.`);
  }
  return warnings;
}

function validateSemanticDefinitions(definition: LifeOSApplicationContractDefinition): string[] {
  const warnings: string[] = [];
  for (const item of definition.semanticDefinitions?.objectDefinitions ?? []) {
    if (!item.objectType) warnings.push(`${definition.id}: semantic object definition needs objectType.`);
    if (!Array.isArray(item.supertags) || !item.supertags.length) warnings.push(`${definition.id}.${item.objectType}: semantic object definition needs supertags.`);
    if (!item.description) warnings.push(`${definition.id}.${item.objectType}: semantic object definition needs description.`);
  }
  for (const item of definition.semanticDefinitions?.protocolTokens ?? []) {
    if (!item.token) warnings.push(`${definition.id}: semantic protocol token needs token.`);
    if (!Array.isArray(item.aliases) || !item.aliases.length) warnings.push(`${definition.id}.${item.token}: semantic protocol token needs aliases.`);
    if (!item.kind) warnings.push(`${definition.id}.${item.token}: semantic protocol token needs kind.`);
    if (!item.description) warnings.push(`${definition.id}.${item.token}: semantic protocol token needs description.`);
  }
  return warnings;
}

function semanticDefinitionConflicts(contracts: LifeOSApplicationContractDefinition[]): ContractSemanticConflict[] {
  const objectTypeGroups = new Map<string, SemanticObjectClaim[]>();
  const supertagGroups = new Map<string, SemanticObjectClaim[]>();
  const protocolTokenGroups = new Map<string, SemanticProtocolClaim[]>();
  const protocolAliasGroups = new Map<string, SemanticProtocolClaim[]>();

  for (const contract of contracts) {
    for (const definition of contract.semanticDefinitions?.objectDefinitions ?? []) {
      const objectType = normalizeSemanticKey(definition.objectType);
      if (!objectType) continue;
      const supertags = uniqueSorted((definition.supertags ?? []).map(normalizeSemanticKey).filter(Boolean));
      const claim: SemanticObjectClaim = {
        contractId: contract.id,
        ownerApp: contract.id,
        objectType,
        supertags
      };
      pushGrouped(objectTypeGroups, objectType, claim);
      for (const supertag of supertags) pushGrouped(supertagGroups, supertag, claim);
    }

    for (const definition of contract.semanticDefinitions?.protocolTokens ?? []) {
      const token = normalizeProtocolKey(definition.token);
      if (!token) continue;
      const baseClaim: SemanticProtocolClaim = {
        contractId: contract.id,
        ownerApp: contract.id,
        token,
        kind: definition.kind
      };
      pushGrouped(protocolTokenGroups, token, baseClaim);

      const seenAliases = new Set<string>();
      for (const alias of definition.aliases ?? []) {
        const key = normalizeProtocolKey(alias);
        if (!key || seenAliases.has(key)) continue;
        seenAliases.add(key);
        pushGrouped(protocolAliasGroups, key, baseClaim);
      }
    }
  }

  const conflicts: ContractSemanticConflict[] = [];
  for (const [key, claims] of objectTypeGroups) {
    const uniqueClaims = uniqueObjectClaims(claims);
    const supertagSets = uniqueSorted(uniqueClaims.map((claim) => claim.supertags.join("|")));
    if (uniqueSorted(uniqueClaims.map((claim) => claim.ownerApp)).length > 1 || supertagSets.length > 1) {
      conflicts.push(semanticConflict(
        "object-type",
        key,
        objectTypeConflictSeverity(uniqueClaims),
        uniqueClaims,
        `Semantic conflict: objectType "${key}" is declared by ${ownerLabel(uniqueClaims)} with supertags ${supertagSetLabel(uniqueClaims)}.`
      ));
    }
  }

  for (const [key, claims] of supertagGroups) {
    const uniqueClaims = uniqueObjectClaims(claims);
    if (uniqueSorted(uniqueClaims.map((claim) => claim.ownerApp)).length > 1 || uniqueSorted(uniqueClaims.map((claim) => claim.objectType)).length > 1) {
      conflicts.push(semanticConflict(
        "object-supertag",
        key,
        objectSupertagConflictSeverity(uniqueClaims),
        uniqueClaims,
        `Semantic conflict: supertag "${key}" is claimed by objectTypes ${uniqueSorted(uniqueClaims.map((claim) => claim.objectType)).join(", ")} across ${ownerLabel(uniqueClaims)}.`
      ));
    }
  }

  for (const [key, claims] of protocolTokenGroups) {
    const uniqueClaims = uniqueProtocolClaims(claims);
    if (hasProtocolConflict(uniqueClaims)) {
      conflicts.push(semanticConflict(
        "protocol-token",
        key,
        protocolConflictSeverity(uniqueClaims),
        uniqueClaims,
        `Semantic conflict: protocol token "${key}" is declared by ${protocolOwnerLabel(uniqueClaims)}.`
      ));
    }
  }

  for (const [key, claims] of protocolAliasGroups) {
    const uniqueClaims = uniqueProtocolClaims(claims);
    if (hasProtocolConflict(uniqueClaims)) {
      conflicts.push(semanticConflict(
        "protocol-alias",
        key,
        protocolConflictSeverity(uniqueClaims),
        uniqueClaims,
        `Semantic conflict: protocol alias "${key}" is shared by ${protocolOwnerLabel(uniqueClaims)}.`
      ));
    }
  }

  return conflicts.sort((left, right) =>
    left.kind.localeCompare(right.kind)
    || left.key.localeCompare(right.key)
    || left.contractIds.join(",").localeCompare(right.contractIds.join(","))
  );
}

interface SemanticClaimBase {
  contractId: string;
  ownerApp: string;
}

interface SemanticObjectClaim extends SemanticClaimBase {
  objectType: string;
  supertags: string[];
}

interface SemanticProtocolClaim extends SemanticClaimBase {
  token: string;
  kind: ContractProtocolTokenKind;
}

function semanticConflict(
  kind: ContractSemanticConflictKind,
  key: string,
  severity: ContractSemanticConflictSeverity,
  claims: SemanticClaimBase[],
  message: string
): ContractSemanticConflict {
  return {
    kind,
    key,
    severity,
    ownerApps: uniqueSorted(claims.map((claim) => claim.ownerApp)),
    contractIds: uniqueSorted(claims.map((claim) => claim.contractId)),
    message
  };
}

function semanticPreflightContract(candidate: ContractSemanticPreflightCandidate): LifeOSApplicationContractDefinition {
  return normalizeDefinition({
    id: candidate.id,
    label: candidate.label || candidate.id,
    namespace: candidate.namespace || candidate.id,
    version: PARSER_VERSION,
    description: "Semantic preflight candidate.",
    bindings: {},
    resources: {},
    templates: [],
    views: [],
    docs: {
      summary: "Semantic preflight candidate.",
      mentalModel: "",
      syntax: "",
      fields: [],
      semantics: [],
      examples: [],
      pitfalls: []
    },
    semanticDefinitions: candidate.semanticDefinitions
  });
}

function preflightIssueForConflict(conflict: ContractSemanticConflict, candidateId: string): ContractSemanticPreflightIssue {
  const severity = conflict.severity === "warn" && conflict.contractIds.some((contractId) => contractId !== candidateId)
    ? "shadowed"
    : conflict.severity;
  const code = conflict.kind;
  return {
    severity,
    code,
    message: `${severity}: ${conflict.message}`,
    conflict: { ...conflict, severity }
  };
}

function objectTypeConflictSeverity(claims: SemanticObjectClaim[]): ContractSemanticConflictSeverity {
  const supertagSets = uniqueSorted(claims.map((claim) => claim.supertags.join("|")));
  return supertagSets.length > 1 ? "fail" : "warn";
}

function objectSupertagConflictSeverity(claims: SemanticObjectClaim[]): ContractSemanticConflictSeverity {
  const objectTypes = uniqueSorted(claims.map((claim) => claim.objectType));
  return objectTypes.length > 1 ? "fail" : "warn";
}

function protocolConflictSeverity(claims: SemanticProtocolClaim[]): ContractSemanticConflictSeverity {
  const tokens = uniqueSorted(claims.map((claim) => claim.token));
  const kinds = uniqueSorted(claims.map((claim) => claim.kind));
  return tokens.length > 1 || kinds.length > 1 ? "fail" : "warn";
}

function pushGrouped<T>(groups: Map<string, T[]>, key: string, value: T): void {
  const existing = groups.get(key);
  if (existing) existing.push(value);
  else groups.set(key, [value]);
}

function uniqueObjectClaims(claims: SemanticObjectClaim[]): SemanticObjectClaim[] {
  const seen = new Set<string>();
  const values: SemanticObjectClaim[] = [];
  for (const claim of claims) {
    const key = `${claim.contractId}\0${claim.objectType}\0${claim.supertags.join("|")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    values.push(claim);
  }
  return values;
}

function uniqueProtocolClaims(claims: SemanticProtocolClaim[]): SemanticProtocolClaim[] {
  const seen = new Set<string>();
  const values: SemanticProtocolClaim[] = [];
  for (const claim of claims) {
    const key = `${claim.contractId}\0${claim.token}\0${claim.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    values.push(claim);
  }
  return values;
}

function hasProtocolConflict(claims: SemanticProtocolClaim[]): boolean {
  if (claims.length < 2) return false;
  return uniqueSorted(claims.map((claim) => claim.ownerApp)).length > 1
    || uniqueSorted(claims.map((claim) => claim.contractId)).length > 1
    || uniqueSorted(claims.map((claim) => claim.token)).length > 1
    || uniqueSorted(claims.map((claim) => claim.kind)).length > 1;
}

function ownerLabel(claims: SemanticClaimBase[]): string {
  return uniqueSorted(claims.map((claim) => `${claim.ownerApp}/${claim.contractId}`)).join(", ");
}

function protocolOwnerLabel(claims: SemanticProtocolClaim[]): string {
  return uniqueSorted(claims.map((claim) => `${claim.ownerApp}/${claim.token}:${claim.kind}`)).join(", ");
}

function supertagSetLabel(claims: SemanticObjectClaim[]): string {
  return uniqueSorted(claims.map((claim) => `[${claim.supertags.join(", ")}]`)).join(", ");
}

function normalizeSemanticKey(value: string | undefined): string {
  return String(value ?? "").trim().replace(/^#/, "").toLowerCase();
}

function normalizeProtocolKey(value: string | undefined): string {
  return normalizeSemanticKey(value);
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

function docsReady(docsSpec: ContractDocsSpec): boolean {
  return Boolean(docsSpec?.summary && docsSpec.fields?.length && docsSpec.examples?.length && docsSpec.pitfalls?.length);
}

function bindingCount(bindings: ContractBindingSpec): number {
  return (bindings.atoms?.length ?? 0)
    + (bindings.objects?.length ?? 0)
    + (bindings.extensions?.length ?? 0)
    + (bindings.tags?.length ?? 0)
    + (bindings.links?.length ?? 0);
}

function contractResourceStatuses(contract: LifeOSApplicationContractDefinition): ContractResourceStatus[] {
  const resources: ContractResourceStatus[] = [];
  for (const item of contract.resources.projections ?? []) {
    resources.push({
      contractId: contract.id,
      namespace: item.namespace,
      kind: "projection",
      version: item.version,
      description: item.description
    });
  }
  for (const item of contract.resources.caches ?? []) {
    resources.push({ contractId: contract.id, namespace: item.namespace, kind: "cache", description: item.description });
  }
  for (const item of contract.resources.indexes ?? []) {
    resources.push({ contractId: contract.id, namespace: item.namespace, kind: "index", description: item.description });
  }
  for (const item of contract.resources.metrics ?? []) {
    resources.push({ contractId: contract.id, namespace: item.key, kind: "metric", description: item.description });
  }
  for (const item of contract.resources.projectionMaintenance ?? []) {
    resources.push({ contractId: contract.id, namespace: item.id, kind: "maintenance", description: item.description });
  }
  for (const item of contract.resources.relations ?? []) {
    resources.push({ contractId: contract.id, namespace: item.namespace || contract.namespace, kind: "relation", description: item.description });
  }
  return resources;
}

function templateId(contractId: string, id: string): string {
  return `${contractId}:${id}`;
}

function defaultTemplateParams(template: ContractTemplateSpec): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const item of template.fields ?? []) {
    if (item.default === "{{today}}") continue;
    if (item.default !== undefined) values[item.name] = item.default;
  }
  return values;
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
