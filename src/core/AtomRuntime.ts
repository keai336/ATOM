import type { App } from "obsidian";
import { createDefaultAppPackageRegistry } from "../apps/app-registry";
import { LifeOSConsumers } from "../consumer/consumers";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../constants";
import { createDefaultApplicationContractRegistry, type ContractOwnedProjectionMaintenance, type LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import { createDefaultContractRegistry } from "../contracts/builtin-contracts";
import type { ContractDefinition, ContractRegistryChange } from "../contracts/contract-registry";
import { RuntimeTraceBuffer } from "../debug/runtime-trace";
import { diagnosticsSnapshot } from "../diagnostics";
import type { IndexStore } from "../index/index-store";
import { CachedIndexStore } from "../index/cached-index-store";
import { INDEX_SNAPSHOT_MANIFEST_PATH, IndexSnapshotService, snapshotAdapterFromDataAdapter, type IndexSnapshotDiagnostics } from "../index/index-snapshot";
import { SourceIndexer, type IndexerQueueState, type IndexStatusListener } from "../index/source-indexer";
import { MarkdownParserRuntime } from "../parser/markdown-parser";
import { createDefaultAtomRegistry, createDefaultObjectRegistry, type AtomTypeDefinition, type ObjectTypeDefinition } from "../parser/registries";
import { createObjectRegistryFromSemanticDefinitions } from "../parser/semantic-object-registry";
import { createIndexStore } from "../index/store-factory";
import { createDefaultProjectionRegistry } from "../projection/builtin-projections";
import { ProjectionEngine, projectionRegistryFingerprint, type ProjectionDefinition, type ProjectionOwnedFieldDefinition, type ProjectionRegistry } from "../projection/projection-engine";
import { DirtySourceTracker, type DirtySourceSelectionOptions } from "./runtime/DirtySourceTracker";
import { IndexSnapshotManager } from "./runtime/IndexSnapshotManager";
import { RuntimeStatusNotifier } from "./runtime/RuntimeStatusNotifier";
import { VaultEventController } from "./runtime/VaultEventController";
import { ObsidianSourceAdapter } from "../source/ObsidianSourceAdapter";
import type { SourceAdapter, SourceFileInfo } from "../source/SourceAdapter";
import type { DiagnosticTraceEvent, DiagnosticsSnapshot, SourceFileRecord } from "../types";
import { AtomViewExtensionRegistry, type AtomViewExtension, type AtomViewExtensionOptions, ViewRegistry } from "../view/view-registry";
import { registerDefaultViews } from "../view/views";
import type { LifeOSSettings } from "../settings/types";
import { compareLegacyAndIndexed } from "../debug/legacy-compare";
import { elapsedMs, perfNow } from "../utils/time";

export interface RuntimeStatus {
  started: boolean;
  backend: "indexeddb" | "memory";
  queue: IndexerQueueState | null;
  dirtyFiles: number;
}

export type RuntimeStatusListener = (status: RuntimeStatus) => void;

export class AtomRuntime {
  private static readonly LAZY_BACKGROUND_FLUSH_MS = 5000;
  private static readonly STATUS_NOTIFY_THROTTLE_MS = 100;
  store!: IndexStore;
  storeBackend: "indexeddb" | "memory" = "memory";
  indexer!: SourceIndexer;
  projectionEngine!: ProjectionEngine;
  consumers!: LifeOSConsumers;
  views = new ViewRegistry();
  extensions = new AtomViewExtensionRegistry(this.views);
  source: SourceAdapter;
  private readonly contractRegistry = createDefaultContractRegistry();
  private readonly projectionRegistry: ProjectionRegistry = createDefaultProjectionRegistry();
  private readonly atomRegistry = createDefaultAtomRegistry();
  private readonly parserCompatObjectRegistry = createDefaultObjectRegistry();
  applicationContracts = createDefaultApplicationContractRegistry({
    atomTypes: this.atomRegistry.list(),
    objectTypes: this.parserCompatObjectRegistry.list(),
    projectionDefinitions: this.projectionRegistry.list()
  });
  private readonly objectRegistry = createObjectRegistryFromSemanticDefinitions(this.applicationContracts.semanticDefinitions());
  appPackages = createDefaultAppPackageRegistry({
    atomTypes: this.atomRegistry.list(),
    objectTypes: this.objectRegistry.list(),
    contracts: this.applicationContracts.list()
  });
  private started = false;
  private initialScanStarted = false;
  private unregisterContractChanges: (() => void) | null = null;
  private readonly contractChangeTasks = new Set<Promise<void>>();
  private readonly registryRebuildTasks = new Set<Promise<void>>();
  private readonly telemetry: Record<string, number | string | boolean> = {};
  private readonly trace = new RuntimeTraceBuffer(240);
  private queryGeneration = 0;
  private cachedStore!: CachedIndexStore;
  private startTask: Promise<void> | null = null;
  private readonly dirtySources = new DirtySourceTracker(AtomRuntime.LAZY_BACKGROUND_FLUSH_MS);
  private lazyFlushTask: Promise<void> | null = null;
  private projectionMaintenanceTimer: ReturnType<typeof setTimeout> | null = null;
  private projectionMaintenanceTask: Promise<void> | null = null;
  private snapshotManager: IndexSnapshotManager | null = null;
  private vaultEvents: VaultEventController | null = null;
  private unsubscribeIndexerStatus: (() => void) | null = null;
  private readonly statusNotifier = new RuntimeStatusNotifier<RuntimeStatus>(() => this.status(), AtomRuntime.STATUS_NOTIFY_THROTTLE_MS);

  constructor(
    private readonly app: App,
    private readonly settings: LifeOSSettings
  ) {
    this.source = new ObsidianSourceAdapter(app);
  }

  async start(): Promise<void> {
    if (this.started) return;
    if (this.startTask) return this.startTask;
    this.startTask = this.startOnce().finally(() => {
      this.startTask = null;
    });
    return this.startTask;
  }

  private async startOnce(): Promise<void> {
    const startedAt = perfNow();
    const created = await createIndexStore(this.settings.vaultIndexId);
    this.store = created.store;
    this.storeBackend = created.backend;
    this.cachedStore = new CachedIndexStore(this.store, () => this.queryGeneration);
    this.snapshotManager = new IndexSnapshotManager({
      service: new IndexSnapshotService(
        snapshotAdapterFromDataAdapter(this.app.vault?.adapter),
        this.settings.vaultIndexId,
        () => this.contractRegistry.fingerprint()
      ),
      getStore: () => this.store,
      listCurrentFiles: () => this.source.listMarkdownFiles(),
      telemetry: this.telemetry,
      trace: (entry) => this.recordTrace(entry)
    });
    this.vaultEvents = new VaultEventController({
      source: this.source,
      telemetry: this.telemetry,
      trace: (entry) => this.recordTrace(entry),
      clearDirtySourceFile: (path) => this.clearDirtySourceFile(path),
      markSourceDirty: (file, reason) => this.markSourceDirty(file, reason),
      deleteFileIndex: (path) => this.indexer.deleteFile(path),
      refreshDirtyProjections: (reason) => this.refreshDirtyProjections(reason),
      scheduleIndexSnapshotWrite: (reason) => this.scheduleIndexSnapshotWrite(reason),
      onDeleteError: (error) => console.error("atom delete index update failed", error)
    });
    this.consumers = new LifeOSConsumers(this.cachedStore, (namespace) => this.projectionFields(namespace));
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
      afterDrain: () => this.refreshDirtyProjections("indexer-drain"),
      trace: (entry) => this.recordTrace(entry),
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
    this.unsubscribeIndexerStatus = this.indexer.subscribe(() => this.notifyStatusListeners());
    const needsRebuild = await this.needsStartupRebuild();
    if (needsRebuild) {
      await this.rebuildAll();
    } else {
      await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
      await this.store.setMeta("parserVersion", PARSER_VERSION);
      await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
      await this.store.setMeta("storeBackend", this.storeBackend);
      await this.reconcileProjectionVersionsOnStartup();
      await this.refreshIndexSnapshotState();
      await this.recoverDirtySourcesFromStoredStats();
    }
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
    this.vaultEvents.start();
    this.unregisterContractChanges = this.contractRegistry.onChange((change) => {
      if (!this.started) return;
      const task = this.handleContractChange(change)
        .catch((error) => console.error("atom contract hot-swap failed", error))
        .finally(() => this.contractChangeTasks.delete(task));
      this.contractChangeTasks.add(task);
    });
    this.started = true;
    this.telemetry["runtime.startMs"] = elapsedMs(startedAt);
    this.telemetry["runtime.startedAt"] = Date.now();
    this.recordTrace({ scope: "runtime", event: "start", durationMs: elapsedMs(startedAt), details: { backend: this.storeBackend } });
    this.notifyStatusListeners({ immediate: true });
    this.scheduleProjectionMaintenance();
    if (this.settings.enableBackgroundIndex && !needsRebuild) {
      this.scheduleInitialScan();
    }
  }

  async stop(): Promise<void> {
    this.unsubscribeIndexerStatus?.();
    this.unsubscribeIndexerStatus = null;
    this.vaultEvents?.stop();
    this.vaultEvents = null;
    this.unregisterContractChanges?.();
    this.unregisterContractChanges = null;
    this.dirtySources.cancelLazyFlush();
    this.snapshotManager?.cancelScheduledWrite();
    this.clearProjectionMaintenanceTimer();
    this.clearStatusNotifyTimer();
    await Promise.allSettled([...this.contractChangeTasks, ...this.registryRebuildTasks]);
    if (this.lazyFlushTask) await this.lazyFlushTask.catch(() => undefined);
    if (this.projectionMaintenanceTask) await this.projectionMaintenanceTask.catch(() => undefined);
    await this.snapshotManager?.waitForPendingWrite();
    await this.store?.close();
    this.started = false;
    this.notifyStatusListeners();
  }

  status(): RuntimeStatus {
    return {
      started: this.started,
      backend: this.storeBackend,
      queue: this.indexer?.queueState() ?? null,
      dirtyFiles: this.dirtySources.size()
    };
  }

  projectionFields(namespace?: string): ProjectionOwnedFieldDefinition[] {
    return this.projectionRegistry.fields(namespace);
  }

  debugSnapshot(limit = 120): RuntimeDebugSnapshot {
    return {
      started: this.started,
      backend: this.storeBackend,
      queue: this.indexer?.queueState() ?? null,
      dirtyFiles: this.dirtySources.size(),
      dirtyPaths: this.dirtySources.paths(50),
      telemetry: { ...this.telemetry },
      trace: this.trace.snapshot(limit)
    };
  }

  recordExternalError(scope: string, event: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.telemetry[`error.${scope}.${event}`] = message;
    this.recordTrace({ scope, event, details: { message } });
  }

  subscribe(listener: IndexStatusListener): () => void {
    return this.indexer.subscribe(listener);
  }

  subscribeStatus(listener: RuntimeStatusListener): () => void {
    return this.statusNotifier.subscribe(listener);
  }

  async rebuildAll(): Promise<void> {
    const startedAt = perfNow();
    this.recordTrace({ scope: "runtime", event: "rebuildAll.start" });
    this.telemetry["index.rebuildRunning"] = true;
    await this.indexer.fullRebuild();
    await this.projectionEngine.rebuildAll();
    await this.store.setMeta("projectionFingerprint", projectionRegistryFingerprint(this.projectionRegistry));
    this.telemetry["index.rebuildScanMs"] = elapsedMs(startedAt);
    this.telemetry["index.rebuildMs"] = elapsedMs(startedAt);
    this.telemetry["index.rebuildRunning"] = false;
    this.telemetry["index.rebuildCompletedAt"] = Date.now();
    this.invalidateQueryCache("rebuild-all");
    await this.store.setMeta("storeBackend", this.storeBackend);
    this.scheduleIndexSnapshotWrite("rebuild-all");
    this.recordTrace({ scope: "runtime", event: "rebuildAll.end", durationMs: elapsedMs(startedAt) });
    this.notifyStatusListeners({ immediate: true });
  }

  async clearIndex(): Promise<void> {
    this.recordTrace({ scope: "runtime", event: "clearIndex" });
    await this.store.reset();
    this.invalidateQueryCache("clear");
    this.notifyStatusListeners({ immediate: true });
  }

  async reindexCurrentFile(): Promise<boolean> {
    const file = this.source.getCurrentFile();
    if (!file) return false;
    this.clearDirtySourceFile(file.path);
    this.recordTrace({ scope: "runtime", event: "reindexCurrentFile", path: file.path });
    const snapshot = await this.source.readFile(file.path);
    await this.indexer.reindexSnapshot(snapshot);
    await this.refreshDirtyProjections("reindex-current-file");
    this.scheduleIndexSnapshotWrite("reindex-current-file");
    this.notifyStatusListeners({ immediate: true });
    return true;
  }

  async exportIndexSnapshotManifest(reason = "manual"): Promise<boolean> {
    if (!this.started) await this.start();
    return this.snapshotManager?.exportManifest(reason) ?? false;
  }

  async ensureFresh(reason = "query", options: DirtySourceSelectionOptions = {}): Promise<void> {
    if (!this.started) await this.start();
    const paths = this.selectDirtySourcePaths(options);
    if (!paths.length) {
      if (this.lazyFlushTask) await this.lazyFlushTask;
      return;
    }
    await this.flushDirtySourceFiles(reason, paths);
  }

  private scheduleInitialScan(): void {
    if (this.initialScanStarted) return;
    this.initialScanStarted = true;
    window.setTimeout(() => {
      const startedAt = perfNow();
      this.telemetry["index.backgroundScanRunning"] = true;
      this.recordTrace({ scope: "runtime", event: "backgroundScan.start" });
      void this.indexer.scanVault()
        .then(async () => {
          this.telemetry["index.backgroundScanMs"] = elapsedMs(startedAt);
          this.telemetry["index.backgroundTotalMs"] = elapsedMs(startedAt);
          this.telemetry["index.backgroundScanCompletedAt"] = Date.now();
          this.scheduleIndexSnapshotWrite("background-scan");
          this.recordTrace({ scope: "runtime", event: "backgroundScan.end", durationMs: elapsedMs(startedAt) });
        })
        .catch((error) => {
          this.telemetry["index.backgroundScanError"] = String(error instanceof Error ? error.message : error);
          this.recordTrace({ scope: "runtime", event: "backgroundScan.error", details: { message: error instanceof Error ? error.message : String(error) } });
          console.error("atom background index failed", error);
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
      indexSnapshot: await this.indexSnapshotDiagnostics(),
      indexSnapshotComparison: this.snapshotManager?.latestComparison() ?? undefined,
      telemetry: { ...this.telemetry },
      debugTrace: this.trace.snapshot(80)
    });
  }

  async indexSnapshotDiagnostics(): Promise<IndexSnapshotDiagnostics> {
    if (!this.snapshotManager) {
      return {
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: false,
        compatible: false,
        reason: "runtime-not-started"
      };
    }
    return this.snapshotManager.diagnostics();
  }

  async compareLegacy() {
    return compareLegacyAndIndexed(this.store, this.consumers);
  }

  registerViewExtension(name: string, renderer: AtomViewExtension, options?: AtomViewExtensionOptions): () => void {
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
        .then(() => this.projectionEngine.rebuildNamespace(definition.namespace))
        .then(() => this.invalidateQueryCache(`projection:${definition.namespace}`));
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
    this.recordTrace({ scope: "runtime", event: `contract.${change.type}`, details: { namespace: change.namespace, affectedSourcePaths: affectedSourcePaths.length } });
    await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
    if (change.type === "register") {
      await this.indexer.reindexAllKnownFiles();
    } else {
      await this.indexer.reindexSourcePaths(affectedSourcePaths);
    }
    this.scheduleIndexSnapshotWrite(`contract:${change.type}`);
    this.invalidateQueryCache(`contract:${change.type}`);
  }

  private scheduleRegistryRebuild(): void {
    if (!this.started) return;
    this.recordTrace({ scope: "runtime", event: "registryRebuild.schedule" });
    const task = this.rebuildAll()
      .catch((error) => console.error("atom parser registry rebuild failed", error))
      .finally(() => this.registryRebuildTasks.delete(task));
    this.registryRebuildTasks.add(task);
  }

  private async needsStartupRebuild(): Promise<boolean> {
    const currentFingerprint = this.contractRegistry.fingerprint();
    const [schemaVersion, parserVersion, contractFingerprint, sourceFiles] = await Promise.all([
      this.store.getMeta<number>("schemaVersion"),
      this.store.getMeta<string>("parserVersion"),
      this.store.getMeta<string>("contractFingerprint"),
      this.store.listSourceFiles()
    ]);
    const hasIndexedFiles = sourceFiles.some((file) => file.status === "indexed");
    const metaMismatch = schemaVersion !== INDEX_SCHEMA_VERSION
      || parserVersion !== PARSER_VERSION
      || contractFingerprint !== currentFingerprint;
    const sourceRecordMismatch = sourceFiles.some((file) => file.status === "indexed" && (
      file.schemaVersion !== INDEX_SCHEMA_VERSION
        || file.parserVersion !== PARSER_VERSION
        || file.contractFingerprint !== currentFingerprint
    ));
    const needsRebuild = hasIndexedFiles && (metaMismatch || sourceRecordMismatch);
    this.telemetry["index.startupRebuildRequired"] = needsRebuild;
    this.recordTrace({ scope: "runtime", event: "startupRebuild.check", details: { needsRebuild, hasIndexedFiles, metaMismatch, sourceRecordMismatch } });
    if (needsRebuild) {
      this.telemetry["index.startupStoredSchemaVersion"] = schemaVersion ?? "missing";
      this.telemetry["index.startupStoredParserVersion"] = parserVersion ?? "missing";
    }
    return needsRebuild;
  }

  private async recoverDirtySourcesFromStoredStats(): Promise<void> {
    if (this.settings.enableBackgroundIndex) {
      this.recordTrace({ scope: "dirty", event: "startupRecover.skip", details: { reason: "background-index-enabled" } });
      return;
    }
    const startedAt = perfNow();
    const currentFingerprint = this.contractRegistry.fingerprint();
    const currentFiles = this.source.listMarkdownFiles();
    const currentByPath = new Map(currentFiles.map((file) => [file.path, file]));
    const storedFiles = await this.store.listSourceFiles();
    const storedByPath = new Map(storedFiles.map((file) => [file.path, file]));
    const hasIndexedFiles = storedFiles.some((file) => file.status === "indexed");
    await this.refreshIndexSnapshotState(currentFiles);
    if (!hasIndexedFiles) {
      if (this.snapshotManager?.latestDiagnostics()?.exists) {
        for (const file of currentFiles) this.markSourceDirty(file, "startup-snapshot-db-empty");
        this.telemetry["index.startupRecoveredDirtyFiles"] = currentFiles.length;
        this.telemetry["index.startupRecoveredDeletedFiles"] = 0;
        this.telemetry["index.startupRecoverMs"] = elapsedMs(startedAt);
        this.telemetry["index.startupRecoverReason"] = "db-empty-manifest-present";
        this.recordTrace({
          scope: "dirty",
          event: "startupRecover.end",
          durationMs: elapsedMs(startedAt),
          details: { recovered: currentFiles.length, deleted: 0, currentFiles: currentFiles.length, storedFiles: 0, reason: "db-empty-manifest-present" }
        });
        return;
      }
      this.recordTrace({ scope: "dirty", event: "startupRecover.skip", details: { reason: "no-indexed-files-no-snapshot" } });
      return;
    }

    let recovered = 0;
    let deleted = 0;
    for (const file of currentFiles) {
      const previous = storedByPath.get(file.path) ?? null;
      if (!previous || previous.status === "deleted" || sourceStatsChanged(previous, file, currentFingerprint)) {
        this.markSourceDirty(file, "startup-recover");
        recovered += 1;
      }
    }
    for (const previous of storedFiles) {
      if (previous.status !== "deleted" && !currentByPath.has(previous.path)) {
        await this.indexer.deleteFile(previous.path);
        deleted += 1;
      }
    }
    this.telemetry["index.startupRecoveredDirtyFiles"] = recovered;
    this.telemetry["index.startupRecoveredDeletedFiles"] = deleted;
    this.telemetry["index.startupRecoverMs"] = elapsedMs(startedAt);
    this.recordTrace({
      scope: "dirty",
      event: "startupRecover.end",
      durationMs: elapsedMs(startedAt),
      details: { recovered, deleted, currentFiles: currentFiles.length, storedFiles: storedFiles.length }
    });
  }

  private async reconcileProjectionVersionsOnStartup(): Promise<void> {
    const expected = projectionRegistryFingerprint(this.projectionRegistry);
    const current = await this.store.getMeta<string>("projectionFingerprint");
    if (current === expected) return;

    const startedAt = perfNow();
    const namespaces = this.projectionRegistry.list().map((definition) => definition.namespace);
    this.recordTrace({
      scope: "projection",
      event: "startupVersionRebuild.start",
      details: { previous: current ?? "missing", expected, namespaces: namespaces.join(",") }
    });
    for (const namespace of namespaces) {
      await this.projectionEngine.rebuildNamespace(namespace);
    }
    await this.store.setMeta("projectionFingerprint", expected);
    this.invalidateQueryCache("projection-version-startup-rebuild");
    this.telemetry["projection.startupVersionRebuildMs"] = elapsedMs(startedAt);
    this.telemetry["projection.startupVersionRebuildCount"] = namespaces.length;
    this.telemetry["projection.startupFingerprint"] = expected;
    this.recordTrace({
      scope: "projection",
      event: "startupVersionRebuild.end",
      durationMs: elapsedMs(startedAt),
      details: { namespaces: namespaces.join(",") }
    });
  }

  private async refreshDirtyProjections(reason: string): Promise<void> {
    const startedAt = perfNow();
    this.recordTrace({ scope: "projection", event: "dirtyRefresh.start", details: { reason } });
    const refreshed = await this.projectionEngine.recomputeDirty();
    this.telemetry["projection.fullRefreshMs"] = elapsedMs(startedAt);
    this.telemetry["projection.fullRefreshReason"] = reason;
    this.telemetry["projection.fullRefreshCount"] = refreshed;
    this.recordTrace({ scope: "projection", event: "dirtyRefresh.end", durationMs: elapsedMs(startedAt), details: { reason, refreshed } });
    if (refreshed > 0) {
      this.invalidateQueryCache(reason);
    }
  }

  private invalidateQueryCache(reason: string): void {
    this.queryGeneration += 1;
    this.cachedStore?.clear();
    this.telemetry["query.cacheGeneration"] = this.queryGeneration;
    this.telemetry["query.cacheInvalidatedAt"] = Date.now();
    this.telemetry["query.cacheInvalidationReason"] = reason;
    this.recordTrace({ scope: "query", event: "cache.invalidate", details: { reason, generation: this.queryGeneration } });
  }

  private scheduleProjectionMaintenance(): void {
    if (this.projectionMaintenanceTimer || this.projectionMaintenanceTask) return;
    this.projectionMaintenanceTimer = setTimeout(() => {
      this.projectionMaintenanceTimer = null;
      if (!this.started) return;
      if (this.projectionMaintenanceTask) return;
      this.projectionMaintenanceTask = this.runProjectionMaintenance()
        .catch((error) => {
          this.telemetry["projection.maintenanceError"] = String(error instanceof Error ? error.message : error);
          this.recordTrace({ scope: "projection", event: "maintenance.error", details: { message: error instanceof Error ? error.message : String(error) } });
        })
        .finally(() => {
          this.projectionMaintenanceTask = null;
        });
    }, 1500);
  }

  private clearProjectionMaintenanceTimer(): void {
    if (this.projectionMaintenanceTimer) {
      clearTimeout(this.projectionMaintenanceTimer);
      this.projectionMaintenanceTimer = null;
    }
  }

  private async runProjectionMaintenance(): Promise<void> {
    const tasks = this.applicationContracts.projectionMaintenance();
    if (!tasks.length) return;
    const startedAt = perfNow();
    let completed = 0;
    for (const task of tasks) {
      if (await this.projectionMaintenanceCurrent(task)) continue;
      const taskStartedAt = perfNow();
      this.recordTrace({
        scope: "projection",
        event: "maintenance.start",
        details: { task: task.id, ownerApp: task.ownerApp, namespaces: task.rebuildNamespaces.join(",") }
      });
      for (const namespace of task.rebuildNamespaces) {
        await this.projectionEngine.rebuildNamespace(namespace);
      }
      await this.store.setMeta(task.metaKey, task.version);
      completed += 1;
      this.recordTrace({
        scope: "projection",
        event: "maintenance.end",
        durationMs: elapsedMs(taskStartedAt),
        details: { task: task.id, ownerApp: task.ownerApp, namespaces: task.rebuildNamespaces.join(",") }
      });
    }
    if (!completed) return;
    this.invalidateQueryCache("projection-maintenance");
    this.telemetry["projection.maintenanceMs"] = elapsedMs(startedAt);
    this.telemetry["projection.maintenanceCompletedAt"] = Date.now();
    this.telemetry["projection.maintenanceTasks"] = completed;
  }

  private async projectionMaintenanceCurrent(task: ContractOwnedProjectionMaintenance): Promise<boolean> {
    const current = await this.store.getMeta<number>(task.metaKey);
    return current === task.version;
  }

  private markSourceDirty(file: SourceFileInfo, reason: string): void {
    const pending = this.dirtySources.mark(file, reason);
    this.telemetry["index.dirtyFiles"] = pending;
    this.telemetry["index.lastDirtyPath"] = file.path;
    this.telemetry["index.lastDirtyReason"] = reason;
    this.recordTrace({ scope: "dirty", event: "mark", path: file.path, details: { reason, pending } });
    if (this.settings.enableBackgroundIndex) {
      this.scheduleLazyFlush();
    }
    this.notifyStatusListeners();
  }

  private scheduleIndexSnapshotWrite(reason: string): void {
    this.snapshotManager?.scheduleWrite(reason);
  }

  private async refreshIndexSnapshotState(currentFiles = this.source.listMarkdownFiles()): Promise<void> {
    await this.snapshotManager?.refreshState(currentFiles);
  }

  private clearDirtySourceFile(path: string): void {
    this.telemetry["index.dirtyFiles"] = this.dirtySources.clear(path);
    this.notifyStatusListeners({ immediate: true });
  }

  private scheduleLazyFlush(): void {
    const scheduled = this.dirtySources.scheduleLazyFlush(() => {
      void this.flushDirtySourceFiles("lazy-background");
    });
    this.recordTrace({
      scope: "dirty",
      event: "flush.scheduled",
      details: scheduled
    });
  }

  private async flushDirtySourceFiles(reason: string, selectedPaths?: string[]): Promise<void> {
    if (selectedPaths?.length) {
      this.dirtySources.cancelLazyFlush();
      const entries = this.dirtySources.entriesFor(selectedPaths);
      if (!entries.length) return;
      const paths = entries.map((entry) => entry.file.path);
      const startedAt = perfNow();
      this.recordTrace({ scope: "dirty", event: "flush.start", details: { reason, files: paths.length, mode: "foreground" } });
      const liveFiles = this.dirtySources.resolveExisting(paths, this.source);
      for (const path of liveFiles.missingPaths) {
        await this.indexer.deleteFile(path);
      }
      for (const file of liveFiles.files) {
        const snapshot = await this.source.readFile(file.path);
        await this.indexer.reindexSnapshot(snapshot);
      }
      this.telemetry["index.dirtyFiles"] = this.dirtySources.clearMany(paths);
      this.notifyStatusListeners({ immediate: true });
      this.invalidateQueryCache(`dirty:${reason}`);
      this.telemetry["index.lazyFlushFiles"] = paths.length;
      this.telemetry["index.lazyFlushDeletedFiles"] = liveFiles.missingPaths.length;
      this.telemetry["index.lazyFlushMs"] = elapsedMs(startedAt);
      this.telemetry["index.lazyFlushReason"] = reason;
      this.telemetry["index.lazyFlushCompletedAt"] = Date.now();
      this.scheduleIndexSnapshotWrite(`dirty:${reason}`);
      this.recordTrace({ scope: "dirty", event: "flush.end", durationMs: elapsedMs(startedAt), details: { reason, files: paths.length, deleted: liveFiles.missingPaths.length, mode: "foreground" } });
      return;
    }
    if (this.lazyFlushTask) {
      await this.lazyFlushTask;
      return;
    }
    this.dirtySources.cancelLazyFlush();
    const entries = this.dirtySources.entries();
    if (!entries.length) return;
    const paths = entries.map((entry) => entry.file.path);
    const startedAt = perfNow();
    this.lazyFlushTask = (async () => {
      this.recordTrace({ scope: "dirty", event: "flush.start", details: { reason, files: paths.length } });
      await this.indexer.reindexSourcePaths(paths);
      this.telemetry["index.dirtyFiles"] = this.dirtySources.clearMany(paths);
      this.notifyStatusListeners({ immediate: true });
      this.invalidateQueryCache(`dirty:${reason}`);
      this.telemetry["index.lazyFlushFiles"] = paths.length;
      this.telemetry["index.lazyFlushMs"] = elapsedMs(startedAt);
      this.telemetry["index.lazyFlushReason"] = reason;
      this.telemetry["index.lazyFlushCompletedAt"] = Date.now();
      this.scheduleIndexSnapshotWrite(`dirty:${reason}`);
      this.recordTrace({ scope: "dirty", event: "flush.end", durationMs: elapsedMs(startedAt), details: { reason, files: paths.length } });
    })().finally(() => {
      this.lazyFlushTask = null;
      if (this.settings.enableBackgroundIndex && this.dirtySources.size() > 0) {
        this.scheduleLazyFlush();
      }
    });
    await this.lazyFlushTask;
  }

  private selectDirtySourcePaths(options: DirtySourceSelectionOptions): string[] {
    return this.dirtySources.selectPaths(options);
  }

  private async affectedContractSourcePaths(namespace: string): Promise<string[]> {
    const paths = new Set<string>();
    for (const extension of await this.store.queryExtensions({ namespace })) {
      const sourcePath = extension.sourcePath ?? extension.payload.sourcePath;
      if (typeof sourcePath === "string" && sourcePath.length > 0) paths.add(sourcePath);
    }
    return [...paths];
  }

  private recordTrace(entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }): void {
    const recorded = this.trace.record(entry);
    const countKey = `trace.${recorded.scope}.${recorded.event}.count`;
    this.telemetry[countKey] = Number(this.telemetry[countKey] ?? 0) + 1;
    if (recorded.durationMs !== undefined) {
      this.telemetry[`trace.${recorded.scope}.${recorded.event}.lastMs`] = recorded.durationMs;
    }
    if (this.settings.debugMode) {
      console.debug(`[atom:${recorded.scope}] ${recorded.event}`, recorded);
    }
  }

  private notifyStatusListeners(options: { immediate?: boolean } = {}): void {
    this.statusNotifier.notify(options);
  }

  private clearStatusNotifyTimer(): void {
    this.statusNotifier.clear();
  }
}

function sourceStatsChanged(record: SourceFileRecord, file: SourceFileInfo, currentFingerprint: string): boolean {
  return record.mtime !== file.stat.mtime
    || record.size !== file.stat.size
    || record.schemaVersion !== INDEX_SCHEMA_VERSION
    || record.parserVersion !== PARSER_VERSION
    || record.contractFingerprint !== currentFingerprint;
}

interface RuntimeDebugSnapshot {
  started: boolean;
  backend: "indexeddb" | "memory";
  queue: IndexerQueueState | null;
  dirtyFiles: number;
  dirtyPaths: string[];
  telemetry: Record<string, number | string | boolean>;
  trace: DiagnosticTraceEvent[];
}
