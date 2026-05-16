import type { App } from "obsidian";
import { createDefaultAppPackageRegistry } from "../apps/app-registry";
import { LifeOSConsumers } from "../consumer/consumers";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../constants";
import { createDefaultApplicationContractRegistry, type LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import { createDefaultContractRegistry } from "../contracts/builtin-contracts";
import type { ContractDefinition, ContractRegistryChange } from "../contracts/contract-registry";
import { diagnosticsSnapshot } from "../diagnostics";
import type { IndexStore } from "../index/index-store";
import { SourceIndexer, type IndexerQueueState, type IndexStatusListener } from "../index/source-indexer";
import { MarkdownParserRuntime } from "../parser/markdown-parser";
import { createDefaultAtomRegistry, createDefaultObjectRegistry, type AtomTypeDefinition, type ObjectTypeDefinition } from "../parser/registries";
import { createIndexStore } from "../index/store-factory";
import { createDefaultProjectionRegistry } from "../projection/builtin-projections";
import { ProjectionEngine, type ProjectionDefinition, type ProjectionRegistry } from "../projection/projection-engine";
import { ObsidianSourceAdapter } from "../source/ObsidianSourceAdapter";
import type { SourceAdapter, VaultEvent } from "../source/SourceAdapter";
import type { DiagnosticsSnapshot } from "../types";
import { LifeOSViewExtensionRegistry, type LifeOSViewExtension, type LifeOSViewExtensionOptions, ViewRegistry } from "../view/view-registry";
import { registerDefaultViews } from "../view/views";
import type { LifeOSSettings } from "../settings/types";
import { compareLegacyAndIndexed } from "../debug/legacy-compare";

export interface RuntimeStatus {
  started: boolean;
  backend: "indexeddb" | "memory";
  queue: IndexerQueueState | null;
}

export class LifeOSRuntime {
  store!: IndexStore;
  storeBackend: "indexeddb" | "memory" = "memory";
  indexer!: SourceIndexer;
  projectionEngine!: ProjectionEngine;
  consumers!: LifeOSConsumers;
  views = new ViewRegistry();
  extensions = new LifeOSViewExtensionRegistry(this.views);
  source: SourceAdapter;
  private readonly contractRegistry = createDefaultContractRegistry();
  private readonly projectionRegistry: ProjectionRegistry = createDefaultProjectionRegistry();
  private readonly atomRegistry = createDefaultAtomRegistry();
  private readonly objectRegistry = createDefaultObjectRegistry();
  applicationContracts = createDefaultApplicationContractRegistry({
    atomTypes: this.atomRegistry.list(),
    objectTypes: this.objectRegistry.list(),
    projectionDefinitions: this.projectionRegistry.list()
  });
  appPackages = createDefaultAppPackageRegistry({
    atomTypes: this.atomRegistry.list(),
    objectTypes: this.objectRegistry.list(),
    contracts: this.applicationContracts.list()
  });
  private started = false;
  private initialScanStarted = false;
  private unregisterVaultEvents: (() => void) | null = null;
  private unregisterContractChanges: (() => void) | null = null;
  private readonly contractChangeTasks = new Set<Promise<void>>();
  private readonly registryRebuildTasks = new Set<Promise<void>>();
  private readonly telemetry: Record<string, number | string | boolean> = {};

  constructor(
    private readonly app: App,
    private readonly settings: LifeOSSettings
  ) {
    this.source = new ObsidianSourceAdapter(app);
  }

  async start(): Promise<void> {
    if (this.started) return;
    const startedAt = perfNow();
    const created = await createIndexStore(this.settings.vaultIndexId);
    this.store = created.store;
    this.storeBackend = created.backend;
    await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.store.setMeta("parserVersion", PARSER_VERSION);
    await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
    await this.store.setMeta("storeBackend", this.storeBackend);
    this.consumers = new LifeOSConsumers(this.store);
    this.projectionEngine = new ProjectionEngine(this.store, this.projectionRegistry);
    this.indexer = new SourceIndexer({
      source: this.source,
      store: this.store,
      parser: new MarkdownParserRuntime({
        atomRegistry: this.atomRegistry,
        objectRegistry: this.objectRegistry
      }),
      contracts: this.contractRegistry,
      batchSize: this.settings.maxIndexBatchSize,
      afterDrain: () => this.projectionEngine.rebuildAll(),
      getDiagnosticsBase: () => ({
        schemaVersion: INDEX_SCHEMA_VERSION,
        parserVersion: PARSER_VERSION,
        contractFingerprint: this.contractRegistry.fingerprint(),
        sourceFiles: 0,
        atoms: 0,
        objects: 0,
        extensions: 0,
        projections: 0,
        dirtyProjections: 0,
        storeBackend: this.storeBackend
      })
    });
    registerDefaultViews(this.views, () => this.diagnostics(), {
      rebuild: () => this.rebuildAll(),
      clear: () => this.clearIndex(),
      contracts: () => this.applicationContracts,
      inventory: () => ({
        atoms: this.atomRegistry.list(),
        objects: this.objectRegistry.list(),
        projections: this.projectionRegistry.list(),
        appPackages: this.appPackages,
        views: this.applicationContracts.list().flatMap((contract) => contract.views.map((view) => ({
          id: view.viewType,
          owner: view.owner ?? "contract",
          contractId: contract.id,
          label: view.label,
          description: view.description
        })))
      })
    });
    this.unregisterVaultEvents = this.source.onVaultEvent((event) => this.handleVaultEvent(event));
    this.unregisterContractChanges = this.contractRegistry.onChange((change) => {
      if (!this.started) return;
      const task = this.handleContractChange(change)
        .catch((error) => console.error("LifeOS contract hot-swap failed", error))
        .finally(() => this.contractChangeTasks.delete(task));
      this.contractChangeTasks.add(task);
    });
    this.started = true;
    this.telemetry["runtime.startMs"] = elapsedMs(startedAt);
    this.telemetry["runtime.startedAt"] = Date.now();
    if (this.settings.enableBackgroundIndex) {
      this.scheduleInitialScan();
    }
  }

  async stop(): Promise<void> {
    this.unregisterVaultEvents?.();
    this.unregisterVaultEvents = null;
    this.unregisterContractChanges?.();
    this.unregisterContractChanges = null;
    await Promise.allSettled([...this.contractChangeTasks, ...this.registryRebuildTasks]);
    await this.store?.close();
    this.started = false;
  }

  status(): RuntimeStatus {
    return {
      started: this.started,
      backend: this.storeBackend,
      queue: this.indexer?.queueState() ?? null
    };
  }

  subscribe(listener: IndexStatusListener): () => void {
    return this.indexer.subscribe(listener);
  }

  async rebuildAll(): Promise<void> {
    const startedAt = perfNow();
    this.telemetry["index.rebuildRunning"] = true;
    await this.indexer.fullRebuild();
    this.telemetry["index.rebuildScanMs"] = elapsedMs(startedAt);
    const projectionStartedAt = perfNow();
    await this.projectionEngine.rebuildAll();
    this.telemetry["index.rebuildProjectionMs"] = elapsedMs(projectionStartedAt);
    this.telemetry["index.rebuildMs"] = elapsedMs(startedAt);
    this.telemetry["index.rebuildRunning"] = false;
    this.telemetry["index.rebuildCompletedAt"] = Date.now();
  }

  async clearIndex(): Promise<void> {
    await this.store.reset();
  }

  async reindexCurrentFile(): Promise<boolean> {
    const file = this.source.getCurrentFile();
    if (!file) return false;
    const snapshot = await this.source.readFile(file.path);
    await this.indexer.reindexSnapshot(snapshot);
    await this.projectionEngine.rebuildAll();
    return true;
  }

  private scheduleInitialScan(): void {
    if (this.initialScanStarted) return;
    this.initialScanStarted = true;
    window.setTimeout(() => {
      const startedAt = perfNow();
      this.telemetry["index.backgroundScanRunning"] = true;
      void this.indexer.scanVault()
        .then(async () => {
          this.telemetry["index.backgroundScanMs"] = elapsedMs(startedAt);
          const projectionStartedAt = perfNow();
          await this.projectionEngine.rebuildAll();
          this.telemetry["index.backgroundProjectionMs"] = elapsedMs(projectionStartedAt);
          this.telemetry["index.backgroundTotalMs"] = elapsedMs(startedAt);
          this.telemetry["index.backgroundScanCompletedAt"] = Date.now();
        })
        .catch((error) => {
          this.telemetry["index.backgroundScanError"] = String(error instanceof Error ? error.message : error);
          console.error("LifeOS background index failed", error);
        })
        .finally(() => {
          this.telemetry["index.backgroundScanRunning"] = false;
        });
    }, 0);
  }

  async diagnostics(): Promise<DiagnosticsSnapshot> {
    const queue = this.indexer.queueState();
    return diagnosticsSnapshot(this.store, {
      queuePending: queue.pending,
      queueCompleted: queue.completed,
      queueRunning: queue.running,
      queuePaused: queue.paused,
      queueFailed: queue.failed,
      lastIndexDuration: queue.lastIndexDuration,
      errors: queue.errors,
      warnings: queue.warnings,
      contractFingerprint: this.contractRegistry.fingerprint(),
      applicationContracts: this.applicationContracts.diagnostics(),
      applicationPackages: this.appPackages.diagnostics(),
      storeBackend: this.storeBackend,
      telemetry: { ...this.telemetry }
    });
  }

  async compareLegacy() {
    return compareLegacyAndIndexed(this.store, this.consumers);
  }

  registerViewExtension(name: string, renderer: LifeOSViewExtension, options?: LifeOSViewExtensionOptions): () => void {
    return this.extensions.register(name, renderer, options);
  }

  registerAtomType(definition: AtomTypeDefinition): () => void {
    this.atomRegistry.register(definition);
    this.scheduleRegistryRebuild();
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.atomRegistry.unregister(definition.type);
      this.scheduleRegistryRebuild();
    };
  }

  registerObjectType(definition: ObjectTypeDefinition): () => void {
    this.objectRegistry.register(definition);
    this.scheduleRegistryRebuild();
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.objectRegistry.unregister(definition.objectType);
      this.scheduleRegistryRebuild();
    };
  }

  registerProjection(definition: ProjectionDefinition): () => void {
    this.projectionRegistry.register(definition);
    if (this.started) {
      void this.store.markProjectionDirty({ namespace: definition.namespace })
        .then(() => this.projectionEngine.rebuildNamespace(definition.namespace));
    }
    return () => {
      this.projectionRegistry.unregister(definition.namespace);
    };
  }

  registerContract(definition: ContractDefinition): () => void {
    this.contractRegistry.register(definition);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.contractRegistry.unregister(definition.namespace);
    };
  }

  registerApplicationContract(definition: LifeOSApplicationContractDefinition): () => void {
    const unregisterContract = this.applicationContracts.register(definition);
    this.appPackages.registerContract(definition);
    return unregisterContract;
  }

  private async handleContractChange(change: ContractRegistryChange): Promise<void> {
    const affectedSourcePaths = change.type === "unregister"
      ? await this.affectedContractSourcePaths(change.namespace)
      : [];
    await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
    if (change.type === "register") {
      await this.indexer.reindexAllKnownFiles();
      await this.store.markProjectionDirty({});
    } else {
      await this.indexer.reindexSourcePaths(affectedSourcePaths);
      if (affectedSourcePaths.length > 0) {
        await this.store.markProjectionDirty({ dependencies: affectedSourcePaths });
      }
    }
    await this.projectionEngine.rebuildAll();
  }

  private scheduleRegistryRebuild(): void {
    if (!this.started) return;
    const task = this.rebuildAll()
      .catch((error) => console.error("LifeOS parser registry rebuild failed", error))
      .finally(() => this.registryRebuildTasks.delete(task));
    this.registryRebuildTasks.add(task);
  }

  private async affectedContractSourcePaths(namespace: string): Promise<string[]> {
    const paths = new Set<string>();
    for (const extension of await this.store.queryExtensions({ namespace })) {
      const sourcePath = extension.payload.sourcePath;
      if (typeof sourcePath === "string" && sourcePath.length > 0) paths.add(sourcePath);
    }
    return [...paths];
  }

  private handleVaultEvent(event: VaultEvent): void {
    if (event.type === "delete") {
      void this.indexer.deleteFile(event.file.path);
      return;
    }
    if (event.type === "rename") {
      void this.indexer.deleteFile(event.oldPath);
      if (this.settings.enableBackgroundIndex) this.indexer.enqueueFile(event.file);
      return;
    }
    if (this.settings.enableBackgroundIndex) this.indexer.enqueueFile(event.file);
  }
}

function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}
