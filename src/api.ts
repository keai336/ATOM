import type { LifeOSConsumers } from "./consumer/consumers";
import type {
  AppContractQueryPlan,
  AppPackageDiagnosticsSnapshot,
  AppPackageGraph,
  AppPackageManifest,
  AppPackageTemplateRef
} from "./apps/app-registry";
import type { AppActionTemplate } from "./apps/app-action-helpers";
import type { PrismPresetV1 } from "./prism/prism-presets";
import type {
  ContractDiagnosticsSnapshot,
  ContractResourceStatus,
  ContractTemplateSpec,
  LifeOSApplicationContractDefinition
} from "./contracts/application-contracts";
import type { ContractDefinition } from "./contracts/contract-registry";
import type { AtomRuntime } from "./core/AtomRuntime";
import type { IndexStore } from "./index/index-store";
import type { ProjectionDefinition } from "./projection/projection-engine";
import {
  projectionRecordWithOwnedPayloadForNamespace,
  projectionRecordWithReadablePayload,
  type ProjectionPayloadFieldResolver
} from "./projection/projection-payload";
import type { AtomTypeDefinition, ObjectTypeDefinition } from "./parser/registries";
import type { DiagnosticsSnapshot, ProjectionQuery, ProjectionRecord } from "./types";
import type { AtomViewExtension, AtomViewExtensionOptions } from "./view/view-registry";

export type ReadonlyIndexStore = Pick<IndexStore,
  | "getMeta"
  | "listSourceFiles"
  | "getSourceFile"
  | "queryObjects"
  | "queryAtoms"
  | "queryLinks"
  | "queryTags"
  | "queryExtensions"
  | "queryProjections"
  | "stats"
> & {
  queryOwnedProjections(query?: ProjectionQuery): Promise<ProjectionRecord[]>;
};

export interface AtomExtensionAPI {
  readonly consumers: LifeOSConsumers;
  readonly store: ReadonlyIndexStore;
  readonly contracts: AtomApplicationContractAPI;
  readonly appPackages: AtomAppPackageAPI;
  registerAtomType(definition: AtomTypeDefinition): () => void;
  registerObjectType(definition: ObjectTypeDefinition): () => void;
  registerContract(definition: ContractDefinition): () => void;
  registerApplicationContract(definition: LifeOSApplicationContractDefinition): () => void;
  registerAppPackage(definition: AppPackageManifest): () => void;
  registerAppActions(appId: string, actions: AppActionTemplate[]): () => void;
  registerProjection(definition: ProjectionDefinition): () => void;
  registerView(name: string, renderer: AtomViewExtension, options?: AtomViewExtensionOptions): () => void;
  rebuildIndex(): Promise<void>;
  diagnostics(): Promise<DiagnosticsSnapshot>;
}

export interface AtomApplicationContractAPI {
  list(): LifeOSApplicationContractDefinition[];
  get(id: string): LifeOSApplicationContractDefinition | null;
  resources(id?: string): ContractResourceStatus[];
  diagnostics(id?: string): ContractDiagnosticsSnapshot;
  templates(id?: string): ContractTemplateSpec[];
  renderTemplate(templateId: string, params?: Record<string, unknown>): Promise<string>;
}

export interface AtomAppPackageAPI {
  list(): AppPackageManifest[];
  get(id: string): AppPackageManifest | null;
  templates(appId?: string): AppPackageTemplateRef[];
  actions(appId?: string): AppActionTemplate[];
  findAction(id: string): AppActionTemplate | null;
  presets(appId?: string): PrismPresetV1[];
  findPreset(id: string): PrismPresetV1 | null;
  diagnostics(id?: string): AppPackageDiagnosticsSnapshot;
  queryPlans(appId?: string): AppContractQueryPlan[];
  graph(appId?: string): AppPackageGraph;
}

export function createAtomExtensionAPI(runtime: AtomRuntime): AtomExtensionAPI {
  const ensureStarted = async () => {
    if (!runtime.status().started) await runtime.start();
  };
  const startedRuntime = () => {
    if (!runtime.status().started) {
      throw new Error("Atom runtime is not started yet. Call rebuildIndex() or wait for Obsidian layout ready.");
    }
    return runtime;
  };
  return {
    get consumers() {
      return startedRuntime().consumers;
    },
    get store() {
      return createReadonlyStore(startedRuntime().store, (namespace) => startedRuntime().projectionFields(namespace));
    },
    get contracts() {
      return createContractAPI(runtime);
    },
    get appPackages() {
      return createAppPackageAPI(runtime);
    },
    registerAtomType: (definition) => runtime.registerAtomType(definition),
    registerObjectType: (definition) => runtime.registerObjectType(definition),
    registerContract: (definition) => runtime.registerContract(definition),
    registerApplicationContract: (definition) => runtime.registerApplicationContract(definition),
    registerAppPackage: (definition) => runtime.appPackages.registerPackage(definition),
    registerAppActions: (appId, actions) => runtime.appPackages.registerActions(appId, actions),
    registerProjection: (definition) => runtime.registerProjection(definition),
    registerView: (name, renderer, options) => runtime.registerViewExtension(name, renderer, options),
    rebuildIndex: async () => {
      await ensureStarted();
      await runtime.rebuildAll();
    },
    diagnostics: async () => {
      await ensureStarted();
      return runtime.diagnostics();
    }
  };
}

function createAppPackageAPI(runtime: AtomRuntime): AtomAppPackageAPI {
  return {
    list: () => runtime.appPackages.list(),
    get: (id) => runtime.appPackages.get(id),
    templates: (appId) => runtime.appPackages.templates(appId),
    actions: (appId) => runtime.appPackages.actions(appId),
    findAction: (id) => runtime.appPackages.findAction(id),
    presets: (appId) => runtime.appPackages.presets(appId),
    findPreset: (id) => runtime.appPackages.findPreset(id),
    diagnostics: (id) => runtime.appPackages.diagnostics(id),
    queryPlans: (appId) => runtime.appPackages.queryPlans(appId),
    graph: (appId) => runtime.appPackages.graph(appId)
  };
}

function createContractAPI(runtime: AtomRuntime): AtomApplicationContractAPI {
  return {
    list: () => runtime.applicationContracts.list(),
    get: (id) => runtime.applicationContracts.get(id),
    resources: (id) => runtime.applicationContracts.resources(id),
    diagnostics: (id) => runtime.applicationContracts.diagnostics(id),
    templates: (id) => runtime.applicationContracts.templates(id),
    renderTemplate: (templateId, params) => runtime.applicationContracts.renderTemplate(templateId, params)
  };
}

function createReadonlyStore(
  store: IndexStore,
  projectionFields: ProjectionPayloadFieldResolver = () => []
): ReadonlyIndexStore {
  return {
    getMeta: (key) => store.getMeta(key),
    listSourceFiles: () => store.listSourceFiles(),
    getSourceFile: (path) => store.getSourceFile(path),
    queryObjects: (query) => store.queryObjects(query),
    queryAtoms: (query) => store.queryAtoms(query),
    queryLinks: (query) => store.queryLinks(query),
    queryTags: (query) => store.queryTags(query),
    queryExtensions: (query) => store.queryExtensions(query),
    queryProjections: async (query) => (await store.queryProjections(query)).map(projectionRecordWithReadablePayload),
    queryOwnedProjections: async (query) => (await store.queryProjections(query))
      .map((projection) => projectionRecordWithOwnedPayloadForNamespace(projection, projectionFields)),
    stats: () => store.stats()
  };
}
