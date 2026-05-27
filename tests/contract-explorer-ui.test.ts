import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("contract explorer semantic conflict UI", () => {
  const diagnostics = readFileSync("src/view/views/diagnostics.ts", "utf8");
  const styles = readFileSync("styles.css", "utf8");

  it("surfaces semantic conflicts in the contract graph and diagnostics panes", () => {
    assert.match(diagnostics, /registry\.semanticConflicts\(\)/);
    assert.match(diagnostics, /registry\.semanticConflicts\(contract\.id\)/);
    assert.match(diagnostics, /renderContractSemanticConflictGraph/);
    assert.match(diagnostics, /renderContractSemanticConflictList/);
    assert.match(diagnostics, /contractSemanticConflictLabel/);
    assert.match(diagnostics, /atom-contract-semantic-conflict/);
    assert.match(diagnostics, /data-conflict-kind/);
    assert.match(diagnostics, /语义冲突边/);
    assert.match(diagnostics, /has-semantic-conflict/);
  });

  it("styles semantic conflict graph chips separately from ordinary resources", () => {
    assert.match(styles, /\.atom-contract-graph-stack\.is-conflicts/);
    assert.match(styles, /\.atom-contract-graph-row\.has-semantic-conflict/);
    assert.match(styles, /\.atom-contract-semantic-conflicts/);
    assert.match(styles, /\.atom-contract-semantic-conflict-title/);
    assert.match(styles, /\.atom-contract-semantic-conflict-message/);
  });
});
