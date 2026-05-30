import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("non-website worktree hygiene guardrails", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/check-worktree-hygiene.mjs", "utf8");

  it("exposes strict unused and worktree hygiene scripts", () => {
    assert.equal(packageJson.scripts?.["check:unused"], "tsc --noEmit --noUnusedLocals --noUnusedParameters --pretty false");
    assert.equal(packageJson.scripts?.["check:worktree-hygiene"], "node scripts/check-worktree-hygiene.mjs");
  });

  it("guards generated cache, build, coverage, logs, and release zip artifacts", () => {
    for (const token of [
      ".codegraph/",
      "dist/",
      "website/dist/",
      "node_modules/",
      "coverage/",
      "*.log",
      ".DS_Store",
      "root-release-zip"
    ]) {
      assert.match(script, new RegExp(escapeRegExp(token)));
    }
  });

  it("locks repository line-ending and binary artifact attributes", () => {
    const attributes = readFileSync(".gitattributes", "utf8");
    assert.ok(existsSync(".gitattributes"));
    for (const token of [
      "* text=auto eol=lf",
      "*.ps1 text eol=crlf",
      "*.cmd text eol=crlf",
      "*.zip binary",
      "*.png binary"
    ]) {
      assert.match(attributes, new RegExp(escapeRegExp(token)));
      assert.match(script, new RegExp(escapeRegExp(token)));
    }
  });

  it("passes on the current tracked file set", () => {
    const output = execFileSync(process.execPath, ["scripts/check-worktree-hygiene.mjs"], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    assert.match(output, /Worktree hygiene check passed/);
    assert.match(output, /19\/19 checks passed/);
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
