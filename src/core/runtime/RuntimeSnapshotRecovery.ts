import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../../constants";
import type { IndexSnapshotDiagnostics } from "../../index/index-snapshot";
import type { SourceFileInfo } from "../../source/SourceAdapter";
import type { DiagnosticTraceEvent, SourceFileRecord } from "../../types";
import { elapsedMs, perfNow } from "../../utils/time";
import { RUNTIME_TELEMETRY_KEYS, setRuntimeTelemetry, type RuntimeTelemetry } from "./RuntimeTelemetry";

export type RuntimeSnapshotRecoverySkipReason =
  | "background-index-enabled"
  | "no-indexed-files-no-snapshot";

export type RuntimeSnapshotRecoveryReason = "db-empty-manifest-present";

export interface RuntimeSnapshotRecoveryResult {
  recovered: number;
  deleted: number;
  skippedReason?: RuntimeSnapshotRecoverySkipReason;
  recoverReason?: RuntimeSnapshotRecoveryReason;
}

export interface RuntimeSnapshotRecoveryStore {
  listSourceFiles(): Promise<SourceFileRecord[]>;
}

export interface RuntimeSnapshotRecoveryIndexer {
  deleteFile(path: string): Promise<void>;
}

export interface RuntimeSnapshotRecoveryInput {
  enableBackgroundIndex: boolean;
  contractFingerprint: string;
  source: {
    listMarkdownFiles(): SourceFileInfo[];
  };
  store: RuntimeSnapshotRecoveryStore;
  indexer: RuntimeSnapshotRecoveryIndexer;
  telemetry: RuntimeTelemetry;
  trace(entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }): void;
  markSourceDirty(file: SourceFileInfo, reason: string): void;
  refreshIndexSnapshotState(currentFiles: SourceFileInfo[]): Promise<void>;
  latestSnapshotDiagnostics(): IndexSnapshotDiagnostics | null;
}

export async function recoverDirtySourcesFromStoredStats(
  input: RuntimeSnapshotRecoveryInput
): Promise<RuntimeSnapshotRecoveryResult> {
  if (input.enableBackgroundIndex) {
    input.trace({ scope: "dirty", event: "startupRecover.skip", details: { reason: "background-index-enabled" } });
    return { recovered: 0, deleted: 0, skippedReason: "background-index-enabled" };
  }
  const startedAt = perfNow();
  const currentFiles = input.source.listMarkdownFiles();
  const currentByPath = new Map(currentFiles.map((file) => [file.path, file]));
  const storedFiles = await input.store.listSourceFiles();
  const storedByPath = new Map(storedFiles.map((file) => [file.path, file]));
  const hasIndexedFiles = storedFiles.some((file) => file.status === "indexed");
  await input.refreshIndexSnapshotState(currentFiles);
  if (!hasIndexedFiles) {
    if (input.latestSnapshotDiagnostics()?.exists) {
      const recoverReason = "db-empty-manifest-present";
      for (const file of currentFiles) input.markSourceDirty(file, "startup-snapshot-db-empty");
      setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoveredDirtyFiles, currentFiles.length);
      setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoveredDeletedFiles, 0);
      setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoverMs, elapsedMs(startedAt));
      setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoverReason, recoverReason);
      input.trace({
        scope: "dirty",
        event: "startupRecover.end",
        durationMs: elapsedMs(startedAt),
        details: { recovered: currentFiles.length, deleted: 0, currentFiles: currentFiles.length, storedFiles: 0, reason: recoverReason }
      });
      return { recovered: currentFiles.length, deleted: 0, recoverReason };
    }
    input.trace({ scope: "dirty", event: "startupRecover.skip", details: { reason: "no-indexed-files-no-snapshot" } });
    return { recovered: 0, deleted: 0, skippedReason: "no-indexed-files-no-snapshot" };
  }

  let recovered = 0;
  let deleted = 0;
  for (const file of currentFiles) {
    const previous = storedByPath.get(file.path) ?? null;
    if (!previous || previous.status === "deleted" || sourceStatsChanged(previous, file, input.contractFingerprint)) {
      input.markSourceDirty(file, "startup-recover");
      recovered += 1;
    }
  }
  for (const previous of storedFiles) {
    if (previous.status !== "deleted" && !currentByPath.has(previous.path)) {
      await input.indexer.deleteFile(previous.path);
      deleted += 1;
    }
  }
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoveredDirtyFiles, recovered);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoveredDeletedFiles, deleted);
  setRuntimeTelemetry(input.telemetry, RUNTIME_TELEMETRY_KEYS.indexStartupRecoverMs, elapsedMs(startedAt));
  input.trace({
    scope: "dirty",
    event: "startupRecover.end",
    durationMs: elapsedMs(startedAt),
    details: { recovered, deleted, currentFiles: currentFiles.length, storedFiles: storedFiles.length }
  });
  return { recovered, deleted };
}

function sourceStatsChanged(record: SourceFileRecord, file: SourceFileInfo, currentFingerprint: string): boolean {
  return record.mtime !== file.stat.mtime
    || record.size !== file.stat.size
    || record.schemaVersion !== INDEX_SCHEMA_VERSION
    || record.parserVersion !== PARSER_VERSION
    || record.contractFingerprint !== currentFingerprint;
}
