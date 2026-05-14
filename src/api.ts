import type { LifeOSConsumers } from "./consumer/consumers";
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
  registerAtomType(definition: AtomTypeDefinition): () => void;
  registerObjectType(definition: ObjectTypeDefinition): () => void;
  registerContract(definition: ContractDefinition): () => void;
  registerProjection(definition: ProjectionDefinition): () => void;
  registerView(name: string, renderer: LifeOSViewExtension, options?: LifeOSViewExtensionOptions): () => void;
  rebuildIndex(): Promise<void>;
  diagnostics(): Promise<DiagnosticsSnapshot>;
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
    registerAtomType: (definition) => runtime.registerAtomType(definition),
    registerObjectType: (definition) => runtime.registerObjectType(definition),
    registerContract: (definition) => runtime.registerContract(definition),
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
