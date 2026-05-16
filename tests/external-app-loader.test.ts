import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadExternalAppPackages, type ExternalAppAdapter } from "../src/apps/external-loader";

describe("external app package loader", () => {
  it("loads app package manifests from vault folders without compiling them into main", async () => {
    const adapter = memoryAdapter({
      "lifeos-apps/sample/manifest.json": JSON.stringify({
        id: "sample",
        title: "Sample App",
        version: "1",
        description: "External app manifest.",
        atomRefs: ["event"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        scripts: [{ id: "register", path: "scripts/register.js", kind: "register", description: "Register sample app." }],
        docs: ["README.md"],
        relationGraph: "event -> sample"
      }),
      "lifeos-apps/sample/scripts/register.js": "export function register(api, manifest) { return api.registerAppPackage(manifest); }"
    });

    const result = await loadExternalAppPackages(adapter, "lifeos-apps");

    assert.deepEqual(result.warnings, []);
    assert.equal(result.loaded.length, 1);
    assert.equal(result.loaded[0].id, "sample");
  });

  it("reports missing script files declared by an external app manifest", async () => {
    const adapter = memoryAdapter({
      "lifeos-apps/sample/manifest.json": JSON.stringify({
        id: "sample",
        title: "Sample App",
        version: "1",
        description: "External app manifest.",
        atomRefs: ["event"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        scripts: [{ id: "register", path: "scripts/register.js", kind: "register", description: "Register sample app." }],
        docs: ["README.md"],
        relationGraph: "event -> sample"
      })
    });

    const result = await loadExternalAppPackages(adapter, "lifeos-apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /missing script scripts\/register\.js/i);
  });

  it("reports invalid external manifests as warnings", async () => {
    const adapter = memoryAdapter({
      "lifeos-apps/bad/manifest.json": JSON.stringify({ id: "bad" })
    });

    const result = await loadExternalAppPackages(adapter, "lifeos-apps");

    assert.equal(result.loaded.length, 0);
    assert.match(result.warnings.join("\n"), /invalid/i);
  });
});

function memoryAdapter(files: Record<string, string>): ExternalAppAdapter {
  return {
    async list(path: string) {
      const prefix = path.replace(/\\/g, "/").replace(/\/+$/g, "");
      const folders = new Set<string>();
      const directFiles: string[] = [];
      for (const file of Object.keys(files)) {
        if (!file.startsWith(`${prefix}/`)) continue;
        const rest = file.slice(prefix.length + 1);
        const [first, ...remaining] = rest.split("/");
        if (remaining.length === 0) directFiles.push(file);
        else folders.add(`${prefix}/${first}`);
      }
      if (!directFiles.length && !folders.size) throw new Error("not found");
      return { files: directFiles, folders: [...folders] };
    },
    async read(path: string) {
      const content = files[path.replace(/\\/g, "/")];
      if (content === undefined) throw new Error("not found");
      return content;
    }
  };
}
