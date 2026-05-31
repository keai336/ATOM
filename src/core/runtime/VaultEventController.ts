import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../../source/SourceAdapter";
import type { DiagnosticTraceEvent } from "../../types";
import { RUNTIME_TELEMETRY_KEYS, setRuntimeTelemetry, type RuntimeTelemetry } from "./RuntimeTelemetry";

export interface VaultEventControllerOptions {
  source: SourceAdapter;
  telemetry: RuntimeTelemetry;
  trace: (entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }) => void;
  clearDirtySourceFile: (path: string) => void;
  markSourceDirty: (file: SourceFileInfo, reason: string) => void;
  deleteFileIndex: (path: string) => Promise<void>;
  refreshDirtyProjections: (reason: string) => Promise<void>;
  scheduleIndexSnapshotWrite: (reason: string) => void;
  onDeleteError?: (error: unknown) => void;
}

export class VaultEventController {
  private unregisterVaultEvents: (() => void) | null = null;
  private readonly pendingTasks = new Set<Promise<void>>();

  constructor(private readonly options: VaultEventControllerOptions) {}

  start(): void {
    if (this.unregisterVaultEvents) return;
    this.unregisterVaultEvents = this.options.source.onVaultEvent((event) => this.handleVaultEvent(event));
  }

  async stop(): Promise<void> {
    this.unregisterVaultEvents?.();
    this.unregisterVaultEvents = null;
    await Promise.allSettled([...this.pendingTasks]);
  }

  private handleVaultEvent(event: VaultEvent): void {
    this.options.trace({
      scope: "vault",
      event: event.type,
      path: event.file.path,
      details: event.type === "rename" ? { oldPath: event.oldPath } : undefined
    });
    if (event.type === "delete") {
      this.trackTask(this.handleDeletedFile(event.file.path));
      return;
    }
    if (event.type === "rename") {
      this.trackTask(this.handleDeletedFile(event.oldPath, event.file));
      return;
    }
    this.options.markSourceDirty(event.file, `vault.${event.type}`);
  }

  private async handleDeletedFile(path: string, enqueueAfter: SourceFileInfo | null = null): Promise<void> {
    try {
      this.options.clearDirtySourceFile(path);
      this.options.trace({ scope: "runtime", event: "deleteFile", path });
      await this.options.deleteFileIndex(path);
      await this.options.refreshDirtyProjections("vault-delete");
      this.options.scheduleIndexSnapshotWrite("vault-delete");
      if (enqueueAfter) this.options.markSourceDirty(enqueueAfter, "vault.rename");
    } catch (error) {
      setRuntimeTelemetry(
        this.options.telemetry,
        RUNTIME_TELEMETRY_KEYS.indexVaultDeleteError,
        String(error instanceof Error ? error.message : error)
      );
      this.options.onDeleteError?.(error);
    }
  }

  private trackTask(task: Promise<void>): void {
    this.pendingTasks.add(task);
    void task.then(
      () => this.pendingTasks.delete(task),
      () => this.pendingTasks.delete(task)
    );
  }
}
