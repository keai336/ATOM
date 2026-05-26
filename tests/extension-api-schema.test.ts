import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("Extension API and app package schema", () => {
  const api = readFileSync("src/api.ts", "utf8");
  const loader = readFileSync("src/apps/external-loader.ts", "utf8");
  const docs = readFileSync("docs/extension-api.md", "utf8");
  const schema = JSON.parse(readFileSync("schemas/atom-app-package.schema.json", "utf8")) as AppPackageSchema;

  it("documents API stability levels and every public registration method", () => {
    for (const section of ["Stable readonly", "Stable metadata registration", "Experimental registration", "Admin operations"]) {
      assert.match(docs, new RegExp(section));
    }
    for (const method of [
      "registerAtomType",
      "registerObjectType",
      "registerContract",
      "registerApplicationContract",
      "registerAppPackage",
      "registerAppActions",
      "registerProjection",
      "registerView",
      "rebuildIndex",
      "diagnostics"
    ]) {
      assert.match(api, new RegExp(`${method}\\(`));
      assert.match(docs, new RegExp(`${method}\\(\\)`));
    }
    assert.match(docs, /schemas\/atom-app-package\.schema\.json/);
  });

  it("keeps the JSON Schema aligned with current loader-required manifest fields", () => {
    assert.deepEqual(schema.required, [
      "id",
      "title",
      "version",
      "description",
      "atomRefs",
      "objectRefs",
      "contracts",
      "consumes",
      "resources",
      "views",
      "templates",
      "docs",
      "relationGraph"
    ]);
    assert.match(loader, /const requiredStrings = \["id", "title", "version", "description", "relationGraph"\]/);
    assert.match(loader, /const requiredStringArrays = \["atomRefs", "objectRefs", "contracts", "resources", "views", "templates", "docs"\]/);
    assert.deepEqual(schema.$defs.consumeBinding.properties.relation.enum, ["any", "linkedToSelf", "resourceOfObject", "extensionOfAtom"]);
    assert.deepEqual(schema.$defs.script.properties.kind.enum, ["register", "runtime-contract", "application-contract", "view", "projection", "template", "utility"]);
  });

  it("validates representative valid and invalid manifests against the schema artifact", () => {
    const valid = {
      id: "sample",
      title: "Sample App",
      version: "1",
      description: "External app manifest.",
      atomRefs: ["event"],
      objectRefs: [],
      contracts: [],
      consumes: [{ atomRef: "event", relation: "any", description: "Reads events." }],
      resources: [],
      views: [],
      templates: [],
      actions: ["sample.open"],
      scripts: [{ id: "register", path: "scripts/register.js", kind: "register", description: "Register sample app." }],
      prismPresets: [{
        schema: "prism-preset@1",
        id: "sample.link-rank",
        appId: "sample",
        label: "Link Rank",
        description: "Aggregate event links.",
        spec: { schema: "prism@1", source: {}, transform: {}, measure: {}, visual: {} },
        allowedOverrides: ["scope", "filters"]
      }],
      docs: ["README.md"],
      relationGraph: "event -> sample"
    };
    assert.deepEqual(validateManifest(schema, valid), []);

    const invalid = {
      ...valid,
      id: "Bad App",
      atomRefs: "event",
      consumes: [{ atomRef: "event", objectRef: "person", relation: "nearby", description: "" }],
      actions: ["Bad Action"],
      scripts: [{ id: "", path: "../register.js", kind: "unsafe", description: "" }],
      docs: ["../README.md"]
    };
    const errors = validateManifest(schema, invalid).join("\n");
    assert.match(errors, /id pattern/);
    assert.match(errors, /atomRefs must be an array/);
    assert.match(errors, /consumes\[0\] must declare exactly one ref/);
    assert.match(errors, /consumes\[0\]\.relation is invalid/);
    assert.match(errors, /actions\[0\] pattern/);
    assert.match(errors, /scripts\[0\]\.path pattern/);
    assert.match(errors, /docs\[0\] pattern/);
  });
});

