import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../constants";
import { createDefaultContractRegistry } from "../contracts/builtin-contracts";
import type { ContractRegistry } from "../contracts/contract-registry";
import { IndexQueue, type IndexQueueState } from "../indexer/IndexQueue";
import { collectMarkdownSyntaxWarnings, MarkdownParserRuntime, markdownSnapshotIndexInput } from "../parser/markdown-parser";
import { stableHash } from "../parser/hash";
import type { SourceAdapter, SourceFileInfo } from "../source/SourceAdapter";
import type { DiagnosticTraceEvent, DiagnosticsSnapshot, MarkdownFileSnapshot, SourceFileRecord } from "../types";
import type { IndexStore } from "./index-store";

export interface SourceIndexerOptions {
  source?: SourceAdapter;
  store: IndexStore;
  parser?: MarkdownParserRuntime;
  contracts?: ContractRegistry;
  batchSize: number;
  afterDrain?: () => Promise<void>;
  trace?: (event: Omit<DiagnosticTraceEvent, "time"> & { time?: number }) => void;
  getDiagnosticsBase: () => Omit<DiagnosticsSnapshot, "queuePending" | "queueCompleted" | "lastIndexDuration" | "errors" | "warnings">;
}

export interface IndexerQueueState {
  pending: number;
  running: boolean;
  paused: boolean;
  completed: number;
  failed: number;
  lastIndexDuration: number;
  errors: string[];
  warnings: string[];
}

export type IndexStatusListener = (state: IndexerQueueState) => void;

export class SourceIndexer {
  private static readonly DEFAULT_DEBOUNCE_MS = 350;
  private static readonly DEFAULT_DRAIN_DELAY_MS = 25;
  private readonly parser: MarkdownParserRuntime;
  private readonly contracts: ContractRegistry;
  private readonly queue: IndexQueue<SourceFileInfo | MarkdownFileSnapshot>;
  private readonly scheduled = new Map<string, ScheduledSourceFile>();
  private readonly pendingProjectionDirtyDependencies = new Set<string>();
  private readonly listeners = new Set<IndexStatusListener>();
  private drainTimer: ReturnType<typeof setTimeout> | null = null;
  private drainTask: Promise<void> | null = null;
  private stopped = false;
  private failedItemCount = 0;
  private state: IndexerQueueState = {
    pending: 0,
    running: false,
    paused: false,
    completed: 0,
    failed: 0,
    lastIndexDuration: 0,
    errors: [],
    warnings: []
  };

  constructor(private readonly options: SourceIndexerOptions) {
    this.parser = options.parser ?? new MarkdownParserRuntime();
    this.contracts = options.contracts ?? createDefaultContractRegistry();
    this.queue = new IndexQueue<SourceFileInfo | MarkdownFileSnapshot>(options.batchSize);
  }

  queueState(): IndexerQueueState {
    return { ...this.state, errors: [...this.state.errors], warnings: [...this.state.warnings] };
  }

  subscribe(listener: IndexStatusListener): () => void {
    this.listeners.add(listener);
    listener(this.queueState());
    return () => this.listeners.delete(listener);
  }

  pause(): void {
    this.queue.pause();
    this.syncQueueState();
  }

  resume(): void {
    if (this.stopped) return;
    this.queue.resume();
    this.syncQueueState();
    void this.drainQueue();
  }

  async stop(): Promise<void> {
    if (this.stopped) {
      if (this.drainTask) await this.drainTask.catch(() => undefined);
      return;
    }
    this.stopped = true;
    if (this.drainTimer) {
      clearTimeout(this.drainTimer);
      this.drainTimer = null;
    }
    this.clearScheduledFiles();
    this.queue.clear();
    this.syncQueueState();
    if (this.drainTask) await this.drainTask.catch(() => undefined);
    this.pendingProjectionDirtyDependencies.clear();
    this.listeners.clear();
  }

  async fullRebuild(): Promise<void> {
    const started = Date.now();
    this.trace("indexer", "fullRebuild.start");
    this.clearScheduledFiles();
    this.queue.clear();
    this.syncQueueState();
    await this.options.store.reset();
    if (!this.options.source) {
      this.state.lastIndexDuration = Date.now() - started;
      return;
    }
    this.queue.enqueueMany(this.options.source.listMarkdownFiles());
    this.syncQueueState();
    await this.drainQueue();
    await this.options.store.setMeta("schemaVersion", INDEX_SCHEMA_VERSION);
    await this.options.store.setMeta("parserVersion", PARSER_VERSION);
    await this.options.store.setMeta("contractFingerprint", this.contractFingerprint());
    await this.options.store.setMeta("lastFullIndexAt", Date.now());
    this.state.lastIndexDuration = Date.now() - started;
    this.trace("indexer", "fullRebuild.end", { durationMs: this.state.lastIndexDuration });
  }

