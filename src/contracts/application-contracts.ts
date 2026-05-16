import { CONTRACT_VERSIONS, PARSER_VERSION, PROJECTION_VERSIONS } from "../constants";
import type { AppPackageRegistry } from "../apps/app-registry";
import type { AtomTypeDefinition, ObjectTypeDefinition } from "../parser/registries";
import type { ProjectionDefinition } from "../projection/projection-engine";

export type ContractResourceScope = "global" | "object" | "time-window" | "parameterized";
export type ContractCacheScope = "runtime" | "session" | "rebuildable-index";
export type ContractTemplateKind = "atom" | "object" | "view" | "example" | "migration";
export type ContractTemplateTarget = "editor" | "new-note" | "clipboard";
export type ContractFieldType = "string" | "number" | "boolean" | "date" | "select" | "markdown";
export type ContractViewOwner = "contract" | "infrastructure";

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

export interface ContractTemplateSpec {
  id: string;
  label: string;
  description: string;
  kind: ContractTemplateKind;
  target: ContractTemplateTarget;
  fields?: ContractTemplateField[];
  preview?: string;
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
  }>;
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
}

export interface ContractResourceStatus {
  contractId: string;
  namespace: string;
  kind: "projection" | "cache" | "index" | "metric";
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
    if (!found) throw new Error(`Unknown LifeOS contract template: ${templateIdOrId}`);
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

