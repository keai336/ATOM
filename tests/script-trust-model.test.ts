import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("atom-script trust model documentation", () => {
  const runner = readFileSync("src/script/script-runner.ts", "utf8");
  const docs = readFileSync("docs/script-trust-model.md", "utf8");

  it("documents that atom-script is trusted-local rather than a hard sandbox", () => {
    assert.match(docs, /trusted-local/);
    assert.match(docs, /not a hard sandbox/);
    assert.match(docs, /defensive guardrail, not a proof of confinement/);
    assert.match(docs, /New script-facing capabilities must be reviewed as API surface changes/);
  });

  it("keeps blocked capability docs aligned with runner precheck rules", () => {
    for (const rule of ["import", "require", "eval", "Function", "window.fetch", "XMLHttpRequest", "navigator.sendBeacon"]) {
      assert.match(runner, new RegExp(`rule: "${escapeRegExp(rule)}"`));
      assert.match(docs, new RegExp(escapeRegExp(rule.replace("window.", ""))));
    }
    assert.match(runner, /MAX_SCRIPT_LENGTH = 10 \* 1024/);
    assert.match(docs, /10KB/);
  });

  it("documents absent raw runtime capabilities", () => {
    for (const term of ["raw Obsidian `app`", "low-level `ViewKit`", "raw `IndexStore`", "Extension API registration methods"]) {
      assert.match(docs, new RegExp(escapeRegExp(term)));
    }
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
