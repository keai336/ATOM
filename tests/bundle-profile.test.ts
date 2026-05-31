import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("bundle ownership profile", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const script = readFileSync("scripts/audit-bundle-profile.mjs", "utf8");
  const docs = readFileSync("docs/bundle-ownership-profile.md", "utf8");

  it("exposes a strict metafile profile command", () => {
    assert.equal(packageJson.scripts?.["audit:bundle-profile"], "node scripts/audit-bundle-profile.mjs --strict");
    assert.match(script, /metafile:\s*true/);
    assert.match(script, /write:\s*false/);
    assert.match(script, /trackedMatchesGenerated/);
    assert.match(docs, /do not prove semantic duplication/);
  });

  it("generates owner and top-input attribution for tracked main.js", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-bundle-profile-"));
    const jsonPath = join(dir, "profile.json");
    const mdPath = join(dir, "profile.md");

    execFileSync(process.execPath, [
      "scripts/audit-bundle-profile.mjs",
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      status: string;
      bundle: { trackedMatchesGenerated: boolean; trackedBytes: number; warnBytes: number; maxBytes: number };
      summary: { inputs: number; owners: number; failures: number };
      owners: Array<{ owner: string; bytesInOutput: number }>;
      topInputs: Array<{ path: string; owner: string; bytesInOutput: number }>;
    };
    assert.equal(report.status, "pass");
    assert.equal(report.bundle.trackedMatchesGenerated, true);
    assert.ok(report.bundle.trackedBytes <= report.bundle.warnBytes);
    assert.ok(report.bundle.trackedBytes <= report.bundle.maxBytes);
    assert.equal(report.summary.failures, 0);
    assert.ok(report.summary.inputs > 0);
    assert.ok(report.summary.owners > 0);
    assert.ok(report.owners.some((owner) => owner.owner === "dependency:chart.js"));
    assert.ok(report.topInputs.length > 0);
    assert.match(readFileSync(mdPath, "utf8"), /Plugin Bundle Ownership Profile/);
  });

  it("documents a tooling-only no-alias boundary", () => {
    assert.match(docs, /tooling, tests, docs, and evidence only/);
    assert.match(docs, /Do not add `Atom\*` compatibility aliases/);
    assert.match(docs, /`LifeOS\*` remain the current supported names/);
  });
});