interface AppPackageSchema {
  required: string[];
  properties: Record<string, SchemaProperty>;
  $defs: {
    consumeBinding: { properties: { relation: { enum: string[] } } };
    script: { properties: { kind: { enum: string[] }; path: { pattern: string } } };
    prismPresetV1: { properties: { allowedOverrides: { items: { enum: string[] } } } };
  };
}

interface SchemaProperty {
  type?: string;
  pattern?: string;
  items?: SchemaProperty;
}

function validateManifest(schema: AppPackageSchema, manifest: Record<string, unknown>): string[] {
  const errors: string[] = [];
  for (const key of schema.required) {
    if (manifest[key] === undefined) errors.push(`${key} is required`);
  }
  for (const [key, property] of Object.entries(schema.properties)) {
    if (manifest[key] === undefined) continue;
    if (property.type === "array" && !Array.isArray(manifest[key])) errors.push(`${key} must be an array`);
    if (property.type === "string" && typeof manifest[key] !== "string") errors.push(`${key} must be a string`);
    if (property.pattern && typeof manifest[key] === "string" && !new RegExp(property.pattern).test(String(manifest[key]))) {
      errors.push(`${key} pattern`);
    }
  }
  validateStringArrayPattern(errors, schema, manifest, "actions");
  validateStringArrayPattern(errors, schema, manifest, "docs");
  validateConsumes(errors, schema, manifest.consumes);
  validateScripts(errors, schema, manifest.scripts);
  validatePrismPresets(errors, schema, manifest.prismPresets);
  return errors;
}

function validateStringArrayPattern(errors: string[], schema: AppPackageSchema, manifest: Record<string, unknown>, key: "actions" | "docs"): void {
  const values = manifest[key];
  if (!Array.isArray(values)) return;
  const pattern = schema.properties[key].items?.pattern;
  if (!pattern) return;
  values.forEach((value, index) => {
    if (typeof value !== "string" || !new RegExp(pattern).test(value)) errors.push(`${key}[${index}] pattern`);
  });
}

function validateConsumes(errors: string[], schema: AppPackageSchema, consumes: unknown): void {
  if (!Array.isArray(consumes)) return;
  const relationEnum = schema.$defs.consumeBinding.properties.relation.enum;
  consumes.forEach((binding, index) => {
    const record = binding as Record<string, unknown>;
    const refCount = ["atomRef", "objectRef", "extensionRef", "resourceRef"].filter((key) => typeof record[key] === "string" && String(record[key]).trim()).length;
    if (refCount !== 1) errors.push(`consumes[${index}] must declare exactly one ref`);
    if (!relationEnum.includes(String(record.relation ?? ""))) errors.push(`consumes[${index}].relation is invalid`);
    if (typeof record.description !== "string" || !record.description.trim()) errors.push(`consumes[${index}].description is required`);
  });
}

function validateScripts(errors: string[], schema: AppPackageSchema, scripts: unknown): void {
  if (!Array.isArray(scripts)) return;
  const kindEnum = schema.$defs.script.properties.kind.enum;
  const pathPattern = schema.$defs.script.properties.path.pattern;
  scripts.forEach((script, index) => {
    const record = script as Record<string, unknown>;
    if (!kindEnum.includes(String(record.kind ?? ""))) errors.push(`scripts[${index}].kind is invalid`);
    if (typeof record.path !== "string" || !new RegExp(pathPattern).test(record.path)) errors.push(`scripts[${index}].path pattern`);
    if (typeof record.description !== "string" || !record.description.trim()) errors.push(`scripts[${index}].description is required`);
  });
}

function validatePrismPresets(errors: string[], schema: AppPackageSchema, presets: unknown): void {
  if (!Array.isArray(presets)) return;
  const overrideEnum = schema.$defs.prismPresetV1.properties.allowedOverrides.items.enum;
  presets.forEach((preset, index) => {
    const overrides = (preset as Record<string, unknown>).allowedOverrides;
    if (!Array.isArray(overrides)) return;
    for (const override of overrides) {
      if (!overrideEnum.includes(String(override))) errors.push(`prismPresets[${index}].allowedOverrides contains invalid value`);
    }
  });
}
