import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../constants";
import { createDefaultContractRegistry } from "../contracts/builtin-contracts";
import type { ContractRegistry } from "../contracts/contract-registry";
import { IndexQueue, type IndexQueueState } from "../indexer/IndexQueue";
import { MarkdownParserRuntime, markdownSnapshotIndexInput } from "../parser/markdown-parser";
import { stableHash } from "../parser/hash";
import type { SourceAdapter, SourceFileInfo } from "../source/SourceAdapter";
import type { DiagnosticsSnapshot, MarkdownFileSnapshot } from "../types";
import type { IndexStore } from "./index-store";

export interface SourceIndexerOptions {
  source?: SourceAdapter;
  store: IndexStore;
  parser?: MarkdownParserRuntime;
  contracts?: ContractRegistry;
  batchSize: number;
  afterDrain?: () => Promise<void>;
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
  private readonly parser: MarkdownParserRuntime;
  private readonly contracts: ContractRegistry;
  private readonly queue: IndexQueue<SourceFileInfo | MarkdownFileSnapshot>;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<IndexStatusListener>();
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
    this.queue.resume();
    this.syncQueueState();
    void this.drainQueue();
  }

  async fullRebuild(): Promise<void> {
    const started = Date.now();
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
  }

  async scanVault(): Promise<void> {
    if (!this.options.source) return;
    const started = Date.now();
    const current = new Map(this.options.source.listMarkdownFiles().map((file) => [file.path, file]));
    const existing = await this.options.store.listSourceFiles();
    for (const file of current.values()) {
      const previous = await this.options.store.getSourceFile(file.path);
      if (needsReindex(previous, file, this.contractFingerprint())) {
        this.queue.enqueue(file);
      }
    }
    for (const record of existing) {
      if (record.status !== "deleted" && !current.has(record.path)) {
        await this.options.store.deleteFileIndex(record.path);
      }
    }
    this.syncQueueState();
    await this.drainQueue();
    this.state.lastIndexDuration = Date.now() - started;
  }

  enqueueFile(file: SourceFileInfo | MarkdownFileSnapshot, debounceMs = 250): void {
    this.queue.enqueue(file);
    this.syncQueueState();
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.drainQueue();
    }, debounceMs);
  }

  async deleteFile(path: string): Promise<void> {
    await this.options.store.deleteFileIndex(path);
    await this.options.store.markProjectionDirty({ dependencies: [path] });
    this.syncQueueState();
  }

  async reindexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void> {
    await this.indexSnapshot(snapshot);
  }

  async reindexAllKnownFiles(): Promise<void> {
    if (!this.options.source) return;
    this.queue.enqueueMany(this.options.source.listMarkdownFiles());
    this.syncQueueState();
    await this.drainQueue();
  }

  async reindexSourcePaths(paths: string[]): Promise<void> {
    if (!this.options.source || paths.length === 0) return;
    const wanted = new Set(paths);
    const files = this.options.source.listMarkdownFiles().filter((file) => wanted.has(file.path));
    this.queue.enqueueMany(files);
    this.syncQueueState();
    await this.drainQueue();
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
    const started = Date.now();
    try {
      await this.queue.drain(async (item) => {
        try {
          const snapshot = await this.toSnapshot(item);
          const previous = await this.options.store.getSourceFile(snapshot.path);
          const hash = await stableHash(markdownSnapshotIndexInput(snapshot));
          if (previous && previous.contentHash === hash && previous.parserVersion === PARSER_VERSION && previous.contractFingerprint === this.contractFingerprint()) {
            return;
          }
          await this.indexSnapshot(snapshot);
        } catch (error) {
          this.state.errors.push(error instanceof Error ? error.message : String(error));
        }
      });
    } finally {
      this.state.lastIndexDuration = Date.now() - started;
      this.syncQueueState();
      await this.options.afterDrain?.();
    }
  }

  private async indexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void> {
    const parsed = await this.parser.parse(snapshot);
    const sourceFile = {
      ...parsed.sourceFile,
      contractFingerprint: this.contractFingerprint()
    };
    const extensions = this.contracts.apply(parsed.atoms, parsed.objects);
    const warnings = extensions.flatMap((extension) => extension.warnings.map((warning) => `${extension.namespace}:${warning.message}`));
    this.state.warnings.push(...warnings);
    await this.options.store.replaceFileIndex(snapshot.path, { ...parsed, sourceFile, extensions });
    await this.options.store.markProjectionDirty({ dependencies: [snapshot.path] });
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
      pending: queueState.pending,
      running: queueState.running,
      paused: queueState.paused,
      completed: queueState.completed,
      failed: queueState.failed
    };
    for (const listener of this.listeners) listener(this.queueState());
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
