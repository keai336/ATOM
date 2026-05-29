import type { SourceFileRecord } from "../../types";

export interface StartupRebuildInput {
  schemaVersion: number | null;
  parserVersion: string | null;
  contractFingerprint: string | null;
  currentSchemaVersion: number;
  currentParserVersion: string;
  currentContractFingerprint: string;
  sourceFiles: SourceFileRecord[];
}

export interface StartupRebuildDecision {
  hasIndexedFiles: boolean;
  metaMismatch: boolean;
  sourceRecordMismatch: boolean;
  needsRebuild: boolean;
}

export function evaluateStartupRebuild(input: StartupRebuildInput): StartupRebuildDecision {
  const hasIndexedFiles = input.sourceFiles.some((file) => file.status === "indexed");
  const metaMismatch = input.schemaVersion !== input.currentSchemaVersion
    || input.parserVersion !== input.currentParserVersion
    || input.contractFingerprint !== input.currentContractFingerprint;
  const sourceRecordMismatch = input.sourceFiles.some((file) => file.status === "indexed" && (
    file.schemaVersion !== input.currentSchemaVersion
      || file.parserVersion !== input.currentParserVersion
      || file.contractFingerprint !== input.currentContractFingerprint
  ));
  return {
    hasIndexedFiles,
    metaMismatch,
    sourceRecordMismatch,
    needsRebuild: hasIndexedFiles && (metaMismatch || sourceRecordMismatch)
  };
}
