import type { App } from "obsidian";
import { createDefaultAppPackageRegistry } from "../apps/app-registry";
import { LifeOSConsumers } from "../consumer/consumers";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../constants";
import { createDefaultApplicationContractRegistry, type LifeOSApplicationContractDefinition } from "../contracts/application-contracts";
import { createDefaultContractRegistry } from "../contracts/builtin-contracts";
import type { ContractDefinition, ContractRegistryChange } from "../contracts/contract-registry";
import { RuntimeTraceBuffer } from "../debug/runtime-trace";
import { diagnosticsSnapshot } from "../diagnostics";
import type { IndexStore } from "../index/index-store";
import { CachedIndexStore } from "../index/cached-index-store";
import { INDEX_SNAPSHOT_MANIFEST_PATH, IndexSnapshotService, snapshotAdapterFromDataAdapter, type IndexSnapshotComparison, type IndexSnapshotDiagnostics } from "../index/index-snapshot";
import { SourceIndexer, type IndexerQueueState, type IndexStatusListener } from "../index/source-indexer";
import { MarkdownParserRuntime } from "../parser/markdown-parser";
import { createDefaultAtomRegistry, createDefaultObjectRegistry, type AtomTypeDefinition, type ObjectTypeDefinition } from "../parser/registries";
import { createIndexStore } from "../index/store-factory";
import { createDefaultProjectionRegistry } from "../projection/builtin-projections";
import { ProjectionEngine, type ProjectionDefinition, type ProjectionRegistry } from "../projection/projection-engine";
import { ObsidianSourceAdapter } from "../source/ObsidianSourceAdapter";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../source/SourceAdapter";
import type { DiagnosticTraceEvent, DiagnosticsSnapshot, SourceFileRecord } from "../types";
import { LifeOSViewExtensionRegistry, type LifeOSViewExtension, type LifeOSViewExtensionOptions, ViewRegistry } from "../view/view-registry";
import { registerDefaultViews } from "../view/views";
import type { LifeOSSettings } from "../settings/types";
import { compareLegacyAndIndexed } from "../debug/legacy-compare";

export interface RuntimeStatus {
  started: boolean;
  backend: "indexeddb" | "memory";
  queue: IndexerQueueState | null;
}

export class AtomRuntime {
  private static readonly LAZY_BACKGROUND_FLUSH_MS = 5000;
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
  private readonly trace = new RuntimeTraceBuffer(240);
  private queryGeneration = 0;
  private cachedStore!: CachedIndexStore;
  private startTask: Promise<void> | null = null;
  private readonly dirtySourceFiles = new Map<string, DirtySourceFile>();
  private lazyFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private lazyFlushTask: Promise<void> | null = null;
  private projectionMaintenanceTask: Promise<void> | null = null;
  private snapshotService!: IndexSnapshotService;
  private latestSnapshotDiagnostics: IndexSnapshotDiagnostics | null = null;
  private latestSnapshotComparison: IndexSnapshotComparison | null = null;
  private snapshotWriteTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotWriteTask: Promise<void> | null = null;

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
    this.snapshotService = new IndexSnapshotService(
      snapshotAdapterFromDataAdapter(this.app.vault?.adapter),
      this.settings.vaultIndexId,
      () => this.contractRegistry.fingerprint()
    );
    this.consumers = new LifeOSConsumers(this.cachedStore);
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
    const needsRebuild = await this.needsStartupRebuild();
    if (needsRebuild) {
      await this.rebuildAll();
    } else {
      await this.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
      await this.store.setMeta("parserVersion", PARSER_VERSION);
      await this.store.setMeta("contractFingerprint", this.contractRegistry.fingerprint());
      await this.store.setMeta("storeBackend", this.storeBackend);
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
    this.recordTrace({ scope: "runtime", event: "start", durationMs: elapsedMs(startedAt), details: { backend: this.storeBackend } });
    this.scheduleProjectionMaintenance();
    if (this.settings.enableBackgroundIndex && !needsRebuild) {
      this.scheduleInitialScan();
    }
  }

