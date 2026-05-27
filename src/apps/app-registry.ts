import {
  preflightSemanticDefinitions,
  type ContractSemanticDefinitionsSpec,
  type ContractSemanticPreflightIssue,
  type ContractTemplateSpec,
  type LifeOSApplicationContractDefinition
} from "../contracts/application-contracts";
import type { AtomTypeDefinition, ObjectTypeDefinition } from "../parser/registries";
import type { PrismPresetV1 } from "../prism/prism-presets";
import { validatePrismPreset } from "../prism/prism-presets";
import { financeAppPackage, financeSuiteAppPackage, livingCostAppPackage, walletAppPackage } from "./collections/finance";
import type { AppActionTemplate } from "./app-action-helpers";
import { builtInAppActionGroups } from "./builtin-app-actions";
import { eventsAppPackage } from "./events";
import { personAppPackage } from "./person";
import { projectAppPackage } from "./project";
import { taskAppPackage } from "./task";

export type AppRelationKind =
  | "owns-contract"
  | "owns-resource"
  | "owns-view"
  | "owns-template"
  | "owns-preset"
  | "owns-script"
  | "documents"
  | "references-atom"
  | "references-object"
  | "consumes"
  | "offers-action"
  | "generates-template"
  | "uses-preset"
  | "renders-view"
  | "backed-by-resource"
  | "produces-object"
  | "produces-atom";

export type AppConsumeRelation =
  | "any"
  | "linkedToSelf"
  | "resourceOfObject"
  | "extensionOfAtom";

export interface SharedAtomDefinitionRef {
  id: string;
  type: string;
  label: string;
  description: string;
}

export interface SharedObjectDefinitionRef {
  id: string;
  objectType: string;
  label: string;
  supertags: string[];
  description: string;
}

export interface AppConsumeBinding {
  atomRef?: string;
  objectRef?: string;
  extensionRef?: string;
  resourceRef?: string;
  relation: AppConsumeRelation;
  description: string;
}

export interface AppPackageScript {
  id: string;
  path: string;
  kind: "register" | "runtime-contract" | "application-contract" | "view" | "projection" | "template" | "utility";
  description: string;
}

export interface AppPackageTemplateRef {
  appId: string;
  appTitle: string;
  contractId: string;
  contractLabel: string;
  id: string;
  localId: string;
  label: string;
  description: string;
  kind: ContractTemplateSpec["kind"];
  target: ContractTemplateSpec["target"];
  fields?: ContractTemplateSpec["fields"];
  preview?: string;
  action?: ContractTemplateSpec["action"];
}

export interface AppPackageManifest {
  id: string;
  title: string;
  version: string;
  description: string;
  atomRefs: string[];
  objectRefs: string[];
  contracts: string[];
  consumes: AppConsumeBinding[];
  resources: string[];
  views: string[];
  templates: string[];
  prismPresets?: PrismPresetV1[];
  actions?: string[];
  semanticDefinitions?: ContractSemanticDefinitionsSpec;
  scripts?: AppPackageScript[];
  docs: string[];
  relationGraph: string;
}

export interface AppPackageGraphNode {
  id: string;
  kind: "app" | "action" | "atom" | "object" | "contract" | "resource" | "view" | "template" | "preset" | "script" | "doc";
  label: string;
  description?: string;
}

export interface AppPackageGraphEdge {
  from: string;
  to: string;
  kind: AppRelationKind;
  label: string;
}

export interface AppContractQueryPlan {
  appId: string;
  contractId: string;
  consumes: AppConsumeBinding[];
}

export interface AppPackageDiagnosticsSnapshot {
  appCount: number;
  atomDefinitionCount: number;
  objectDefinitionCount: number;
  declaredActionCount: number;
  registeredActionCount: number;
  unresolvedActionCount: number;
  actionCount: number;
  presetCount: number;
  consumeBindingCount: number;
  queryPlanCount: number;
  warningCount: number;
  warnings: string[];
  semanticPreflightIssueCount: number;
  semanticPreflightIssues: AppPackageSemanticPreflightIssue[];
}