  diagnostics(id?: string): ContractDiagnosticsSnapshot {
    const contracts = id ? [this.get(id)].filter(Boolean) as LifeOSApplicationContractDefinition[] : this.list();
    const warnings = contracts.flatMap((contract) => this.warnings.get(contract.id) ?? []);
    return {
      contractCount: contracts.length,
      templateCount: contracts.reduce((sum, contract) => sum + contract.templates.length, 0),
      viewCount: contracts.reduce((sum, contract) => sum + contract.views.length, 0),
      resourceCount: contracts.reduce((sum, contract) => sum + contractResourceStatuses(contract).length, 0),
      warningCount: warnings.length,
      warnings,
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

export function builtInApplicationContracts(input: ContractRegistryInput = {}): LifeOSApplicationContractDefinition[] {
  const projectionNamespaces = new Set((input.projectionDefinitions ?? []).map((projection) => projection.namespace));
  const projection = (namespace: keyof typeof PROJECTION_VERSIONS, contractId: string, scope: ContractResourceScope, description: string) => ({
    namespace,
    version: `${namespace}@${PROJECTION_VERSIONS[namespace]}`,
    scope,
    owner: "contract" as const,
    description: projectionNamespaces.size && !projectionNamespaces.has(namespace)
      ? `${description} (not registered in current runtime)`
      : description
  });
  return [
    contract({
      id: "wallet",
      label: "Wallet",
      namespace: "wallet",
      version: CONTRACT_VERSIONS.wallet,
      description: "Money movement atoms, wallet object pages, wallet summaries, and wallet views.",
      bindings: {
        atoms: [{ type: "bill", atomRef: "bill", required: true, description: "BILL-style transaction or numeric money line." }],
        objects: [{ objectType: "wallet", objectRef: "wallet", supertags: ["钱包"], description: "Wallet profile page." }],
        extensions: [
          { namespace: "wallet", ownerType: "atom", required: true, description: "Parsed wallet transaction extension." },
          { namespace: "walletConfig", ownerType: "object", description: "Wallet frontmatter configuration." }
        ],
        tags: [{ tag: "贷款", role: "liability", description: "Marks a bill as loan/liability movement." }]
      },
      resources: {
        projections: [projection("walletSummary", "wallet", "object", "Per-wallet balance, liability, activity, and future bill summary.")],
        metrics: [{ key: "wallet.hitCount", unit: "count", description: "Wallet contract extension count." }]
      },
      templates: [
        template("wallet.bill.minimal", "Minimal bill", "Insert a minimal wallet bill atom.", "atom", "BILL: {{date}} {{amount}} [[{{wallet}}]] #记账", [
          field("date", "Date", "date", true, "{{today}}"),
          field("amount", "Amount", "number", true, -10),
          field("wallet", "Wallet", "string", true, "样例现金")
        ]),
        template("wallet.bill.example", "Bill with source", "Insert a richer bill with source evidence.", "example", "BILL: {{date}} {{amount}} [[{{wallet}}]] SOURCE:[[{{source}}]] #记账\n", [
          field("date", "Date", "date", true, "{{today}}"),
          field("amount", "Amount", "number", true, -36),
          field("wallet", "Wallet", "string", true, "样例现金"),
          field("source", "Source note", "string", false, "发票或订单")
        ]),
        template("wallet.object", "Wallet page", "Create a wallet object page skeleton.", "object", "---\ntags: [钱包]\ntype: cash\ninitialBalance: 0\n---\n# {{name}}\n", [
          field("name", "Name", "string", true, "新钱包")
        ], "new-note"),
        template("wallet.view", "Wallet collection view", "Insert the wallet collection view block.", "view", "```lifeos-view\ntype: wallet-collection\n```\n")
      ],
      views: [
        view("wallet.collection", "Wallet collection", "wallet-collection", "projection", ["wallet.view"]),
        view("wallet.profile", "Wallet profile", "wallet-profile", "mixed", ["wallet.view"])
      ],
      docs: docs("Wallet", "Use bill atoms as source facts and wallet pages as object identities.", "BILL: 2026-05-15 -20 [[样例现金]] #记账", [
        docField("amount", "number", true, "Transaction amount. Negative means expense."),
        docField("wallet", "link", true, "Wallet target link.")
      ], ["Wallet projections are rebuildable from Markdown atoms and wallet object pages."])
    }),
    contract({
      id: "living-cost",
      label: "Living Cost",
      namespace: "livingCost",
      version: CONTRACT_VERSIONS.livingCost,
      description: "Living-cost day allocation attached to bill atoms.",
      bindings: {
        atoms: [{ type: "bill", atomRef: "bill", required: true, description: "Bill atom containing LIFE directive." }],
        extensions: [{ namespace: "livingCost", ownerType: "atom", required: true, description: "Parsed LIFE days and retirement state." }]
      },
      resources: {
        projections: [projection("livingCostSummary", "living-cost", "global", "Global living-cost cost-per-day summary.")],
        metrics: [{ key: "livingCost.days", unit: "count", description: "Total allocated living days." }]
      },
      templates: [
        template("living-cost.atom", "Living-cost bill", "Insert a bill with LIFE allocation.", "atom", "BILL: {{date}} {{amount}} [[{{wallet}}]] LIFE:{{days}} #生活成本\n", [
          field("date", "Date", "date", true, "{{today}}"),
          field("amount", "Amount", "number", true, -30),
          field("wallet", "Wallet", "string", true, "样例现金"),
          field("days", "Days", "number", true, 1)
        ]),
        template("living-cost.view", "Living-cost view", "Insert the living-cost view block.", "view", "```lifeos-view\ntype: living-cost\n```\n")
      ],
      views: [view("living-cost.main", "Living cost", "living-cost", "projection", ["living-cost.view"])],
      docs: docs("Living Cost", "LIFE directives distribute spending over usable days.", "BILL: 2026-05-15 -30 [[样例现金]] LIFE:1 #生活成本", [
        docField("days", "number", true, "Number of days this spend should cover.")
      ], ["Living-cost summaries are derived from wallet atoms with LIFE metadata."])
    }),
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
          field("source", "Source note", "string", true, "证据")
        ])
      ],
      views: [],
      docs: docs("Source Evidence", "SOURCE keeps evidence links visible without storing semantic state in IndexedDB.", "SOURCE:[[合同扫描件]]", [
        docField("source", "link", true, "Evidence note link.")
      ], ["Evidence links stay Markdown-first and can be rebuilt."])
    }),
    objectContract("person", "Person", "personConfig", CONTRACT_VERSIONS.personConfig, "personSummary", "person-compass", "person-profile", "人物", "Person profile and relationship activity."),
    objectContract("project", "Project", "projectConfig", CONTRACT_VERSIONS.projectConfig, "projectSummary", "project-compass", "project-profile", "项目", "Project profile, status, progress, and related activity."),
    objectContract("task", "Task", "taskConfig", CONTRACT_VERSIONS.taskConfig, "taskSummary", "task-compass", "task-profile", "任务", "Task profile, status, due date, and related activity."),
    contract({
      id: "finance-analysis",
      label: "Finance Analysis",
      namespace: "finance",
      version: `finance@${PARSER_VERSION}`,
      description: "Finance analysis resources derived from wallet transaction projections.",
      bindings: {
        extensions: [{ namespace: "wallet", ownerType: "atom", required: true, description: "Wallet transaction facts." }]
      },
      resources: {
        projections: [
          projection("financeDailySummary", "finance-analysis", "time-window", "Daily finance totals."),
          projection("financeCategorySummary", "finance-analysis", "global", "Category finance totals.")
        ]
      },
      templates: [template("finance.view", "Finance analysis view", "Insert finance analysis view block.", "view", "```lifeos-view\ntype: finance-analysis\n```\n")],
      views: [view("finance.analysis", "Finance analysis", "finance-analysis", "projection", ["finance.view"])],
      docs: docs("Finance Analysis", "Finance views aggregate wallet bill facts into day and category summaries.", "```lifeos-view\ntype: finance-analysis\n```", [
        docField("window", "date range", false, "Optional date window in view params.")
      ], ["Finance analysis never writes its own semantic source state."])
    }),
    infrastructureContract("activity", "Activity Stream", ["event-stream", "diary-profile"], "Event and diary timeline infrastructure over indexed atoms."),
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
      template(`${id}.profile-view`, `${label} profile view`, `Insert ${label.toLowerCase()} profile view block.`, "view", `\`\`\`lifeos-view\ntype: ${profileView}\n\`\`\`\n`),
      template(`${id}.collection-view`, `${label} collection view`, `Insert ${label.toLowerCase()} collection view block.`, "view", `\`\`\`lifeos-view\ntype: ${collectionView}\n\`\`\`\n`)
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
    templates: viewTypes.map((viewType) => template(`${id}.${viewType}.view`, `${viewType} view`, `Insert ${viewType} view block.`, "view", `\`\`\`lifeos-view\ntype: ${viewType}\n\`\`\`\n`)),
    views: viewTypes.map((viewType) => ({
      id: `${id}.${viewType}`,
      label: viewType,
      description: `${label} view.`,
      viewType,
      owner: "infrastructure" as const,
      dataset: { kind: viewType, source: "mixed" as const },
      templates: [`${id}.${viewType}.view`]
    })),
    docs: docs(label, description, `\`\`\`lifeos-view\ntype: ${viewTypes[0]}\n\`\`\``, [
      docField("type", "string", true, "lifeos-view type.")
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
  return warnings;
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
