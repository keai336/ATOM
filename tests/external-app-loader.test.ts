import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadExternalAppPackages, type ExternalAppAdapter } from "../src/apps/external-loader";

describe("external app package loader", () => {
  it("loads app package manifests from vault folders without compiling them into main", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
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
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App",
      ".obsidian/plugins/atom/apps/sample/scripts/register.js": "export function register(api, manifest) { return api.registerAppPackage(manifest); }"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.deepEqual(result.warnings, []);
    assert.equal(result.loaded.length, 1);
    assert.equal(result.loaded[0].id, "sample");
  });

  it("loads external action declarations without executing runtime scripts", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
        id: "sample",
        title: "Sample App",
        version: "1",
        description: "External app manifest with declarative action ids.",
        atomRefs: ["event"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        actions: ["sample.open"],
        scripts: [{ id: "register", path: "scripts/register.js", kind: "register", description: "Trusted runtime may register actions through the Extension API." }],
        docs: ["README.md"],
        relationGraph: "event -> sample"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App",
      ".obsidian/plugins/atom/apps/sample/scripts/register.js": "throw new Error('loader must not execute this file');"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.deepEqual(result.warnings, []);
    assert.equal(result.loaded.length, 1);
    assert.deepEqual(result.loaded[0].actions, ["sample.open"]);
  });

  it("loads versioned external Prism preset declarations as app metadata", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
        id: "sample",
        title: "Sample App",
        version: "1",
        description: "External app manifest with a Prism preset.",
        atomRefs: ["event"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        prismPresets: [{
          schema: "prism-preset@1",
          id: "sample.link-rank",
          appId: "sample",
          label: "Link Rank",
          description: "Aggregate event links.",
          spec: {
            schema: "prism@1",
            source: { kind: "atoms", atomType: "event" },
            transform: { kind: "group", groupBy: "link" },
            measure: { kind: "count" },
            visual: { kind: "rank" }
          }
        }],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "event -> sample preset"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.deepEqual(result.warnings, []);
    assert.equal(result.loaded[0].prismPresets?.[0]?.id, "sample.link-rank");
  });

  it("reports invalid external Prism preset specifications as warnings", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
        id: "sample",
        title: "Sample App",
        version: "1",
        description: "External app manifest with invalid Prism input.",
        atomRefs: ["event"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        prismPresets: [{
          schema: "prism-preset@1",
          id: "sample.bad",
          appId: "sample",
          label: "Invalid",
          description: "Invalid visual fixture.",
          spec: {
            schema: "prism@1",
            source: { kind: "atoms" },
            transform: { kind: "group", groupBy: "invalid" },
            measure: { kind: "count" },
            visual: { kind: "sparkle" }
          }
        }],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "event -> sample"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /Unsupported Prism groupBy|Unsupported Prism visual/);
  });

  it("loads nested app package manifests from collection folders", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/collections/finance/wallet/manifest.json": JSON.stringify({
        id: "wallet",
        title: "Wallet",
        version: "1",
        description: "Nested external app manifest.",
        atomRefs: ["bill"],
        objectRefs: ["wallet"],
        contracts: ["wallet"],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "bill -> wallet"
      }),
      ".obsidian/plugins/atom/apps/collections/finance/wallet/README.md": "# Wallet"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.deepEqual(result.warnings, []);
    assert.equal(result.loaded.length, 1);
    assert.equal(result.loaded[0].id, "wallet");
  });

  it("loads app packages from a plugin-private app folder", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/collections/finance/wallet/manifest.json": JSON.stringify({
        id: "wallet",
        title: "Wallet",
        version: "1",
        description: "Plugin-private external app manifest.",
        atomRefs: ["bill"],
        objectRefs: ["wallet"],
        contracts: ["wallet"],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "bill -> wallet"
      }),
      ".obsidian/plugins/atom/apps/collections/finance/wallet/README.md": "# Wallet"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.deepEqual(result.warnings, []);
    assert.equal(result.loaded.length, 1);
    assert.equal(result.loaded[0].id, "wallet");
  });

  it("reports missing declared files in an external app manifest", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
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
        docs: ["README.md", "docs/guide.md"],
        relationGraph: "event -> sample"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App",
      ".obsidian/plugins/atom/apps/sample/scripts/register.js": "export function register(api, manifest) { return api.registerAppPackage(manifest); }"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /missing doc docs\/guide\.md/i);
  });

  it("rejects unsafe manifest-relative file paths", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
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
        scripts: [{ id: "register", path: "../scripts/register.js", kind: "register", description: "Register sample app." }],
        docs: ["../README.md"],
        relationGraph: "event -> sample"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /invalid script path|invalid doc path/i);
  });

  it("reports invalid external manifests as warnings", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/bad/manifest.json": JSON.stringify({ id: "bad" })
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 0);
    assert.match(result.warnings.join("\n"), /invalid/i);
  });

  it("validates external manifest schema and reports semantic warnings", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
        id: "sample",
        title: "Sample App",
        version: "1",
        description: "External app manifest.",
        atomRefs: ["event", "event"],
        objectRefs: [],
        contracts: [],
        consumes: [{ atomRef: "event", objectRef: "person", relation: "nearby", description: "" }],
        resources: [],
        views: [],
        templates: [],
        scripts: [{ id: "register", path: "scripts/register.js", kind: "unsafe", description: "" }],
        docs: ["README.md"],
        relationGraph: "event -> sample"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App",
      ".obsidian/plugins/atom/apps/sample/scripts/register.js": "export function register() {}"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /duplicate value event/);
    assert.match(result.warnings.join("\n"), /must declare exactly one ref/);
    assert.match(result.warnings.join("\n"), /relation is invalid/);
    assert.match(result.warnings.join("\n"), /scripts\[0\]\.kind is invalid/);
  });

  it("validates external action ids as lowercase dot notation", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/sample/manifest.json": JSON.stringify({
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
        actions: ["Bad Action"],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "event -> sample"
      }),
      ".obsidian/plugins/atom/apps/sample/README.md": "# Sample App"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /invalid action id Bad Action/);
  });

  it("blocks external package semantic definitions that fail preflight", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/alt-wallet/manifest.json": JSON.stringify({
        id: "alt-wallet",
        title: "Alt Wallet",
        version: "1",
        description: "External package with conflicting semantic ownership.",
        atomRefs: ["bill"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "alt wallet",
        semanticDefinitions: {
          objectDefinitions: [{
            objectType: "wallet",
            supertags: ["账户"],
            source: "app-contract",
            description: "Conflicts with built-in wallet object ownership."
          }]
        }
      }),
      ".obsidian/plugins/atom/apps/alt-wallet/README.md": "# Alt Wallet"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 0);
    assert.match(result.warnings.join("\n"), /semantic preflight failed/);
    assert.match(result.warnings.join("\n"), /fail: Semantic conflict: objectType "wallet"/);
  });

  it("loads shadowed external semantic definitions with preflight warnings", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/journal-shadow/manifest.json": JSON.stringify({
        id: "journal-shadow",
        title: "Journal Shadow",
        version: "1",
        description: "External package that reuses a built-in protocol tag.",
        atomRefs: ["bill"],
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        scripts: [],
        docs: ["README.md"],
        relationGraph: "journal shadow",
        semanticDefinitions: {
          protocolTokens: [{
            token: "#记账",
            aliases: ["#记账", "记账"],
            kind: "tag",
            source: "app-contract",
            appliesToAtomTypes: ["bill"],
            description: "Reuses the built-in wallet protocol tag."
          }]
        }
      }),
      ".obsidian/plugins/atom/apps/journal-shadow/README.md": "# Journal Shadow"
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 1);
    assert.match(result.warnings.join("\n"), /semantic preflight shadowed/);
    assert.match(result.warnings.join("\n"), /protocol token "记账"/);
  });

  it("rejects manifests with invalid ids and malformed arrays", async () => {
    const adapter = memoryAdapter({
      ".obsidian/plugins/atom/apps/bad/manifest.json": JSON.stringify({
        id: "Bad App",
        title: "Bad App",
        version: "1",
        description: "Invalid package.",
        atomRefs: "event",
        objectRefs: [],
        contracts: [],
        consumes: [],
        resources: [],
        views: [],
        templates: [],
        docs: [],
        relationGraph: "bad"
      })
    });

    const result = await loadExternalAppPackages(adapter, ".obsidian/plugins/atom/apps");

    assert.equal(result.loaded.length, 0);
    assert.match(result.warnings.join("\n"), /id must use lowercase kebab-case|atomRefs must be an array/);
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
