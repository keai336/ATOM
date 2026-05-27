import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("semantic boundary audit", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts?: Record<string, string>;
  };
  const script = readFileSync("scripts/audit-semantic-boundary.mjs", "utf8");
  const residualRegister = JSON.parse(readFileSync("scripts/semantic-boundary-residuals.json", "utf8")) as {
    schema: string;
    allowedPrismMirrors: Array<{ id: string; migrationTarget: string }>;
    parserObjectDefinitions: Array<{ id: string; objectType: string; supertags: string[]; migrationTarget: string }>;
    parserProtocolTokens: Array<{ id: string; token: string; aliases: string[]; migrationTarget: string }>;
    legacyBusinessResiduals: Array<{ id: string; migrationTarget: string }>;
  };

  it("exposes a strict semantic boundary audit command", () => {
    assert.equal(packageJson.scripts?.["audit:semantic-boundary"], "node scripts/audit-semantic-boundary.mjs --strict");
    for (const id of [
      "prism-import-boundary",
      "semantic-residual-register",
      "parser-object-definition-ownership",
      "parser-protocol-token-ownership",
      "prism-domain-keywords",
      "parser-protocol-docs",
      "projection-version-coverage",
      "contract-version-coverage",
      "app-preset-boundary",
      "legacy-core-parser-business-residuals"
    ]) {
      assert.match(script, new RegExp(id));
    }
    assert.match(script, /plugin-semantic-boundary-/);
    assert.match(script, /semantic-boundary-residuals\.json/);
    assert.equal(residualRegister.schema, "semantic-boundary-residuals@1");
    assert.ok(residualRegister.allowedPrismMirrors.some((entry) => entry.id === "prism-provenance-journal-tag"));
    assert.deepEqual(
      residualRegister.parserObjectDefinitions.map((entry) => entry.objectType).sort(),
      ["person", "project", "task", "wallet"]
    );
    assert.ok(residualRegister.parserObjectDefinitions.every((entry) => entry.supertags.length > 0));
    assert.ok(residualRegister.parserObjectDefinitions.every((entry) => entry.migrationTarget.includes("app-owned object definition registry")));
    assert.deepEqual(
      residualRegister.parserProtocolTokens.map((entry) => entry.token).sort(),
      ["#记账", "BILL", "LIFE", "MULTI", "REPAY/还款", "SOURCE"]
    );
    assert.ok(residualRegister.parserProtocolTokens.every((entry) => entry.aliases.length > 0));
    assert.ok(residualRegister.parserProtocolTokens.every((entry) => entry.migrationTarget.includes("protocol")));
    assert.equal(residualRegister.legacyBusinessResiduals.some((entry) => entry.id.startsWith("runtime-finance-")), false);
    assert.ok(residualRegister.legacyBusinessResiduals.every((entry) => entry.migrationTarget.length > 0));
  });

  it("generates a strict machine-readable report for the current boundary", () => {
    const dir = mkdtempSync(join(tmpdir(), "atom-semantic-boundary-"));
    const jsonPath = join(dir, "semantic-boundary.json");
    const mdPath = join(dir, "semantic-boundary.md");

    execFileSync(process.execPath, [
      "scripts/audit-semantic-boundary.mjs",
      "--json",
      jsonPath,
      "--md",
      mdPath,
      "--strict"
    ], { cwd: process.cwd(), stdio: "pipe" });

    const report = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      summary: { failed: number; warned: number };
      warningSummary: {
        totalWarningChecks: number;
        registeredWarningGroups: number;
        unregisteredWarningEvidence: number;
        interpretation: string;
        groups: Array<{ checkId: string; id: string; token?: string; objectType?: string; hitCount: number; migrationTarget: string }>;
      };
      checks: Array<{ id: string; status: string; detail: string; evidence: Array<{ residualId?: string; token?: string }>; warningGroups: unknown[] }>;
    };
    assert.equal(report.summary.failed, 0);
    assert.equal(report.warningSummary.totalWarningChecks, 3);
    assert.equal(report.warningSummary.unregisteredWarningEvidence, 0);
    assert.ok(report.warningSummary.registeredWarningGroups >= 12);
    assert.match(report.warningSummary.interpretation, /registered compatibility debt/i);
    assert.ok(report.warningSummary.groups.some((group) => group.id === "parser-wallet-object-definition" && group.objectType === "wallet"));
    assert.ok(report.warningSummary.groups.some((group) => group.id === "parser-source-protocol-token" && group.token === "SOURCE" && group.hitCount >= 1));
    assert.ok(report.warningSummary.groups.every((group) => group.migrationTarget.length > 0));
    assert.ok(report.checks.find((check) => check.id === "prism-import-boundary" && check.status === "pass"));
    assert.ok(report.checks.find((check) => check.id === "semantic-residual-register" && check.status === "pass"));
    const objectDefinitionCheck = report.checks.find((check) => check.id === "parser-object-definition-ownership");
    assert.ok(objectDefinitionCheck);
    assert.equal(objectDefinitionCheck.status, "warn");
    assert.match(objectDefinitionCheck.detail, /Registered compatibility debt/);
    assert.ok(objectDefinitionCheck.warningGroups.length >= 4);
    assert.ok(objectDefinitionCheck.evidence.every((item) => item.residualId));
    const protocolTokenCheck = report.checks.find((check) => check.id === "parser-protocol-token-ownership");
    assert.ok(protocolTokenCheck);
    assert.equal(protocolTokenCheck.status, "warn");
    assert.match(protocolTokenCheck.detail, /Registered compatibility debt/);
    assert.ok(protocolTokenCheck.warningGroups.length >= 6);
    assert.ok(protocolTokenCheck.evidence.every((item) => item.residualId && item.token));
    assert.ok(report.checks.find((check) => check.id === "prism-domain-keywords" && check.status === "pass"));
    assert.ok(report.checks.find((check) => check.id === "parser-protocol-docs" && check.status === "pass"));
    assert.ok(report.checks.find((check) => check.id === "projection-version-coverage" && check.status === "pass"));
    assert.ok(report.checks.find((check) => check.id === "contract-version-coverage" && check.status === "pass"));
    assert.ok(report.checks.find((check) => check.id === "app-preset-boundary" && check.status === "pass"));
    const legacyCheck = report.checks.find((check) => check.id === "legacy-core-parser-business-residuals");
    assert.ok(legacyCheck);
    assert.equal(legacyCheck.status, "warn");
    assert.match(legacyCheck.detail, /Registered compatibility debt/);
    assert.ok(legacyCheck.warningGroups.length >= 2);
    const markdown = readFileSync(mdPath, "utf8");
    assert.match(markdown, /Plugin Semantic Boundary Audit/);
    assert.match(markdown, /Warning interpretation/);
    assert.match(markdown, /Registered Warning Groups/);
    assert.match(markdown, /parser-source-protocol-token \(SOURCE\)/);
  });
});
