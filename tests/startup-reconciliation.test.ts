import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { evaluateStartupRebuild } from "../src/core/runtime/StartupReconciliation";
import type { SourceFileRecord } from "../src/types";

describe("startup reconciliation", () => {
  it("does not rebuild an empty index even when metadata is missing", () => {
    const decision = evaluateStartupRebuild({
      schemaVersion: null,
      parserVersion: null,
      contractFingerprint: null,
      currentSchemaVersion: 4,
      currentParserVersion: "1.0.2",
      currentContractFingerprint: "contract@1",
      sourceFiles: []
    });

    assert.equal(decision.hasIndexedFiles, false);
    assert.equal(decision.metaMismatch, true);
    assert.equal(decision.sourceRecordMismatch, false);
    assert.equal(decision.needsRebuild, false);
  });

  it("rebuilds indexed files when stored metadata drifts", () => {
    const decision = evaluateStartupRebuild({
      schemaVersion: 3,
      parserVersion: "1.0.2",
      contractFingerprint: "contract@1",
      currentSchemaVersion: 4,
      currentParserVersion: "1.0.2",
      currentContractFingerprint: "contract@1",
      sourceFiles: [sourceFile("journal/day.md")]
    });

    assert.equal(decision.hasIndexedFiles, true);
    assert.equal(decision.metaMismatch, true);
    assert.equal(decision.sourceRecordMismatch, false);
    assert.equal(decision.needsRebuild, true);
  });

  it("rebuilds when an indexed source record carries stale schema, parser, or contract metadata", () => {
    const decision = evaluateStartupRebuild({
      schemaVersion: 4,
      parserVersion: "1.0.2",
      contractFingerprint: "contract@1",
      currentSchemaVersion: 4,
      currentParserVersion: "1.0.2",
      currentContractFingerprint: "contract@1",
      sourceFiles: [
        sourceFile("journal/current.md"),
        { ...sourceFile("journal/stale.md"), contractFingerprint: "contract@0" },
        { ...sourceFile("journal/deleted.md"), status: "deleted", contractFingerprint: "contract@0" }
      ]
    });

    assert.equal(decision.metaMismatch, false);
    assert.equal(decision.sourceRecordMismatch, true);
    assert.equal(decision.needsRebuild, true);
  });

  it("keeps current indexed files on the incremental recovery path", () => {
    const decision = evaluateStartupRebuild({
      schemaVersion: 4,
      parserVersion: "1.0.2",
      contractFingerprint: "contract@1",
      currentSchemaVersion: 4,
      currentParserVersion: "1.0.2",
      currentContractFingerprint: "contract@1",
      sourceFiles: [sourceFile("journal/day.md")]
    });

    assert.equal(decision.hasIndexedFiles, true);
    assert.equal(decision.metaMismatch, false);
    assert.equal(decision.sourceRecordMismatch, false);
    assert.equal(decision.needsRebuild, false);
  });
});

function sourceFile(path: string): SourceFileRecord {
  return {
    path,
    mtime: 1,
    size: 1,
    contentHash: "hash",
    indexedAt: 1,
    parserVersion: "1.0.2",
    contractFingerprint: "contract@1",
    schemaVersion: 4,
    status: "indexed"
  };
}
