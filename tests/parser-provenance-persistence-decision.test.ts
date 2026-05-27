import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { INDEX_SCHEMA_VERSION, PARSER_VERSION } from "../src/constants";

describe("parser provenance persistence decision", () => {
  const reportPath = "reports/m22.29-parser-provenance-persistence-decision-2026-05-27.zh.md";
  const report = readFileSync(reportPath, "utf8");
  const types = readFileSync("src/types.ts", "utf8");
  const markdownParser = readFileSync("src/parser/markdown-parser.ts", "utf8");
  const m22Goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
  const semanticDictionary = readFileSync("docs/concepts/semantic-system.md", "utf8");
  const evidenceIndex = readFileSync("reports/current-line-evidence-index-2026-05-26.zh.md", "utf8");

  it("records the decision to keep parser provenance non-persistent", () => {
    assert.equal(existsSync(reportPath), true);
    assert.match(report, /继续保持“派生 trace”/);
    assert.match(report, /暂不进入持久事实层/);
    assert.match(report, /不刷新 release zip/);
    assert.match(report, /`PARSER_VERSION` 保持 `1\.0\.2`/);
    assert.match(report, /`INDEX_SCHEMA_VERSION` 保持 `4`/);
  });

  it("keeps AtomRecord free of persisted provenance fields", () => {
    const atomRecord = extractInterface(types, "AtomRecord");
    for (const forbidden of [
      "provenance",
      "debugTrace",
      "parserTrace",
      "protocolOccurrences",
      "protocolProvenance",
      "semanticOccurrences"
    ]) {
      assert.doesNotMatch(atomRecord, new RegExp(forbidden, "i"), `${forbidden} must not be persisted on AtomRecord`);
    }
  });

  it("keeps neutral protocol occurrence extraction outside the default parser output path", () => {
    assert.doesNotMatch(markdownParser, /protocol-token-provenance/);
    assert.doesNotMatch(markdownParser, /extractProtocolTokenOccurrences/);
    assert.doesNotMatch(markdownParser, /SemanticProtocolTokenOccurrence/);
  });

  it("keeps parser and index versions unchanged", () => {
    assert.equal(PARSER_VERSION, "1.0.2");
    assert.equal(INDEX_SCHEMA_VERSION, 4);
  });

  it("links the decision from M22 goal, semantic dictionary, and current evidence", () => {
    for (const content of [m22Goal, semanticDictionary, evidenceIndex]) {
      assert.match(content, /m22\.29-parser-provenance-persistence-decision-2026-05-27\.zh\.md/);
      assert.match(content, /Parser provenance/i);
    }
  });
});

function extractInterface(source: string, name: string): string {
  const match = source.match(new RegExp(`export interface ${name} \\{[\\s\\S]*?\\n\\}`));
  assert.ok(match, `${name} interface should exist`);
  return match[0];
}
