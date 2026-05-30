import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";

import { loadExternalAppPackages, type ExternalAppAdapter } from "../src/apps/external-loader";

const loaderCompatibleExampleFolders = [
  "examples/app-package/read-only-dashboard",
  "examples/app-package/prism-preset",
  "examples/app-package/semantic-shadow"
];

describe("app package richer examples", () => {
  it("validates every loader-compatible example folder", () => {
    for (const folder of loaderCompatibleExampleFolders) {
      const result = spawnSync(process.execPath, ["scripts/validate-app-package.mjs", folder], {
        cwd: process.cwd(),
        encoding: "utf8"
      });
      assert.equal(result.status, 0, `${folder}\n${result.stderr}`);
      assert.match(result.stdout, /validation passed/i);
      assert.match(result.stdout, /manifest\.json/);
    }
  });

  it("loads richer examples through the external loader without script execution", async () => {
    const result = await loadExternalAppPackages(fileSystemAdapter(), "examples/app-package");
    const loadedById = new Map(result.loaded.map((app) => [app.id, app]));

    assert.ok(loadedById.has("read-only-dashboard"));
    assert.ok(loadedById.has("prism-preset"));
    assert.ok(loadedById.has("semantic-shadow"));

    assert.deepEqual(loadedById.get("read-only-dashboard")?.scripts, []);
    assert.deepEqual(loadedById.get("semantic-shadow")?.scripts, []);
    assert.equal(loadedById.get("prism-preset")?.prismPresets?.[0]?.schema, "prism-preset@1");
    assert.deepEqual(loadedById.get("prism-preset")?.prismPresets?.[0]?.allowedOverrides, [
      "scope",
      "filters",
      "visual",
      "title"
    ]);

    const warnings = result.warnings.join("\n");
    assert.match(warnings, /semantic preflight shadowed/);
    assert.match(warnings, /protocol token "记账"/);
    assert.doesNotMatch(warnings, /missing doc|missing script|semantic preflight failed/i);
  });
});

function fileSystemAdapter(): ExternalAppAdapter {
  return {
    async list(folderPath: string) {
      const entries = await readdir(folderPath, { withFileTypes: true });
      return {
        files: entries.filter((entry) => entry.isFile()).map((entry) => toPortablePath(path.join(folderPath, entry.name))),
        folders: entries.filter((entry) => entry.isDirectory()).map((entry) => toPortablePath(path.join(folderPath, entry.name)))
      };
    },
    async read(filePath: string) {
      return readFile(filePath, "utf8");
    }
  };
}

function toPortablePath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}