export interface AppPackageSemanticPreflightIssue extends ContractSemanticPreflightIssue {
  packageId: string;
}

export interface AppPackageGraph {
  nodes: AppPackageGraphNode[];
  edges: AppPackageGraphEdge[];
}

export class AppPackageRegistry {
  private readonly atoms = new Map<string, SharedAtomDefinitionRef>();
  private readonly objects = new Map<string, SharedObjectDefinitionRef>();
  private readonly packages = new Map<string, AppPackageManifest>();
  private readonly contractIndex = new Map<string, LifeOSApplicationContractDefinition>();
  private readonly actionIndex = new Map<string, AppActionTemplate>();
  private readonly actionOwners = new Map<string, string>();
  private readonly warnings = new Map<string, string[]>();

  registerAtom(definition: SharedAtomDefinitionRef): void {
    this.atoms.set(normalizeId(definition.id), { ...definition, id: normalizeId(definition.id) });
    this.refreshAllWarnings();
  }

  registerObject(definition: SharedObjectDefinitionRef): void {
    this.objects.set(normalizeId(definition.id), { ...definition, id: normalizeId(definition.id) });
    this.refreshAllWarnings();
  }

  registerContract(definition: LifeOSApplicationContractDefinition): void {
    this.contractIndex.set(normalizeId(definition.id), definition);
    this.refreshAllWarnings();
  }

  registerPackage(manifest: AppPackageManifest): () => void {
    const normalized = normalizePackage(manifest);
    this.packages.set(normalized.id, normalized);
    this.refreshWarnings(normalized.id);
    return () => this.unregisterPackage(normalized.id);
  }

  registerActions(appId: string, actions: AppActionTemplate[]): () => void {
    const normalizedAppId = normalizeId(appId);
    const registeredIds: string[] = [];
    for (const action of actions) {
      const normalizedAction = normalizeAction(action, normalizedAppId);
      this.actionIndex.set(normalizedAction.id, normalizedAction);
      this.actionOwners.set(normalizedAction.id, normalizedAppId);
      registeredIds.push(normalizedAction.id);
    }
    this.refreshWarnings(normalizedAppId);
    return () => {
      for (const actionId of registeredIds) {
        if (this.actionOwners.get(actionId) !== normalizedAppId) continue;
        this.actionOwners.delete(actionId);
        this.actionIndex.delete(actionId);
      }
      this.refreshWarnings(normalizedAppId);
    };
  }

  unregisterPackage(id: string): boolean {
    const normalizedId = normalizeId(id);
    this.warnings.delete(normalizedId);
    for (const [actionId, ownerId] of [...this.actionOwners.entries()]) {
      if (ownerId !== normalizedId) continue;
      this.actionOwners.delete(actionId);
      this.actionIndex.delete(actionId);
    }
    return this.packages.delete(normalizedId);
  }