  async scanVault(): Promise<void> {
    if (!this.options.source) return;
    const started = Date.now();
    this.trace("indexer", "scanVault.start");
    const currentFiles = this.options.source.listMarkdownFiles();
    const current = new Map(currentFiles.map((file) => [file.path, file]));
    const existing = new Map((await this.options.store.listSourceFiles()).map((file) => [file.path, file]));
    let enqueued = 0;
    for (const file of current.values()) {
      const previous = existing.get(file.path) ?? null;
      if (needsReindex(previous, file, this.contractFingerprint())) {
        this.queue.enqueue(file);
        enqueued += 1;
      }
    }
    let deleted = 0;
    for (const record of existing.values()) {
      if (record.status !== "deleted" && !current.has(record.path)) {
        await this.options.store.deleteFileIndex(record.path);
        deleted += 1;
      }
    }
    this.syncQueueState();
    await this.drainQueue();
    this.state.lastIndexDuration = Date.now() - started;
    this.trace("indexer", "scanVault.end", {
      durationMs: this.state.lastIndexDuration,
      details: { files: currentFiles.length, enqueued, deleted }
    });
  }

  enqueueFile(file: SourceFileInfo | MarkdownFileSnapshot, debounceMs = SourceIndexer.DEFAULT_DEBOUNCE_MS): void {
    if (this.stopped) return;
    if ("extension" in file && file.extension !== "md") {
      this.trace("indexer", "enqueue.ignoredNonMarkdown", { path: file.path });
      return;
    }
    if (debounceMs <= 0) {
      this.queue.delete(file.path);
      this.clearScheduledFile(file.path);
      this.queue.enqueue(file);
      this.syncQueueState();
      this.trace("indexer", "enqueue.immediate", { path: file.path });
      this.scheduleDrain(0);
      return;
    }
    this.scheduleSourceFile(file, debounceMs);
  }

  async deleteFile(path: string): Promise<void> {
    this.trace("indexer", "deleteFile", { path });
    this.queue.delete(path);
    this.clearScheduledFile(path);
    await this.options.store.deleteFileIndex(path);
    await this.options.store.markProjectionDirty({ dependencies: [path] });
    this.syncQueueState();
  }

  async reindexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void> {
    this.trace("indexer", "reindexSnapshot", { path: snapshot.path });
    this.queue.delete(snapshot.path);
    this.clearScheduledFile(snapshot.path);
    await this.indexSnapshot(snapshot, this.contractFingerprint());
    await this.flushPendingProjectionDirty();
  }

  async reindexAllKnownFiles(): Promise<void> {
    if (!this.options.source) return;
    this.trace("indexer", "reindexAllKnownFiles.start");
    this.clearScheduledFiles();
    this.queue.clear();
    this.syncQueueState();
    this.queue.enqueueMany(this.options.source.listMarkdownFiles());
    this.syncQueueState();
    await this.drainQueue();
    this.trace("indexer", "reindexAllKnownFiles.end");
  }

  async reindexSourcePaths(paths: string[]): Promise<void> {
    if (!this.options.source || paths.length === 0) return;
    const uniquePaths = [...new Set(paths)];
    this.trace("indexer", "reindexSourcePaths.start", { details: { paths: uniquePaths.length } });
    for (const path of uniquePaths) {
      this.queue.delete(path);
      this.clearScheduledFile(path);
    }
    this.syncQueueState();
    const wanted = new Set(uniquePaths);
    const currentFiles = this.options.source.listMarkdownFiles();
    const currentByPath = new Map(currentFiles.map((file) => [file.path, file]));
    const files = currentFiles.filter((file) => wanted.has(file.path));
    for (const path of uniquePaths) {
      if (!currentByPath.has(path)) {
        await this.deleteFile(path);
      }
    }
    this.queue.enqueueMany(files);
    this.syncQueueState();
    await this.drainQueue();
    this.trace("indexer", "reindexSourcePaths.end", { details: { files: files.length } });
  }

  async diagnostics(): Promise<DiagnosticsSnapshot> {
    const base = this.options.getDiagnosticsBase();
    return {
      ...base,
      queuePending: this.state.pending,
      queueCompleted: this.state.completed,
      lastIndexDuration: this.state.lastIndexDuration,
      errors: [...this.state.errors],
      warnings: [...this.state.warnings]
    };
  }