  async stop(): Promise<void> {
    this.unregisterVaultEvents?.();
    this.unregisterVaultEvents = null;
    this.unregisterContractChanges?.();
    this.unregisterContractChanges = null;
    if (this.lazyFlushTimer) {
      clearTimeout(this.lazyFlushTimer);
      this.lazyFlushTimer = null;
    }
    if (this.snapshotWriteTimer) {
      clearTimeout(this.snapshotWriteTimer);
      this.snapshotWriteTimer = null;
    }
    await Promise.allSettled([...this.contractChangeTasks, ...this.registryRebuildTasks]);
    if (this.lazyFlushTask) await this.lazyFlushTask.catch(() => undefined);
    if (this.snapshotWriteTask) await this.snapshotWriteTask.catch(() => undefined);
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

  debugSnapshot(limit = 120): RuntimeDebugSnapshot {
    return {
      started: this.started,
      backend: this.storeBackend,
      queue: this.indexer?.queueState() ?? null,
      dirtyFiles: this.dirtySourceFiles.size,
      dirtyPaths: [...this.dirtySourceFiles.keys()].slice(-50),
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

  async rebuildAll(): Promise<void> {
    const startedAt = perfNow();
    this.recordTrace({ scope: "runtime", event: "rebuildAll.start" });
    this.telemetry["index.rebuildRunning"] = true;
    await this.indexer.fullRebuild();
    await this.projectionEngine.rebuildAll();
    this.telemetry["index.rebuildScanMs"] = elapsedMs(startedAt);
    this.telemetry["index.rebuildMs"] = elapsedMs(startedAt);
    this.telemetry["index.rebuildRunning"] = false;
    this.telemetry["index.rebuildCompletedAt"] = Date.now();
    this.invalidateQueryCache("rebuild-all");
    await this.store.setMeta("storeBackend", this.storeBackend);
    this.scheduleIndexSnapshotWrite("rebuild-all");
    this.recordTrace({ scope: "runtime", event: "rebuildAll.end", durationMs: elapsedMs(startedAt) });
  }

  async clearIndex(): Promise<void> {
    this.recordTrace({ scope: "runtime", event: "clearIndex" });
    await this.store.reset();
    this.invalidateQueryCache("clear");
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
    return true;
  }

  async exportIndexSnapshotManifest(reason = "manual"): Promise<boolean> {
    if (!this.started) await this.start();
    const manifest = await this.snapshotService.exportManifest(this.store, reason);
    this.latestSnapshotDiagnostics = await this.snapshotService.diagnostics();
    this.latestSnapshotComparison = this.snapshotService.compare(manifest, this.source.listMarkdownFiles());
    this.telemetry["index.snapshotExists"] = !!manifest;
    this.telemetry["index.snapshotLastWriteAt"] = Date.now();
    this.telemetry["index.snapshotFileCount"] = manifest?.files.length ?? 0;
    this.recordTrace({
      scope: "snapshot",
      event: "export",
      details: {
        reason,
        files: manifest?.files.length ?? 0
      }
    });
    return !!manifest;
  }

  async ensureFresh(reason = "query", options: EnsureFreshOptions = {}): Promise<void> {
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
      indexSnapshot: await this.indexSnapshotDiagnostics(),
      indexSnapshotComparison: this.latestSnapshotComparison ?? undefined,
      telemetry: { ...this.telemetry },
      debugTrace: this.trace.snapshot(80)
    });
  }

  async indexSnapshotDiagnostics(): Promise<IndexSnapshotDiagnostics> {
    if (!this.snapshotService) {
      return {
        path: INDEX_SNAPSHOT_MANIFEST_PATH,
        exists: false,
        compatible: false,
        reason: "runtime-not-started"
      };
    }
    this.latestSnapshotDiagnostics = await this.snapshotService.diagnostics();
    return this.latestSnapshotDiagnostics;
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
      .catch((error) => console.error("LifeOS parser registry rebuild failed", error))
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
      if (this.latestSnapshotDiagnostics?.exists) {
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
    setTimeout(() => {
      if (this.projectionMaintenanceTask) return;
      this.projectionMaintenanceTask = this.compactFinanceProjectionDependencies()
        .catch((error) => {
          this.telemetry["projection.maintenanceError"] = String(error instanceof Error ? error.message : error);
          this.recordTrace({ scope: "projection", event: "maintenance.error", details: { message: error instanceof Error ? error.message : String(error) } });
        })
        .finally(() => {
          this.projectionMaintenanceTask = null;
        });
    }, 1500);
  }

  private async compactFinanceProjectionDependencies(): Promise<void> {
    const version = await this.store.getMeta<number>("financeProjectionDependencyVersion");
    if (version === 1) return;
    const startedAt = perfNow();
    this.recordTrace({ scope: "projection", event: "maintenance.start", details: { task: "finance-dependency-compaction" } });
    await this.projectionEngine.rebuildNamespace("financeDailySummary");
    await this.projectionEngine.rebuildNamespace("financeCategorySummary");
    await this.store.setMeta("financeProjectionDependencyVersion", 1);
    this.invalidateQueryCache("projection-maintenance");
    this.telemetry["projection.maintenanceMs"] = elapsedMs(startedAt);
    this.telemetry["projection.maintenanceCompletedAt"] = Date.now();
    this.recordTrace({ scope: "projection", event: "maintenance.end", durationMs: elapsedMs(startedAt), details: { task: "finance-dependency-compaction" } });
  }

  private markSourceDirty(file: SourceFileInfo, reason: string): void {
    this.dirtySourceFiles.set(file.path, {
      file,
      reason,
      dirtyAt: Date.now()
    });
    this.telemetry["index.dirtyFiles"] = this.dirtySourceFiles.size;
    this.telemetry["index.lastDirtyPath"] = file.path;
    this.telemetry["index.lastDirtyReason"] = reason;
    this.recordTrace({ scope: "dirty", event: "mark", path: file.path, details: { reason, pending: this.dirtySourceFiles.size } });
    if (this.settings.enableBackgroundIndex) {
      this.scheduleLazyFlush();
    }
  }

  private scheduleIndexSnapshotWrite(reason: string): void {
    if (!this.snapshotService) return;
    if (this.snapshotWriteTimer) clearTimeout(this.snapshotWriteTimer);
    this.snapshotWriteTimer = setTimeout(() => {
      this.snapshotWriteTimer = null;
      this.snapshotWriteTask = (async () => {
        const startedAt = perfNow();
        try {
          const manifest = await this.snapshotService.exportManifest(this.store, reason);
          this.latestSnapshotDiagnostics = await this.snapshotService.diagnostics();
          this.latestSnapshotComparison = this.snapshotService.compare(manifest, this.source.listMarkdownFiles());
          this.telemetry["index.snapshotExists"] = !!manifest;
          this.telemetry["index.snapshotFileCount"] = manifest?.files.length ?? 0;
          this.telemetry["index.snapshotWriteMs"] = elapsedMs(startedAt);
          this.telemetry["index.snapshotLastWriteAt"] = Date.now();
          this.telemetry["index.snapshotLastReason"] = reason;
          this.recordTrace({
            scope: "snapshot",
            event: "write.end",
            durationMs: elapsedMs(startedAt),
            details: { reason, files: manifest?.files.length ?? 0 }
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          this.telemetry["index.snapshotWriteError"] = message;
          this.recordTrace({ scope: "snapshot", event: "write.error", details: { reason, message } });
        }
      })().finally(() => {
        this.snapshotWriteTask = null;
      });
    }, 1500);
    this.recordTrace({ scope: "snapshot", event: "write.scheduled", details: { reason, delayMs: 1500 } });
  }

  private async refreshIndexSnapshotState(currentFiles = this.source.listMarkdownFiles()): Promise<void> {
    if (!this.snapshotService) return;
    const manifest = await this.snapshotService.readManifest().catch((error) => {
      this.telemetry["index.snapshotReadError"] = error instanceof Error ? error.message : String(error);
      return null;
    });
    this.latestSnapshotDiagnostics = await this.snapshotService.diagnostics();
    this.latestSnapshotComparison = this.snapshotService.compare(manifest, currentFiles);
    this.telemetry["index.snapshotExists"] = this.latestSnapshotDiagnostics.exists;
    this.telemetry["index.snapshotCompatible"] = this.latestSnapshotDiagnostics.compatible;
    this.telemetry["index.snapshotChangedFiles"] = this.latestSnapshotComparison.changed;
    this.telemetry["index.snapshotDeletedFiles"] = this.latestSnapshotComparison.deleted;
    this.telemetry["index.snapshotAddedFiles"] = this.latestSnapshotComparison.added;
    this.telemetry["index.snapshotChangedRatio"] = this.latestSnapshotComparison.changedRatio;
    this.recordTrace({
      scope: "snapshot",
      event: "compare",
      details: {
        exists: this.latestSnapshotDiagnostics.exists,
        compatible: this.latestSnapshotDiagnostics.compatible,
        changed: this.latestSnapshotComparison.changed,
        deleted: this.latestSnapshotComparison.deleted,
        added: this.latestSnapshotComparison.added,
        changedRatio: this.latestSnapshotComparison.changedRatio
      }
    });
  }

  private clearDirtySourceFile(path: string): void {
    this.dirtySourceFiles.delete(path);
    this.telemetry["index.dirtyFiles"] = this.dirtySourceFiles.size;
  }

  private scheduleLazyFlush(): void {
    if (this.lazyFlushTimer) clearTimeout(this.lazyFlushTimer);
    this.lazyFlushTimer = setTimeout(() => {
      this.lazyFlushTimer = null;
      void this.flushDirtySourceFiles("lazy-background");
    }, AtomRuntime.LAZY_BACKGROUND_FLUSH_MS);
    this.recordTrace({
      scope: "dirty",
      event: "flush.scheduled",
      details: { pending: this.dirtySourceFiles.size, delayMs: AtomRuntime.LAZY_BACKGROUND_FLUSH_MS }
    });
  }

  private async flushDirtySourceFiles(reason: string, selectedPaths?: string[]): Promise<void> {
    if (selectedPaths?.length) {
      if (this.lazyFlushTimer) {
        clearTimeout(this.lazyFlushTimer);
        this.lazyFlushTimer = null;
      }
      const entries = selectedPaths
        .map((path) => this.dirtySourceFiles.get(path))
        .filter((entry): entry is DirtySourceFile => !!entry);
      if (!entries.length) return;
      const paths = entries.map((entry) => entry.file.path);
      const startedAt = perfNow();
      this.recordTrace({ scope: "dirty", event: "flush.start", details: { reason, files: paths.length, mode: "foreground" } });
      const liveFiles = this.resolveExistingDirtyFiles(paths);
      for (const path of liveFiles.missingPaths) {
        await this.indexer.deleteFile(path);
      }
      for (const file of liveFiles.files) {
        const snapshot = await this.source.readFile(file.path);
        await this.indexer.reindexSnapshot(snapshot);
      }
      for (const path of paths) this.dirtySourceFiles.delete(path);
      this.telemetry["index.dirtyFiles"] = this.dirtySourceFiles.size;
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
    if (this.lazyFlushTimer) {
      clearTimeout(this.lazyFlushTimer);
      this.lazyFlushTimer = null;
    }
    const entries = [...this.dirtySourceFiles.values()];
    if (!entries.length) return;
    const paths = entries.map((entry) => entry.file.path);
    const startedAt = perfNow();
    this.lazyFlushTask = (async () => {
      this.recordTrace({ scope: "dirty", event: "flush.start", details: { reason, files: paths.length } });
      await this.indexer.reindexSourcePaths(paths);
      for (const path of paths) this.dirtySourceFiles.delete(path);
      this.telemetry["index.dirtyFiles"] = this.dirtySourceFiles.size;
      this.invalidateQueryCache(`dirty:${reason}`);
      this.telemetry["index.lazyFlushFiles"] = paths.length;
      this.telemetry["index.lazyFlushMs"] = elapsedMs(startedAt);
      this.telemetry["index.lazyFlushReason"] = reason;
      this.telemetry["index.lazyFlushCompletedAt"] = Date.now();
      this.scheduleIndexSnapshotWrite(`dirty:${reason}`);
      this.recordTrace({ scope: "dirty", event: "flush.end", durationMs: elapsedMs(startedAt), details: { reason, files: paths.length } });
    })().finally(() => {
      this.lazyFlushTask = null;
      if (this.settings.enableBackgroundIndex && this.dirtySourceFiles.size > 0) {
        this.scheduleLazyFlush();
      }
    });
    await this.lazyFlushTask;
  }

  private selectDirtySourcePaths(options: EnsureFreshOptions): string[] {
    const scopePath = options.scopePath?.trim();
    if (!scopePath) return [...this.dirtySourceFiles.values()].map((entry) => entry.file.path);
    const scoped = this.dirtySourceFiles.get(scopePath);
    return scoped ? [scoped.file.path] : [];
  }

  private resolveExistingDirtyFiles(paths: string[]): { files: SourceFileInfo[]; missingPaths: string[] } {
    const files: SourceFileInfo[] = [];
    const missingPaths: string[] = [];
    for (const path of paths) {
      const file = this.source.statFile(path);
      if (file) files.push(file);
      else missingPaths.push(path);
    }
    return { files, missingPaths };
  }

  private async handleDeletedFile(path: string, enqueueAfter: SourceFileInfo | null = null): Promise<void> {
    try {
      this.clearDirtySourceFile(path);
      this.recordTrace({ scope: "runtime", event: "deleteFile", path });
      await this.indexer.deleteFile(path);
      await this.refreshDirtyProjections("vault-delete");
      this.scheduleIndexSnapshotWrite("vault-delete");
      if (enqueueAfter) this.markSourceDirty(enqueueAfter, "vault.rename");
    } catch (error) {
      this.telemetry["index.vaultDeleteError"] = String(error instanceof Error ? error.message : error);
      console.error("LifeOS delete index update failed", error);
    }
  }

  private async affectedContractSourcePaths(namespace: string): Promise<string[]> {
    const paths = new Set<string>();
    for (const extension of await this.store.queryExtensions({ namespace })) {
      const sourcePath = extension.sourcePath ?? extension.payload.sourcePath;
      if (typeof sourcePath === "string" && sourcePath.length > 0) paths.add(sourcePath);
    }
    return [...paths];
  }

  private handleVaultEvent(event: VaultEvent): void {
    this.recordTrace({ scope: "vault", event: event.type, path: event.file.path, details: event.type === "rename" ? { oldPath: event.oldPath } : undefined });
    if (event.type === "delete") {
      void this.handleDeletedFile(event.file.path);
      return;
    }
    if (event.type === "rename") {
      void this.handleDeletedFile(event.oldPath, event.file);
      return;
    }
    this.markSourceDirty(event.file, `vault.${event.type}`);
  }

  private recordTrace(entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }): void {
    const recorded = this.trace.record(entry);
    const countKey = `trace.${recorded.scope}.${recorded.event}.count`;
    this.telemetry[countKey] = Number(this.telemetry[countKey] ?? 0) + 1;
    if (recorded.durationMs !== undefined) {
      this.telemetry[`trace.${recorded.scope}.${recorded.event}.lastMs`] = recorded.durationMs;
    }
    if (this.settings.debugMode) {
      console.debug(`[LifeOS:${recorded.scope}] ${recorded.event}`, recorded);
    }
  }
}

function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}

function sourceStatsChanged(record: SourceFileRecord, file: SourceFileInfo, currentFingerprint: string): boolean {
  return record.mtime !== file.stat.mtime
    || record.size !== file.stat.size
    || record.schemaVersion !== INDEX_SCHEMA_VERSION
    || record.parserVersion !== PARSER_VERSION
    || record.contractFingerprint !== currentFingerprint;
}

interface DirtySourceFile {
  file: SourceFileInfo;
  reason: string;
  dirtyAt: number;
}

interface EnsureFreshOptions {
  scopePath?: string;
  maxFiles?: number;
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