  listAtoms(): SharedAtomDefinitionRef[] {
    return [...this.atoms.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  listObjects(): SharedObjectDefinitionRef[] {
    return [...this.objects.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  list(): AppPackageManifest[] {
    return [...this.packages.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  templates(appId?: string): AppPackageTemplateRef[] {
    const packages = appId ? [this.get(appId)].filter(Boolean) as AppPackageManifest[] : this.list();
    const resolved: AppPackageTemplateRef[] = [];
    for (const app of packages) {
      for (const localId of app.templates) {
        const found = this.findTemplate(app, localId);
        if (!found) continue;
        resolved.push({
          appId: app.id,
          appTitle: app.title,
          contractId: found.contract.id,
          contractLabel: found.contract.label,
          id: `${found.contract.id}:${found.template.id}`,
          localId: found.template.id,
          label: found.template.label,
          description: found.template.description,
          kind: found.template.kind,
          target: found.template.target,
          fields: found.template.fields,
          preview: found.template.preview,
          action: found.template.action
        });
      }
    }
    return resolved.sort((left, right) => left.appTitle.localeCompare(right.appTitle) || left.label.localeCompare(right.label));
  }

  actions(appId?: string): AppActionTemplate[] {
    const normalizedAppId = appId ? normalizeId(appId) : "";
    return [...this.actionIndex.values()]
      .filter((action) => !normalizedAppId || action.appId === normalizedAppId);
  }

  presets(appId?: string): PrismPresetV1[] {
    const packages = appId ? [this.get(appId)].filter(Boolean) as AppPackageManifest[] : this.list();
    return packages
      .flatMap((app) => app.prismPresets ?? [])
      .sort((left, right) => left.label.localeCompare(right.label, "zh-CN") || left.id.localeCompare(right.id));
  }

  findPreset(id: string): PrismPresetV1 | null {
    const normalized = normalizeId(id);
    return this.presets().find((preset) => preset.id === normalized) ?? null;
  }

  findAction(id: string): AppActionTemplate | null {
    return this.actionIndex.get(normalizeId(id)) ?? null;
  }

  get(id: string): AppPackageManifest | null {
    return this.packages.get(normalizeId(id)) ?? null;
  }

  appsForAtom(atomRef: string): AppPackageManifest[] {
    const normalized = normalizeId(atomRef);
    return this.list().filter((app) => app.atomRefs.includes(normalized));
  }

  appsForObject(objectRef: string): AppPackageManifest[] {
    const normalized = normalizeId(objectRef);
    return this.list().filter((app) => app.objectRefs.includes(normalized));
  }

  queryPlans(appId?: string): AppContractQueryPlan[] {
    const packages = appId ? [this.get(appId)].filter(Boolean) as AppPackageManifest[] : this.list();
    return packages.flatMap((app) => app.contracts.map((contractId) => ({
      appId: app.id,
      contractId,
      consumes: app.consumes
    })));
  }

  graph(appId?: string): AppPackageGraph {
    const packages = appId ? [this.get(appId)].filter(Boolean) as AppPackageManifest[] : this.list();
    const nodes = new Map<string, AppPackageGraphNode>();
    const edges: AppPackageGraphEdge[] = [];
    const addNode = (node: AppPackageGraphNode) => nodes.set(node.id, node);
    const addEdge = (from: string, to: string, kind: AppRelationKind, label: string) => edges.push({ from, to, kind, label });

    for (const atom of this.listAtoms()) addNode({ id: `atom:${atom.id}`, kind: "atom", label: atom.label, description: atom.description });
    for (const object of this.listObjects()) addNode({ id: `object:${object.id}`, kind: "object", label: object.label, description: object.description });

    for (const app of packages) {
      addNode({ id: `app:${app.id}`, kind: "app", label: app.title, description: app.description });
      for (const atomRef of app.atomRefs) {
        addEdge(`app:${app.id}`, `atom:${atomRef}`, "references-atom", "atomRef");
      }
      for (const objectRef of app.objectRefs) {
        addEdge(`app:${app.id}`, `object:${objectRef}`, "references-object", "objectRef");
      }
      for (const contractId of app.contracts) {
        addNode({ id: `contract:${contractId}`, kind: "contract", label: contractId });
        addEdge(`app:${app.id}`, `contract:${contractId}`, "owns-contract", "contract");
      }
      for (const resource of app.resources) {
        addNode({ id: `resource:${resource}`, kind: "resource", label: resource });
        addEdge(`app:${app.id}`, `resource:${resource}`, "owns-resource", "resource");
      }
      for (const view of app.views) {
        addNode({ id: `view:${view}`, kind: "view", label: view });
        addEdge(`app:${app.id}`, `view:${view}`, "owns-view", "view");
      }
      for (const template of this.templates(app.id)) {
        addNode({
          id: `template:${template.id}`,
          kind: "template",
          label: template.label,
          description: `${template.appTitle} / ${template.contractLabel}`
        });
        addEdge(`app:${app.id}`, `template:${template.id}`, "owns-template", template.localId);
      }
      for (const preset of app.prismPresets ?? []) {
        addNode({ id: `preset:${preset.id}`, kind: "preset", label: preset.label, description: preset.description });
        addEdge(`app:${app.id}`, `preset:${preset.id}`, "owns-preset", preset.schema);
      }
      for (const action of this.actions(app.id)) {
        addNode({
          id: `action:${action.id}`,
          kind: "action",
          label: action.label,
          description: action.description
        });
        addEdge(`app:${app.id}`, `action:${action.id}`, "offers-action", action.category);
      }
      for (const script of app.scripts ?? []) {
        addNode({ id: `script:${app.id}:${script.id}`, kind: "script", label: script.path, description: script.description });
        addEdge(`app:${app.id}`, `script:${app.id}:${script.id}`, "owns-script", script.kind);
      }
      for (const doc of app.docs) {
        addNode({ id: `doc:${app.id}:${doc}`, kind: "doc", label: doc });
        addEdge(`app:${app.id}`, `doc:${app.id}:${doc}`, "documents", "doc");
      }
      for (const consume of app.consumes) {
        const target = consumeTargetId(consume);
        if (target) addEdge(`app:${app.id}`, target, "consumes", consume.relation);
      }
    }

    return { nodes: [...nodes.values()], edges };
  }

  diagnostics(appId?: string): AppPackageDiagnosticsSnapshot {
    const packages = appId ? [this.get(appId)].filter(Boolean) as AppPackageManifest[] : this.list();
    const warnings = packages.flatMap((app) => this.warnings.get(app.id) ?? []);
    const semanticPreflightIssues = packages.flatMap((app) => packageSemanticPreflightIssues(app, this.contractIndex));
    const registeredActionCount = packages.reduce((sum, app) => sum + this.actions(app.id).length, 0);
    return {
      appCount: packages.length,
      atomDefinitionCount: this.atoms.size,
      objectDefinitionCount: this.objects.size,
      declaredActionCount: packages.reduce((sum, app) => sum + (app.actions?.length ?? 0), 0),
      registeredActionCount,
      unresolvedActionCount: packages.reduce((sum, app) => sum + unresolvedActionIds(app, this.actions(app.id)).length, 0),
      actionCount: registeredActionCount,
      presetCount: packages.reduce((sum, app) => sum + (app.prismPresets?.length ?? 0), 0),
      consumeBindingCount: packages.reduce((sum, app) => sum + app.consumes.length, 0),
      queryPlanCount: this.queryPlans(appId).length,
      warningCount: warnings.length,
      warnings,
      semanticPreflightIssueCount: semanticPreflightIssues.length,
      semanticPreflightIssues
    };
  }

  private findTemplate(app: AppPackageManifest, localId: string): { contract: LifeOSApplicationContractDefinition; template: ContractTemplateSpec } | null {
    const normalizedLocalId = normalizeId(localId);
    for (const contractId of app.contracts) {
      const contract = this.contractIndex.get(normalizeId(contractId));
      if (!contract) continue;
      for (const template of contract.templates) {
        if (normalizeId(template.id) === normalizedLocalId || normalizeId(`${contract.id}:${template.id}`) === normalizedLocalId) {
          return { contract, template };
        }
      }
    }
    return null;
  }

  private refreshWarnings(appId: string): void {
    const normalizedId = normalizeId(appId);
    const manifest = this.packages.get(normalizedId);
    if (!manifest) return;
    this.warnings.set(normalizedId, validatePackage(
      manifest,
      this.atoms,
      this.objects,
      this.contractIndex,
      this.actions(normalizedId)
    ));
  }

  private refreshAllWarnings(): void {
    for (const appId of this.packages.keys()) this.refreshWarnings(appId);
  }
}

export interface DefaultAppPackageRegistryInput {
  atomTypes?: AtomTypeDefinition[];
  objectTypes?: ObjectTypeDefinition[];
  contracts?: LifeOSApplicationContractDefinition[];
}

export function createDefaultAppPackageRegistry(input: DefaultAppPackageRegistryInput = {}): AppPackageRegistry {
  const registry = new AppPackageRegistry();
  for (const atom of sharedAtomDefinitions(input.atomTypes ?? [])) registry.registerAtom(atom);
  for (const object of sharedObjectDefinitions(input.objectTypes ?? [])) registry.registerObject(object);
  for (const contract of input.contracts ?? []) registry.registerContract(contract);
  for (const manifest of builtInAppPackages()) registry.registerPackage(manifest);
  for (const group of builtInAppActionGroups()) registry.registerActions(group.appId, group.actions);
  return registry;
}

function sharedAtomDefinitions(atomTypes: AtomTypeDefinition[]): SharedAtomDefinitionRef[] {
  const labels: Record<string, string> = {
    bill: "账单原子",
    event: "事件原子",
    journal: "日记原子"
  };
  const descriptions: Record<string, string> = {
    bill: "共享财务事实原子，可被钱包、财务、生活成本、人物、项目等契约引用。",
    event: "共享活动事实原子，可被人物、项目、日记、时间线等契约引用。",
    journal: "共享日记事实原子。"
  };
  const seen = new Set<string>();
  const definitions = atomTypes.map((atom) => {
    const id = normalizeId(atom.type);
    seen.add(id);
    return {
      id,
      type: atom.type,
      label: labels[id] ?? atom.type,
      description: descriptions[id] ?? `${atom.type} atom definition.`
    };
  });
  for (const fallback of ["bill", "event"]) {
    if (!seen.has(fallback)) {
      definitions.push({
        id: fallback,
        type: fallback,
        label: labels[fallback],
        description: descriptions[fallback]
      });
    }
  }
  return definitions;
}

function sharedObjectDefinitions(objectTypes: ObjectTypeDefinition[]): SharedObjectDefinitionRef[] {
  const labels: Record<string, string> = {
    wallet: "钱包对象",
    person: "人物对象",
    project: "项目对象",
    task: "任务对象"
  };
  const descriptions: Record<string, string> = {
    wallet: "由 supertag=钱包 建立的钱包身份对象。",
    person: "人物身份对象，只消费链接到自己的原子。",
    project: "项目身份对象，只消费链接到自己的原子。",
    task: "任务身份对象。"
  };
  return objectTypes.map((object) => {
    const id = normalizeId(object.objectType);
    return {
      id,
      objectType: object.objectType,
      label: labels[id] ?? object.objectType,
      supertags: object.supertags,
      description: descriptions[id] ?? `${object.objectType} object definition.`
    };
  });
}

function builtInAppPackages(): AppPackageManifest[] {
  return [
    walletAppPackage,
    personAppPackage,
    projectAppPackage,
    taskAppPackage,
    eventsAppPackage,
    financeAppPackage,
    livingCostAppPackage,
    financeSuiteAppPackage
  ];
}

function normalizePackage(manifest: AppPackageManifest): AppPackageManifest {
  return {
    ...manifest,
    id: normalizeId(manifest.id),
    atomRefs: manifest.atomRefs.map(normalizeId),
    objectRefs: manifest.objectRefs.map(normalizeId),
    contracts: manifest.contracts.map(normalizeId),
    templates: manifest.templates.map(normalizeId),
    prismPresets: (manifest.prismPresets ?? []).map((preset) => ({
      ...preset,
      id: normalizeId(preset.id),
      appId: normalizeId(preset.appId)
    })),
    actions: (manifest.actions ?? []).map(normalizeId),
    scripts: (manifest.scripts ?? []).map((script) => ({ ...script, id: normalizeId(script.id) }))
  };
}

function normalizeAction(action: AppActionTemplate, appId: string): AppActionTemplate {
  return {
    ...action,
    id: normalizeId(action.id),
    appId,
    templateId: action.templateId
  };
}

function validatePackage(
  manifest: AppPackageManifest,
  atoms: Map<string, SharedAtomDefinitionRef>,
  objects: Map<string, SharedObjectDefinitionRef>,
  contracts: Map<string, LifeOSApplicationContractDefinition>,
  actions: AppActionTemplate[]
): string[] {
  const warnings: string[] = [];
  if (!manifest.id) warnings.push("App package id is required.");
  if (!manifest.title) warnings.push(`${manifest.id}: title is required.`);
  if (!manifest.description) warnings.push(`${manifest.id}: description is required.`);
  for (const atomRef of manifest.atomRefs) {
    if (!atoms.has(atomRef)) warnings.push(`${manifest.id}: missing shared atom definition ${atomRef}.`);
  }
  for (const objectRef of manifest.objectRefs) {
    if (!objects.has(objectRef)) warnings.push(`${manifest.id}: missing shared object definition ${objectRef}.`);
  }
  for (const contractId of manifest.contracts) {
    if (!contracts.has(contractId)) warnings.push(`${manifest.id}: missing application contract ${contractId}.`);
  }
  for (const templateId of manifest.templates) {
    if (!findTemplateForPackage(manifest, templateId, contracts)) warnings.push(`${manifest.id}: missing template ${templateId}.`);
  }
  for (const binding of manifest.consumes) {
    if (binding.atomRef && !atoms.has(normalizeId(binding.atomRef))) warnings.push(`${manifest.id}: consume references missing atom ${binding.atomRef}.`);
    if (binding.objectRef && !objects.has(normalizeId(binding.objectRef))) warnings.push(`${manifest.id}: consume references missing object ${binding.objectRef}.`);
    if (!binding.description) warnings.push(`${manifest.id}: consume binding needs description.`);
  }
  for (const script of manifest.scripts ?? []) {
    if (!script.id) warnings.push(`${manifest.id}: script id is required.`);
    if (!script.path) warnings.push(`${manifest.id}: script ${script.id} path is required.`);
    if (!script.description) warnings.push(`${manifest.id}: script ${script.id} needs description.`);
  }
  const presetIds = new Set<string>();
  for (const preset of manifest.prismPresets ?? []) {
    if (presetIds.has(preset.id)) warnings.push(`${manifest.id}: duplicate Prism preset ${preset.id}.`);
    presetIds.add(preset.id);
    warnings.push(...validatePrismPreset(preset, manifest.id).map((warning) => `${manifest.id}: ${warning}`));
  }
  warnings.push(...validateAppActionCatalog(manifest, contracts, actions));
  for (const issue of packageSemanticPreflightIssues(manifest, contracts)) {
    warnings.push(`${manifest.id}: semantic preflight ${issue.severity}: ${issue.conflict.message}`);
  }
  return warnings;
}

function packageSemanticPreflightIssues(
  manifest: AppPackageManifest,
  contracts: Map<string, LifeOSApplicationContractDefinition>
): AppPackageSemanticPreflightIssue[] {
  if (!manifest.semanticDefinitions) return [];
  const result = preflightSemanticDefinitions([...contracts.values()], {
    id: manifest.id,
    label: manifest.title,
    namespace: manifest.id,
    semanticDefinitions: manifest.semanticDefinitions
  });
  return result.issues.map((issue) => ({
    ...issue,
    packageId: manifest.id
  }));
}

function validateAppActionCatalog(
  manifest: AppPackageManifest,
  contracts: Map<string, LifeOSApplicationContractDefinition>,
  actions: AppActionTemplate[]
): string[] {
  const warnings: string[] = [];
  const declared = new Set((manifest.actions ?? []).map(normalizeId));
  for (const actionId of manifest.actions ?? []) {
    if (!isStableActionId(actionId)) warnings.push(`${manifest.id}: action id ${actionId} must use lowercase dot notation.`);
  }
  for (const actionId of unresolvedActionIds(manifest, actions)) warnings.push(`${manifest.id}: declared action ${actionId} has no registered action definition.`);
  for (const action of actions) {
    if (declared.size > 0 && !declared.has(action.id)) {
      warnings.push(`${manifest.id}: registered action ${action.id} is not declared in manifest.actions.`);
    }
    warnings.push(...validateActionDefinition(manifest.id, action));
    if (action.templateId && !findTemplateForPackage(manifest, action.templateId, contracts)) {
      warnings.push(`${manifest.id}: action ${action.id} references missing template ${action.templateId}.`);
    }
    for (const endpoint of action.outputs ?? []) {
      if (!endpointReferenceExists(manifest, endpoint, contracts)) {
        warnings.push(`${manifest.id}: action ${action.id} output ${endpoint.kind}:${endpoint.id} is not registered in the app package.`);
      }
    }
  }
  return warnings;
}

function unresolvedActionIds(manifest: AppPackageManifest, actions: AppActionTemplate[]): string[] {
  return (manifest.actions ?? []).filter((actionId) => !actions.some((action) => action.id === normalizeId(actionId)));
}

function validateActionDefinition(appId: string, action: AppActionTemplate): string[] {
  const warnings: string[] = [];
  if (!isStableActionId(action.id)) warnings.push(`${appId}: action ${action.id} must use lowercase dot notation.`);
  if (!["object", "record", "view", "developer"].includes(String(action.category ?? ""))) warnings.push(`${appId}: action ${action.id} category is invalid.`);
  if (!["simple", "advanced", "developer"].includes(String(action.mode ?? ""))) warnings.push(`${appId}: action ${action.id} mode is invalid.`);
  if (action.target && !["editor", "new-note", "clipboard"].includes(String(action.target))) warnings.push(`${appId}: action ${action.id} target is invalid.`);
  if (!action.label) warnings.push(`${appId}: action ${action.id} label is required.`);
  if (!action.description) warnings.push(`${appId}: action ${action.id} description is required.`);
  if (!Array.isArray(action.fields)) warnings.push(`${appId}: action ${action.id} fields must be an array.`);
  if (typeof action.render !== "function") warnings.push(`${appId}: action ${action.id} render function is required.`);
  return warnings;
}

function endpointReferenceExists(
  manifest: AppPackageManifest,
  endpoint: { kind: "atom" | "object" | "extension" | "resource" | "template" | "view" | "preset"; id: string },
  contracts: Map<string, LifeOSApplicationContractDefinition>
): boolean {
  const normalized = normalizeId(endpoint.id);
  if (endpoint.kind === "atom") return manifest.atomRefs.some((item) => normalizeId(item) === normalized);
  if (endpoint.kind === "object") return manifest.objectRefs.some((item) => normalizeId(item) === normalized);
  if (endpoint.kind === "resource") return manifest.resources.some((item) => normalizeId(item) === normalized);
  if (endpoint.kind === "view") return manifest.views.some((item) => normalizeId(item) === normalized);
  if (endpoint.kind === "template") return Boolean(findTemplateForPackage(manifest, normalized, contracts));
  if (endpoint.kind === "preset") return (manifest.prismPresets ?? []).some((preset) => normalizeId(preset.id) === normalized);
  if (endpoint.kind === "extension") return manifest.consumes.some((binding) => normalizeId(binding.extensionRef ?? "") === normalized);
  return false;
}

function findTemplateForPackage(
  manifest: AppPackageManifest,
  localId: string,
  contracts: Map<string, LifeOSApplicationContractDefinition>
): { contract: LifeOSApplicationContractDefinition; template: ContractTemplateSpec } | null {
  const normalizedLocalId = normalizeId(localId);
  for (const contractId of manifest.contracts) {
    const contract = contracts.get(normalizeId(contractId));
    if (!contract) continue;
    for (const template of contract.templates) {
      if (normalizeId(template.id) === normalizedLocalId || normalizeId(`${contract.id}:${template.id}`) === normalizedLocalId) {
        return { contract, template };
      }
    }
  }
  return null;
}

function consumeTargetId(binding: AppConsumeBinding): string | null {
  if (binding.atomRef) return `atom:${normalizeId(binding.atomRef)}`;
  if (binding.objectRef) return `object:${normalizeId(binding.objectRef)}`;
  if (binding.resourceRef) return `resource:${normalizeId(binding.resourceRef)}`;
  if (binding.extensionRef) return `contract:${normalizeId(binding.extensionRef)}`;
  return null;
}

function normalizeId(id: string): string {
  return String(id ?? "").trim().toLowerCase();
}

function isStableActionId(id: string): boolean {
  const value = String(id ?? "").trim();
  return value === value.toLowerCase() && /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/.test(value);
}
