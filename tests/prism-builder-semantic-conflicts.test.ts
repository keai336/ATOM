import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ContractSemanticConflict } from "../src/contracts/application-contracts";
import {
  prismBuilderSemanticConflictChip,
  prismBuilderSemanticConflictKey,
  prismBuilderSemanticConflictMarker
} from "../src/plugin/prism-builder-semantic-conflicts";

describe("Prism Builder semantic conflict helpers", () => {
  const conflicts: ContractSemanticConflict[] = [
    {
      kind: "object-supertag",
      key: "钱包",
      severity: "fail",
      ownerApps: ["wallet", "finance"],
      contractIds: ["wallet", "finance"],
      message: "Wallet supertag conflict."
    },
    {
      kind: "object-type",
      key: "wallet",
      severity: "fail",
      ownerApps: ["wallet"],
      contractIds: ["wallet"],
      message: "Wallet object type conflict."
    },
    {
      kind: "protocol-alias",
      key: "记账",
      severity: "warn",
      ownerApps: ["wallet", "ledger", "finance", "budget"],
      contractIds: ["wallet", "ledger"],
      message: "Bill alias conflict."
    },
    {
      kind: "protocol-token",
      key: "记账",
      severity: "warn",
      ownerApps: ["ledger"],
      contractIds: ["ledger"],
      message: "Bill token conflict."
    }
  ];

  it("normalizes Builder semantic conflict lookup keys like facet tokens", () => {
    assert.equal(prismBuilderSemanticConflictKey("#记账"), "记账");
    assert.equal(prismBuilderSemanticConflictKey("[[Wallet.md]]"), "wallet.md");
    assert.equal(prismBuilderSemanticConflictKey(""), "");
  });

  it("builds sorted markers only for matching keys and conflict kinds", () => {
    const marker = prismBuilderSemanticConflictMarker({
      value: "#记账",
      kinds: ["protocol-token", "protocol-alias"],
      conflicts
    });

    assert.deepEqual(marker, {
      semanticConflictCount: 2,
      semanticConflictKinds: ["protocol-alias", "protocol-token"],
      semanticConflictOwners: ["budget", "finance", "ledger", "wallet"],
      semanticConflictMessages: ["Bill alias conflict.", "Bill token conflict."]
    });
    assert.deepEqual(prismBuilderSemanticConflictMarker({
      value: "#记账",
      kinds: ["object-type"],
      conflicts
    }), {});
  });

  it("formats conflict chips with the first three sorted owners", () => {
    assert.equal(prismBuilderSemanticConflictChip({}), "");
    assert.equal(prismBuilderSemanticConflictChip({
      semanticConflictCount: 2,
      semanticConflictOwners: ["budget", "finance", "ledger", "wallet"]
    }), "语义冲突:budget/finance/ledger");
    assert.equal(prismBuilderSemanticConflictChip({
      semanticConflictCount: 1
    }), "语义冲突:owner");
  });
});