  private async drainQueue(): Promise<void> {
    if (this.drainTask) return this.drainTask;
    this.drainTask = (async () => {
      const started = Date.now();
      if (this.drainTimer) {
        clearTimeout(this.drainTimer);
        this.drainTimer = null;
      }
      this.trace("indexer", "drain.start", { details: { pending: this.queue.state().pending } });
      try {
        await this.queue.drain(async (item) => {
          try {
            const currentFingerprint = this.contractFingerprint();
            const previous = await this.options.store.getSourceFile(item.path);
            if ("content" in item) {
              await this.indexSnapshot(item, currentFingerprint, previous);
              return;
            }
            const liveFile = this.options.source?.statFile(item.path) ?? null;
            if (!liveFile) {
              await this.deleteFile(item.path);
              this.trace("indexer", "skip.missing", { path: item.path });
              return;
            }
            if (shouldSkipSourceFile(previous, liveFile, currentFingerprint)) {
              this.trace("indexer", "skip.stat", { path: item.path });
              return;
            }
            const snapshot = await this.toSnapshot(liveFile);
            const hash = await stableHash(markdownSnapshotIndexInput(snapshot));
            await this.indexSnapshot(snapshot, currentFingerprint, previous, hash);
          } catch (error) {
            this.state.errors.push(error instanceof Error ? error.message : String(error));
            this.failedItemCount += 1;
            this.trace("indexer", "item.error", { path: item.path, details: { message: error instanceof Error ? error.message : String(error) } });
          }
        });
      } finally {
        this.state.lastIndexDuration = Date.now() - started;
        this.syncQueueState();
        await this.flushPendingProjectionDirty();
        await this.options.afterDrain?.();
        this.trace("indexer", "drain.end", {
          durationMs: this.state.lastIndexDuration,
          details: { pending: this.queue.state().pending, completed: this.queue.state().completed }
        });
        if (!this.stopped && (this.queue.state().pending > 0 || this.scheduled.size > 0)) {
          this.scheduleDrain();
        }
      }
    })().finally(() => {
      this.drainTask = null;
    });
    return this.drainTask;
  }

  private async indexSnapshot(snapshot: MarkdownFileSnapshot, currentFingerprint = this.contractFingerprint(), previous: SourceFileRecord | null = null, precomputedHash?: string): Promise<void> {
    const hash = precomputedHash ?? await stableHash(markdownSnapshotIndexInput(snapshot));
    const sourceFile = createSourceFileRecord(snapshot, hash, currentFingerprint);
    if (previous && previous.status === "indexed" && previous.contentHash === sourceFile.contentHash && previous.parserVersion === sourceFile.parserVersion && previous.contractFingerprint === sourceFile.contractFingerprint && previous.schemaVersion === sourceFile.schemaVersion) {
      if (previous.mtime !== sourceFile.mtime || previous.size !== sourceFile.size) {
        await this.options.store.upsertSourceFile(sourceFile);
        this.trace("indexer", "skip.hashUpdateMetadata", { path: snapshot.path });
      } else {
        this.trace("indexer", "skip.hash", { path: snapshot.path });
      }
      return;
    }
    const started = Date.now();
    const parsed = await this.parser.parse(snapshot);
    const indexedSourceFile = {
      ...parsed.sourceFile,
      contractFingerprint: currentFingerprint
    };
    const extensions = this.contracts.apply(parsed.atoms, parsed.objects);
    const warnings = [
      ...collectMarkdownSyntaxWarnings(snapshot),
      ...extensions.flatMap((extension) => extension.warnings.map((warning) => `${extension.namespace}:${warning.message}`))
    ];
    this.state.warnings.push(...warnings);
    await this.options.store.replaceFileIndex(snapshot.path, { ...parsed, sourceFile: indexedSourceFile, extensions });
    this.queueProjectionDirty(snapshot.path);
    this.trace("indexer", "parse.indexed", {
      path: snapshot.path,
      durationMs: Date.now() - started,
      details: { atoms: parsed.atoms.length, objects: parsed.objects.length, extensions: extensions.length }
    });
  }

  private contractFingerprint(): string {
    return this.contracts.fingerprint();
  }

  private async toSnapshot(item: SourceFileInfo | MarkdownFileSnapshot): Promise<MarkdownFileSnapshot> {
    if ("content" in item) return item;
    if (!this.options.source) throw new Error("SourceAdapter is required to read file content");
    return this.options.source.readFile(item.path);
  }

