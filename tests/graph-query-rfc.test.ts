import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Graph Query V1 RFC", () => {
  const rfcPath = "docs/rfcs/graph-query-v1.md";
  const rfc = readFileSync(rfcPath, "utf8");
  const semanticDictionary = readFileSync("docs/concepts/semantic-system.md", "utf8");
  const m22Goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");

  it("exists as a docs-first RFC with a stable proposed schema name", () => {
    assert.equal(existsSync(rfcPath), true);
    assert.match(rfc, /graph-query@1/);
    assert.match(rfc, /proposal \/ docs-first/);
    assert.match(rfc, /不刷新 release zip/);
  });

  it("defines the required graph traversal vocabulary", () => {
    for (const term of [
      "atom-object-link",
      "object-object-relation",
      "source-evidence",
      "app-owned-relation",
      "outgoing",
      "incoming",
      "both",
      "defaultDepth: 1",
      "maxDepth",
      "maxNodes",
      "maxEdges",
      "timeoutMs",
      "visitedKey",
      "cycle",
      "wallet",
      "object",
      "source",
      "unknown",
      "objectTypes",
      "supertags"
    ]) {
      assert.match(rfc, new RegExp(escapeRegExp(term)));
    }
  });

  it("keeps Prism V1 direct-link scope separate from multi-hop traversal", () => {
    for (const scope of ["linked-to-current", "linked-to-target", "linked-to-supertag"]) {
      assert.match(rfc, new RegExp(escapeRegExp(scope)));
    }
    assert.match(rfc, /Prism V1 不新增 graph traversal scope/);
    assert.match(rfc, /不能把该业务口径折叠进 `linked-to-supertag`/);
    assert.match(rfc, /独立 `graph-query@1` spec/);
  });

  it("documents Script and future Prism consumption without changing runtime schemas", () => {
    assert.match(rfc, /query\.graph/);
    assert.match(rfc, /graph 负责找关系候选/);
    assert.match(rfc, /query\/prism 负责字段条件/);
    assert.match(rfc, /`PARSER_VERSION` 不变/);
    assert.match(rfc, /`INDEX_SCHEMA_VERSION` 不变/);
    assert.match(rfc, /`PRISM_SCHEMA_V1` 不变/);
  });

  it("is linked from the semantic dictionary and M22 goal", () => {
    assert.match(semanticDictionary, /graph-query-v1\.md/);
    assert.match(m22Goal, /graph-query-v1\.md/);
    assert.match(m22Goal, /M22\.8 Graph Query RFC/);
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
