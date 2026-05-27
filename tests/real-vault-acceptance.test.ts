import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };

describe("M23 real-vault acceptance audit", () => {
  it("exposes a repeatable near-real vault acceptance command", () => {
    assert.equal(packageJson.scripts?.["audit:real-vault-acceptance"], "node --import tsx scripts/audit-real-vault-acceptance.mjs --strict");
  });

  it("validates wallet/project/Prism/date/token/object-identity acceptance paths", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-real-vault-acceptance-"));
    const jsonPath = join(dir, "real-vault-acceptance.json");
    const mdPath = join(dir, "real-vault-acceptance.md");

    execFileSync(process.execPath, [
      "--import",
      "tsx",
      "scripts/audit-real-vault-acceptance.mjs",
      "--strict",
      "--json",
      jsonPath,
      "--md",
      mdPath
    ], { stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      fixtureType?: string;
      summary?: { failed?: number; passed?: number; total?: number };
      checks?: Array<{ id: string; status: string }>;
    };
    const checkIds = new Set((report.checks ?? []).map((check) => check.id));

    assert.equal(report.fixtureType, "near-real-local-vault");
    assert.equal(report.summary?.failed, 0);
    assert.ok((report.summary?.passed ?? 0) >= 9);
    for (const id of [
      "wallet-profile-default-shape",
      "project-profile-direct-link",
      "shared-bill-dual-context",
      "prism-wallet-supertag-scope",
      "prism-current-file-vs-linked-target",
      "prism-date-condition-day-match",
      "obsidian-like-token-input",
      "object-identity-ambiguity-visible",
      "near-real-performance-budget"
    ]) {
      assert.ok(checkIds.has(id), `${id} should be covered`);
    }
  });
});
