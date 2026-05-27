import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";

describe("diagnostics companion validation", () => {
  it("requires current version, export source, V2 payload and projection version consistency", async () => {
    const fixture = createFixture();
    const validate = await loadValidator();
    const valid = await validate(fixture.options);
    assert.equal(valid.status, "pass");

    const stale = JSON.parse(readFileSync(fixture.companionPath, "utf8"));
    stale.pluginVersion = "1.3.0-rc.10";
    stale.diagnostics.projectionPayloadCompatibility.projectionVersions.walletSummary = "9";
    writeFileSync(fixture.companionPath, JSON.stringify(stale, null, 2), "utf8");
    const invalid = await validate(fixture.options);
    assert.equal(invalid.status, "fail");
    assert.ok(invalid.checks.some((check: { id: string; status: string }) => check.id === "plugin-version" && check.status === "fail"));
    assert.ok(invalid.checks.some((check: { id: string; status: string }) => check.id === "projection-payload-versions" && check.status === "fail"));
  });

  it("rejects a companion detached from its app output capture", async () => {
    const fixture = createFixture();
    const validate = await loadValidator();
    const detached = JSON.parse(readFileSync(fixture.companionPath, "utf8"));
    detached.diagnostics.index.projections = 99;
    writeFileSync(fixture.companionPath, JSON.stringify(detached, null, 2), "utf8");
    const invalid = await validate(fixture.options);
    assert.equal(invalid.status, "fail");
    assert.ok(invalid.checks.some((check: { id: string; status: string }) => check.id === "capture-index" && check.status === "fail"));
  });

  it("rejects false payload schema and persisted-change declarations", async () => {
    const fixture = createFixture();
    const validate = await loadValidator();
    const falseDeclaration = JSON.parse(readFileSync(fixture.companionPath, "utf8"));
    falseDeclaration.diagnostics.projectionPayloadCompatibility.schema = "legacy-flattened";
    falseDeclaration.diagnostics.projectionPayloadCompatibility.persistedPayloadChanged = false;
    falseDeclaration.diagnostics.releasePackaging.persistedProjectionPayloadChanged = false;
    writeFileSync(fixture.companionPath, JSON.stringify(falseDeclaration, null, 2), "utf8");
    const invalid = await validate(fixture.options);
    assert.equal(invalid.status, "fail");
    assert.ok(invalid.checks.some((check: { id: string; status: string }) => check.id === "projection-payload-schema" && check.status === "fail"));
    assert.ok(invalid.checks.some((check: { id: string; status: string }) => check.id === "projection-payload-persisted-change" && check.status === "fail"));
  });

  it("keeps strict audit integration and legacy mirror no-go evidence explicit", () => {
    const audit = readFileSync("scripts/audit-ui-screenshots.mjs", "utf8");
    const report = readFileSync("reports/m22.41-projection-payload-evidence-hardening-2026-05-27.zh.md", "utf8");
    const goal = readFileSync("docs/goals/M22-semantic-system-optimization/M22.1-semantic-system-optimization-master-goal.md", "utf8");
    assert.match(audit, /validateDiagnosticsCompanion/);
    assert.match(audit, /companionValid === companionRows\.length/);
    assert.match(report, /NO-GO：不移除/);
    assert.match(report, /compatibility proof/);
    assert.match(goal, /M22\.41 Projection Payload Legacy Exit Criteria And Evidence Hardening/);
    assert.match(goal, /当前为 \*\*No-Go\*\*，不得删除/);
  });
});

async function loadValidator() {
  const module = await import(pathToFileURL(resolve("scripts/diagnostics-companion-validation.mjs")).href);
  return module.validateDiagnosticsCompanion as (options: Record<string, unknown>) => Promise<{
    status: string;
    checks: Array<{ id: string; status: string }>;
  }>;
}

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), "atom-companion-validation-"));
  const repoRoot = join(root, "workspace");
  const pluginRoot = join(repoRoot, "lifeos-plugin");
  const reportsDir = join(repoRoot, "reports");
  mkdirSync(join(pluginRoot, "src", "projection"), { recursive: true });
  mkdirSync(join(pluginRoot, "src"), { recursive: true });
  mkdirSync(reportsDir, { recursive: true });

  writeFileSync(join(pluginRoot, "src", "projection", "builtin-projections.ts"), "const payload = createProjectionPayloadV2({});\n", "utf8");
  writeFileSync(join(pluginRoot, "src", "constants.ts"), `export const PROJECTION_VERSIONS = {
  walletSummary: "10",
  projectSummary: "12"
} as const;\n`, "utf8");

  const generatedAt = "2026-05-27T12:16:55.250Z";
  const index = { sourceFiles: 1, projections: 2 };
  const appOutputPath = join(reportsDir, "plugin-app-output-test.json");
  writeFileSync(appOutputPath, JSON.stringify({ generatedAt, vaultPath: "vault", index }, null, 2), "utf8");
  const companionPath = join(reportsDir, "diagnostics.json");
  writeFileSync(companionPath, JSON.stringify({
    capturedAt: generatedAt,
    pluginVersion: "1.3.0-rc.11",
    source: "export-app-output plus projection raw tests",
    appOutput: "reports/plugin-app-output-test.json",
    diagnostics: {
      generatedAt,
      vaultPath: "vault",
      index,
      projectionPayloadCompatibility: {
        schema: "projection-payload@2",
        persistedPayloadChanged: true,
        projectionVersions: { walletSummary: "10", projectSummary: "12" }
      },
      releasePackaging: {
        runtimeVersion: "1.3.0-rc.11",
        persistedProjectionPayloadChanged: true
      }
    }
  }, null, 2), "utf8");
  return {
    companionPath,
    options: { filePath: companionPath, pluginVersion: "1.3.0-rc.11", repoRoot, pluginRoot }
  };
}
