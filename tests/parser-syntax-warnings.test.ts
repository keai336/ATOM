import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { collectMarkdownSyntaxWarnings as collectFromParser, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { collectMarkdownSyntaxWarnings } from "../src/parser/syntax-warnings";

describe("parser syntax warnings", () => {
  it("keeps warning detection stable through the dedicated module and markdown-parser re-export", () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-30 周六.md", `- [[钱包A]] 缺金额 #记账
- [[钱包A]] 多金额 #记账
  - -20
  - -30
- 阅读
  - 30
  - 5
- 冥想
  - 心情:5
`);

    const warnings = collectMarkdownSyntaxWarnings(snapshot);

    assert.deepEqual(collectFromParser(snapshot), warnings);
    assert.match(warnings.join("\n"), /parser:bill-missing-amount/);
    assert.match(warnings.join("\n"), /parser:bill-multiple-value-lines/);
    assert.match(warnings.join("\n"), /parser:event-multiple-value-lines/);
    assert.match(warnings.join("\n"), /parser:event-malformed-value-line/);
    assert.equal(new Set(warnings).size, warnings.length);
  });

  it("does not warn for inline currency bills or protocol-only child rows", () => {
    const snapshot = snapshotFromMarkdown("01 日记/2026-05-30 周六.md", `- [[钱包A]] 咖啡 -20 元 #记账
- [[钱包A]] 服务 #记账
  - -20
  - BILL:2026-05-30
  - SOURCE:[[票据]]
`);

    assert.deepEqual(collectMarkdownSyntaxWarnings(snapshot), []);
  });
});
