import type { LifeOSConsumers } from "./consumer/consumers";
import type {
  AppContractQueryPlan,
  AppPackageDiagnosticsSnapshot,
  AppPackageGraph,
  AppPackageManifest,
  AppPackageTemplateRef
} from "./apps/app-registry";
import type {
  ContractDiagnosticsSnapshot,
  ContractResourceStatus,
  ContractTemplateSpec,
  LifeOSApplicationContractDefinition
} from "./contracts/application-contracts";
import type { ContractDefinition } from "./contracts/contract-registry";
import type { LifeOSRuntime } from "./core/LifeOSRuntime";
import type { IndexStore } from "./index/index-store";
import type { ProjectionDefinition } from "./projection/projection-engine";
import type { AtomTypeDefinition, ObjectTypeDefinition } from "./parser/registries";
import type { DiagnosticsSnapshot } from "./types";
import type { LifeOSViewExtension, LifeOSViewExtensionOptions } from "./view/view-registry";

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
>;

export interface LifeOSExtensionAPI {
  readonly consumers: LifeOSConsumers;
  readonly store: ReadonlyIndexStore;
  readonly contracts: LifeOSApplicationContractAPI;
  readonly appPackages: LifeOSAppPackageAPI;
  registerAtomType(definition: AtomTypeDefinition): () => void;
  registerObjectType(definition: ObjectTypeDefinition): () => void;
  registerContract(definition: ContractDefinition): () => void;
  registerApplicationContract(definition: LifeOSApplicationContractDefinition): () => void;
  registerAppPackage(definition: AppPackageManifest): () => void;
  registerProjection(definition: ProjectionDefinition): () => void;
  registerView(name: string, renderer: LifeOSViewExtension, options?: LifeOSViewExtensionOptions): () => void;
  rebuildIndex(): Promise<void>;
  diagnostics(): Promise<DiagnosticsSnapshot>;
}

export interface LifeOSApplicationContractAPI {
  list(): LifeOSApplicationContractDefinition[];
  get(id: string): LifeOSApplicationContractDefinition | null;
  resources(id?: string): ContractResourceStatus[];
  diagnostics(id?: string): ContractDiagnosticsSnapshot;
  templates(id?: string): ContractTemplateSpec[];
  renderTemplate(templateId: string, params?: Record<string, unknown>): Promise<string>;
}

export interface LifeOSAppPackageAPI {
  list(): AppPackageManifest[];
  get(id: string): AppPackageManifest | null;
  templates(appId?: string): AppPackageTemplateRef[];
  diagnostics(id?: string): AppPackageDiagnosticsSnapshot;
  queryPlans(appId?: string): AppContractQueryPlan[];
  graph(appId?: string): AppPackageGraph;
}

export function createLifeOSExtensionAPI(runtime: LifeOSRuntime): LifeOSExtensionAPI {
  const ensureStarted = async () => {
    if (!runtime.status().started) await runtime.start();
  };
  const startedRuntime = () => {
    if (!runtime.status().started) {
      throw new Error("LifeOS runtime is not started yet. Call rebuildIndex() or wait for Obsidian layout ready.");
    }
    return runtime;
  };
  return {
    get consumers() {
      return startedRuntime().consumers;
    },
    get store() {
      return createReadonlyStore(startedRuntime().store);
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

function createAppPackageAPI(runtime: LifeOSRuntime): LifeOSAppPackageAPI {
  return {
    list: () => runtime.appPackages.list(),
    get: (id) => runtime.appPackages.get(id),
    templates: (appId) => runtime.appPackages.templates(appId),
    diagnostics: (id) => runtime.appPackages.diagnostics(id),
    queryPlans: (appId) => runtime.appPackages.queryPlans(appId),
    graph: (appId) => runtime.appPackages.graph(appId)
  };
}

function createContractAPI(runtime: LifeOSRuntime): LifeOSApplicationContractAPI {
  return {
    list: () => runtime.applicationContracts.list(),
    get: (id) => runtime.applicationContracts.get(id),
    resources: (id) => runtime.applicationContracts.resources(id),
    diagnostics: (id) => runtime.applicationContracts.diagnostics(id),
    templates: (id) => runtime.applicationContracts.templates(id),
    renderTemplate: (templateId, params) => runtime.applicationContracts.renderTemplate(templateId, params)
  };
}

function createReadonlyStore(store: IndexStore): ReadonlyIndexStore {
  return {
    getMeta: (key) => store.getMeta(key),
    listSourceFiles: () => store.listSourceFiles(),
    getSourceFile: (path) => store.getSourceFile(path),
    queryObjects: (query) => store.queryObjects(query),
    queryAtoms: (query) => store.queryAtoms(query),
    queryLinks: (query) => store.queryLinks(query),
    queryTags: (query) => store.queryTags(query),
    queryExtensions: (query) => store.queryExtensions(query),
    queryProjections: (query) => store.queryProjections(query),
    stats: () => store.stats()
  };
}
