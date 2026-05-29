import type { SourceAdapter } from "../../source/SourceAdapter";
import type { DiagnosticTraceEvent, MarkdownFileSnapshot } from "../../types";
import { elapsedMs, perfNow } from "../../utils/time";
import { DirtySourceTracker } from "./DirtySourceTracker";
import {
  RUNTIME_TELEMETRY_KEYS,
  setRuntimeTelemetry,
  type RuntimeTelemetry
} from "./RuntimeTelemetry";

export interface RuntimeDirtyFlushIndexer {
  deleteFile(path: string): Promise<void>;
  reindexSnapshot(snapshot: MarkdownFileSnapshot): Promise<void>;
  reindexSourcePaths(paths: string[]): Promise<void>;
}

export interface RuntimeDirtyFlushInput {
  dirtySources: DirtySourceTracker;
  source: SourceAdapter;
  indexer: RuntimeDirtyFlushIndexer;
  telemetry: RuntimeTelemetry;
  trace(entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }): void;
  notifyStatusListeners(options: { immediate?: boolean }): void;
  invalidateQueryCache(reason: string): void;
  scheduleIndexSnapshotWrite(reason: string): void;
}

export async function flushSelectedDirtySourceFiles(
  input: RuntimeDirtyFlushInput,
  reason: string,
  selectedPaths: string[]
): Promise<boolean> {
  input.dirtySources.cancelLazyFlush();
  const entries = input.dirtySources.entriesFor(selectedPaths);
  if (!entries.length) return false;

  const paths = entries.map((entry) => entry.file.path);
  const startedAt = perfNow();
  input.trace({ scope: "dirty", event: "flush.start", details: { reason, files: paths.length, mode: "foreground" } });
  const liveFiles = input.dirtySources.resolveExisting(paths, input.source);
  for (const path of liveFiles.missingPaths) {
    await input.indexer.deleteFile(path);
  }
  for (const file of liveFiles.files) {
    const snapshot = await input.source.readFile(file.path);
    await input.indexer.reindexSnapshot(snapshot);
  }
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexDirtyFiles, input.dirtySources.clearMany(paths));
  input.notifyStatusListeners({ immediate: true });
  input.invalidateQueryCache(`dirty:${reason}`);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushFiles, paths.length);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushDeletedFiles, liveFiles.missingPaths.length);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushMs, elapsedMs(startedAt));
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushReason, reason);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushCompletedAt, Date.now());
  input.scheduleIndexSnapshotWrite(`dirty:${reason}`);
  input.trace({
    scope: "dirty",
    event: "flush.end",
    durationMs: elapsedMs(startedAt),
    details: { reason, files: paths.length, deleted: liveFiles.missingPaths.length, mode: "foreground" }
  });
  return true;
}

export async function flushQueuedDirtySourceFiles(input: RuntimeDirtyFlushInput, reason: string): Promise<boolean> {
  input.dirtySources.cancelLazyFlush();
  const entries = input.dirtySources.entries();
  if (!entries.length) return false;

  const paths = entries.map((entry) => entry.file.path);
  const startedAt = perfNow();
  input.trace({ scope: "dirty", event: "flush.start", details: { reason, files: paths.length } });
  await input.indexer.reindexSourcePaths(paths);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexDirtyFiles, input.dirtySources.clearMany(paths));
  input.notifyStatusListeners({ immediate: true });
  input.invalidateQueryCache(`dirty:${reason}`);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushFiles, paths.length);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushMs, elapsedMs(startedAt));
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushReason, reason);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexLazyFlushCompletedAt, Date.now());
  input.scheduleIndexSnapshotWrite(`dirty:${reason}`);
  input.trace({ scope: "dirty", event: "flush.end", durationMs: elapsedMs(startedAt), details: { reason, files: paths.length } });
  return true;
}
