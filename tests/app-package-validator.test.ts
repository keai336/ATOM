import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("app package validation CLI", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
  const docs = readFileSync("docs/extension-api.md", "utf8");

  it("exposes a package authoring validation command and docs entry", () => {
    assert.equal(packageJson.scripts?.["validate:app-package"], "node scripts/validate-app-package.mjs");
    assert.match(docs, /npm run validate:app-package -- examples\/app-package\/minimal\/atom-app\.json/);
    assert.match(docs, /lowercase dot-notation action ids/);
  });

  it("validates the minimal example manifest by file or folder", () => {
    const byFile = runValidator("examples/app-package/minimal/atom-app.json");
    assert.equal(byFile.status, 0, byFile.stderr);
    assert.match(byFile.stdout, /validation passed/i);

    const byFolder = runValidator("examples/app-package/minimal");
    assert.equal(byFolder.status, 0, byFolder.stderr);
    assert.match(byFolder.stdout, /atom-app\.json/);
  });

  it("rejects unsafe declared file paths", () => {
    const manifest = writeFixture({ docs: ["../README.md"] });
    const result = runValidator(manifest);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /docs\[0\] must be a safe relative path/);
  });

  it("rejects invalid app ids", () => {
    const manifest = writeFixture({ id: "Bad App" });
    const result = runValidator(manifest);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /id must use lowercase kebab-case/);
  });

  it("rejects invalid consume relations", () => {
    const manifest = writeFixture({
      consumes: [{ atomRef: "event", relation: "nearby", description: "Invalid relation." }]
    });
    const result = runValidator(manifest);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /consumes\[0\]\.relation is invalid/);
  });

  it("rejects invalid action ids", () => {
    const manifest = writeFixture({ actions: ["Bad Action"] });
    const result = runValidator(manifest);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /actions\[0\] must use lowercase dot notation/);
  });

  it("rejects malformed semantic definition declarations", () => {
    const manifest = writeFixture({
      semanticDefinitions: {
        objectDefinitions: [{ objectType: "wallet", supertags: [], description: "" }],
        protocolTokens: [{ token: "#记账", aliases: [], kind: "unknown", description: "" }]
      }
    });
    const result = runValidator(manifest);

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /semanticDefinitions\.objectDefinitions\[0\]\.supertags/);
    assert.match(result.stderr, /semanticDefinitions\.protocolTokens\[0\]\.kind is invalid/);
  });
});

function runValidator(target: string) {
  return spawnSync(process.execPath, ["scripts/validate-app-package.mjs", target], {
    cwd: process.cwd(),
    encoding: "utf8"
  });
}

function writeFixture(overrides: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), "atom-app-package-"));
  writeFileSync(join(dir, "README.md"), "# Fixture\n", "utf8");
  const manifest = {
    id: "sample-dashboard",
    title: "Sample Dashboard",
    version: "0.1.0",
    description: "Fixture package.",
    atomRefs: ["event"],
    objectRefs: [],
    contracts: [],
    consumes: [{ atomRef: "event", relation: "any", description: "Reads events." }],
    resources: [],
    views: ["sample-dashboard.overview"],
    templates: [],
    actions: ["sample-dashboard.open"],
    scripts: [],
    docs: ["README.md"],
    relationGraph: "event -> sample",
    ...overrides
  };
  const manifestPath = join(dir, "atom-app.json");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  return manifestPath;
}
