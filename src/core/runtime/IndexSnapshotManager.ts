import { INDEX_SNAPSHOT_MANIFEST_PATH, type IndexSnapshotComparison, type IndexSnapshotDiagnostics, type IndexSnapshotService } from "../../index/index-snapshot";
import type { IndexStore } from "../../index/index-store";
import type { DiagnosticTraceEvent } from "../../types";

export interface IndexSnapshotManagerOptions {
  service: IndexSnapshotService;
  getStore: () => IndexStore;
  listCurrentFiles: () => Array<{ path: string; stat: { mtime: number; size: number } }>;
  telemetry: Record<string, number | string | boolean>;
  trace: (entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }) => void;
  writeDelayMs?: number;
}

export class IndexSnapshotManager {
  private readonly writeDelayMs: number;
  private snapshotWriteTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotWriteTask: Promise<void> | null = null;
  private latestSnapshotDiagnostics: IndexSnapshotDiagnostics | null = null;
  private latestSnapshotComparison: IndexSnapshotComparison | null = null;

  constructor(private readonly options: IndexSnapshotManagerOptions) {
    this.writeDelayMs = options.writeDelayMs ?? 1500;
  }

  latestDiagnostics(): IndexSnapshotDiagnostics | null {
    return this.latestSnapshotDiagnostics;
  }

  latestComparison(): IndexSnapshotComparison | null {
    return this.latestSnapshotComparison;
  }

  async exportManifest(reason = "manual"): Promise<boolean> {
    const manifest = await this.options.service.exportManifest(this.options.getStore(), reason);
    this.latestSnapshotDiagnostics = await this.options.service.diagnostics();
    this.latestSnapshotComparison = this.options.service.compare(manifest, this.options.listCurrentFiles());
    this.options.telemetry["index.snapshotExists"] = !!manifest;
    this.options.telemetry["index.snapshotLastWriteAt"] = Date.now();
    this.options.telemetry["index.snapshotFileCount"] = manifest?.files.length ?? 0;
    this.options.trace({
      scope: "snapshot",
      event: "export",
      details: {
        reason,
        files: manifest?.files.length ?? 0
      }
    });
    return !!manifest;
  }

  async diagnostics(): Promise<IndexSnapshotDiagnostics> {
    this.latestSnapshotDiagnostics = await this.options.service.diagnostics();
    return this.latestSnapshotDiagnostics;
  }

  scheduleWrite(reason: string): void {
    this.cancelScheduledWrite();
    this.snapshotWriteTimer = setTimeout(() => {
      this.snapshotWriteTimer = null;
      this.snapshotWriteTask = this.writeNow(reason).finally(() => {
        this.snapshotWriteTask = null;
      });
    }, this.writeDelayMs);
    this.options.trace({ scope: "snapshot", event: "write.scheduled", details: { reason, delayMs: this.writeDelayMs } });
  }

  cancelScheduledWrite(): void {
    if (!this.snapshotWriteTimer) return;
    clearTimeout(this.snapshotWriteTimer);
    this.snapshotWriteTimer = null;
  }

  async waitForPendingWrite(): Promise<void> {
    if (this.snapshotWriteTask) await this.snapshotWriteTask.catch(() => undefined);
  }

  async refreshState(currentFiles = this.options.listCurrentFiles()): Promise<IndexSnapshotDiagnostics | null> {
    const manifest = await this.options.service.readManifest().catch((error) => {
      this.options.telemetry["index.snapshotReadError"] = error instanceof Error ? error.message : String(error);
      return null;
    });
    this.latestSnapshotDiagnostics = await this.options.service.diagnostics();
    this.latestSnapshotComparison = this.options.service.compare(manifest, currentFiles);
    this.options.telemetry["index.snapshotExists"] = this.latestSnapshotDiagnostics.exists;
    this.options.telemetry["index.snapshotCompatible"] = this.latestSnapshotDiagnostics.compatible;
    this.options.telemetry["index.snapshotChangedFiles"] = this.latestSnapshotComparison.changed;
    this.options.telemetry["index.snapshotDeletedFiles"] = this.latestSnapshotComparison.deleted;
    this.options.telemetry["index.snapshotAddedFiles"] = this.latestSnapshotComparison.added;
    this.options.telemetry["index.snapshotChangedRatio"] = this.latestSnapshotComparison.changedRatio;
    this.options.trace({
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
    return this.latestSnapshotDiagnostics;
  }

  runtimeNotStartedDiagnostics(): IndexSnapshotDiagnostics {
    return {
      path: INDEX_SNAPSHOT_MANIFEST_PATH,
      exists: false,
      compatible: false,
      reason: "runtime-not-started"
    };
  }

  private async writeNow(reason: string): Promise<void> {
    const startedAt = perfNow();
    try {
      const manifest = await this.options.service.exportManifest(this.options.getStore(), reason);
      this.latestSnapshotDiagnostics = await this.options.service.diagnostics();
      this.latestSnapshotComparison = this.options.service.compare(manifest, this.options.listCurrentFiles());
      this.options.telemetry["index.snapshotExists"] = !!manifest;
      this.options.telemetry["index.snapshotFileCount"] = manifest?.files.length ?? 0;
      this.options.telemetry["index.snapshotWriteMs"] = elapsedMs(startedAt);
      this.options.telemetry["index.snapshotLastWriteAt"] = Date.now();
      this.options.telemetry["index.snapshotLastReason"] = reason;
      this.options.trace({
        scope: "snapshot",
        event: "write.end",
        durationMs: elapsedMs(startedAt),
        details: { reason, files: manifest?.files.length ?? 0 }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.options.telemetry["index.snapshotWriteError"] = message;
      this.options.trace({ scope: "snapshot", event: "write.error", details: { reason, message } });
    }
  }
}

function perfNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

function elapsedMs(start: number): number {
  return Math.round((perfNow() - start) * 100) / 100;
}
