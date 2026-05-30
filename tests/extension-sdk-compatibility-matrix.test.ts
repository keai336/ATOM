import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Extension SDK compatibility matrix", () => {
  const matrixPath = "docs/extension-sdk-compatibility-matrix.md";
  const matrix = readFileSync(matrixPath, "utf8");
  const extensionApi = readFileSync("docs/extension-api.md", "utf8");
  const loader = readFileSync("src/apps/external-loader.ts", "utf8");
  const api = readFileSync("src/api.ts", "utf8");
  const validator = readFileSync("scripts/validate-app-package.mjs", "utf8");
  const externalLoaderTest = readFileSync("tests/external-app-loader.test.ts", "utf8");
  const schema = JSON.parse(readFileSync("schemas/atom-app-package.schema.json", "utf8")) as AppPackageSchema;

  it("links the compatibility matrix from the Extension API docs", () => {
    assert.ok(existsSync(matrixPath), "compatibility matrix doc should exist");
    assert.match(extensionApi, new RegExp(escapeRegExp(matrixPath)));
    assert.match(matrix, /M25\.36 docs\/test\/example guardrail/);
    assert.match(matrix, /atom@1\.3\.0-rc\.19/);
    assert.match(matrix, /1\.3\.0-rc\.20/);
    assert.match(matrix, /does not change the loader, the package schema, runtime behavior, persisted data, or release artifact/);
  });

  it("documents every supported external package metadata surface", () => {
    for (const token of [
      "Package identity",
      "References and consumes",
      "Action declarations",
      "Prism preset declarations",
      "Semantic definitions",
      "Script declarations",
      "Docs and package files",
      "Readonly Extension API",
      "Registration Extension API",
      "Admin operations",
      "No external script execution",
      "No untrusted remote code loading"
    ]) {
      assert.match(matrix, new RegExp(escapeRegExp(token)));
    }
  });

  it("keeps the matrix aligned with schema enums and loader behavior", () => {
    for (const field of schema.required) assert.match(matrix, new RegExp(escapeRegExp(field)));
    for (const relation of schema.$defs.consumeBinding.properties.relation.enum) assert.match(matrix, new RegExp(escapeRegExp(relation)));
    for (const kind of schema.$defs.script.properties.kind.enum) assert.match(matrix, new RegExp(escapeRegExp(kind)));
    for (const override of schema.$defs.prismPresetV1.properties.allowedOverrides.items.enum) assert.match(matrix, new RegExp(escapeRegExp(override)));

    assert.match(loader, /validatePrismPreset/);
    assert.match(loader, /preflightExternalPackageSemantics/);
    assert.match(loader, /validatePackageFiles/);
    assert.match(loader, /isStableActionId/);
    assert.match(loader, /manifest\.json/);
    assert.match(validator, /manifest\.json", "atom-app\.json"/);
    assert.match(matrix, /manifest\.json/);
    assert.match(matrix, /atom-app\.json/);
  });

  it("locks the unsupported external script execution boundary", () => {
    assert.match(matrix, /The loader must not import, eval, or run script files/);
    assert.match(matrix, /Execution requires a separate trust-model milestone/);
    assert.match(externalLoaderTest, /throw new Error\('loader must not execute this file'\)/);
    assert.doesNotMatch(loader, /\beval\(/);
    assert.doesNotMatch(loader, /\bFunction\(/);
    assert.doesNotMatch(loader, /\bimport\(/);
  });

  it("records Extension API stability levels against actual API methods", () => {
    for (const method of [
      "registerAppPackage",
      "registerAppActions",
      "registerAtomType",
      "registerObjectType",
      "registerContract",
      "registerApplicationContract",
      "registerProjection",
      "registerView",
      "rebuildIndex",
      "diagnostics"
    ]) {
      assert.match(api, new RegExp(`${method}\\(`));
      assert.match(matrix, new RegExp(`${method}\\(\\)`));
    }
    assert.match(matrix, /Stable metadata registration/);
    assert.match(matrix, /experimental trusted APIs/);
    assert.match(matrix, /Admin only/);
  });

  it("keeps example coverage explicit and validates the current runnable example", () => {
    assert.ok(existsSync("examples/app-package/minimal/atom-app.json"));
    assert.ok(existsSync("examples/app-package/read-only-dashboard/manifest.json"));
    assert.ok(existsSync("examples/app-package/prism-preset/manifest.json"));
    assert.ok(existsSync("examples/app-package/semantic-shadow/manifest.json"));
    assert.match(matrix, /examples\/app-package\/minimal\/atom-app\.json/);
    assert.match(matrix, /examples\/app-package\/read-only-dashboard\/manifest\.json/);
    assert.match(matrix, /examples\/app-package\/prism-preset\/manifest\.json/);
    assert.match(matrix, /examples\/app-package\/semantic-shadow\/manifest\.json/);
    assert.match(matrix, /Current CLI example/);
    assert.match(matrix, /Current loader-compatible example/);
    assert.match(matrix, /App-owned `prism-preset@1` metadata/);
    assert.match(matrix, /Semantic preflight shadowed diagnostic example/);
    assert.match(matrix, /npm run validate:app-package -- examples\/app-package\/minimal\/atom-app\.json/);
    assert.match(matrix, /npm run validate:app-package -- examples\/app-package\/read-only-dashboard/);
    assert.match(matrix, /npm run validate:app-package -- examples\/app-package\/prism-preset/);
    assert.match(matrix, /npm run validate:app-package -- examples\/app-package\/semantic-shadow/);
  });
});

interface AppPackageSchema {
  required: string[];
  $defs: {
    consumeBinding: { properties: { relation: { enum: string[] } } };
    script: { properties: { kind: { enum: string[] } } };
    prismPresetV1: { properties: { allowedOverrides: { items: { enum: string[] } } } };
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