  private syncQueueState(): void {
    const queueState: IndexQueueState = this.queue.state();
    this.state = {
      ...this.state,
      pending: queueState.pending + this.scheduled.size,
      running: queueState.running,
      paused: queueState.paused,
      completed: queueState.completed,
      failed: queueState.failed + this.failedItemCount
    };
    for (const listener of this.listeners) listener(this.queueState());
  }

  private scheduleSourceFile(file: SourceFileInfo | MarkdownFileSnapshot, debounceMs: number): void {
    if (this.stopped) return;
    const existing = this.scheduled.get(file.path);
    if (existing?.timer) clearTimeout(existing.timer);
    const version = (existing?.version ?? 0) + 1;
    const scheduled: ScheduledSourceFile = {
      file,
      version,
      timer: null
    };
    scheduled.timer = setTimeout(() => {
      void this.flushScheduledFile(file.path, version);
    }, debounceMs);
    this.scheduled.set(file.path, scheduled);
    this.syncQueueState();
    this.trace("indexer", "debounce.schedule", { path: file.path, details: { debounceMs } });
  }

  private async flushScheduledFile(path: string, version: number): Promise<void> {
    if (this.stopped) return;
    const scheduled = this.scheduled.get(path);
    if (!scheduled || scheduled.version !== version) return;
    this.scheduled.delete(path);
    this.queue.enqueue(scheduled.file);
    this.syncQueueState();
    this.trace("indexer", "debounce.flush", { path });
    this.scheduleDrain();
  }

  private scheduleDrain(delayMs = SourceIndexer.DEFAULT_DRAIN_DELAY_MS): void {
    if (this.stopped || this.drainTimer) return;
    this.drainTimer = setTimeout(() => {
      this.drainTimer = null;
      void this.drainQueue();
    }, delayMs);
  }

  private queueProjectionDirty(...dependencies: string[]): void {
    for (const dependency of dependencies) {
      if (dependency) this.pendingProjectionDirtyDependencies.add(dependency);
    }
  }

  private async flushPendingProjectionDirty(): Promise<void> {
    if (!this.pendingProjectionDirtyDependencies.size) return;
    const dependencies = [...this.pendingProjectionDirtyDependencies];
    this.pendingProjectionDirtyDependencies.clear();
    await this.options.store.markProjectionDirty({ dependencies });
  }

  private clearScheduledFile(path: string): void {
    const scheduled = this.scheduled.get(path);
    if (scheduled?.timer) clearTimeout(scheduled.timer);
    this.scheduled.delete(path);
  }

  private clearScheduledFiles(): void {
    for (const scheduled of this.scheduled.values()) {
      if (scheduled.timer) clearTimeout(scheduled.timer);
    }
    this.scheduled.clear();
  }

  private trace(
    scope: string,
    event: string,
    entry: Partial<Omit<DiagnosticTraceEvent, "time" | "scope" | "event">> = {}
  ): void {
    this.options.trace?.({
      scope,
      event,
      path: entry.path,
      durationMs: entry.durationMs,
      details: entry.details
    });
  }
}

function needsReindex(previous: Awaited<ReturnType<IndexStore["getSourceFile"]>>, file: SourceFileInfo, currentContractFingerprint: string): boolean {
  return !previous
    || previous.status !== "indexed"
    || previous.mtime !== file.stat.mtime
    || previous.size !== file.stat.size
    || previous.parserVersion !== PARSER_VERSION
    || previous.contractFingerprint !== currentContractFingerprint
    || previous.schemaVersion !== INDEX_SCHEMA_VERSION;
}

function shouldSkipSourceFile(previous: SourceFileRecord | null, file: SourceFileInfo, currentFingerprint: string): boolean {
  return !!previous
    && previous.status === "indexed"
    && previous.mtime === file.stat.mtime
    && previous.size === file.stat.size
    && previous.parserVersion === PARSER_VERSION
    && previous.contractFingerprint === currentFingerprint
    && previous.schemaVersion === INDEX_SCHEMA_VERSION;
}

function createSourceFileRecord(snapshot: MarkdownFileSnapshot, contentHash: string, currentFingerprint: string): SourceFileRecord {
  return {
    path: snapshot.path,
    mtime: snapshot.stat.mtime,
    size: snapshot.stat.size,
    contentHash,
    indexedAt: Date.now(),
    parserVersion: PARSER_VERSION,
    contractFingerprint: currentFingerprint,
    schemaVersion: INDEX_SCHEMA_VERSION,
    status: "indexed"
  };
}

interface ScheduledSourceFile {
  file: SourceFileInfo | MarkdownFileSnapshot;
  version: number;
  timer: ReturnType<typeof setTimeout> | null;
}
