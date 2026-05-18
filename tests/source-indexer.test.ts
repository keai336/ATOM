import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { SourceIndexer } from "../src/index/source-indexer";
import { snapshotFromMarkdown } from "../src/parser/markdown-parser";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../src/source/SourceAdapter";

describe("source indexer diagnostics", () => {
  it("counts failed items in diagnostics", async () => {
    const sourceFile = {
      path: "notes/failing.md",
      basename: "failing",
      extension: "md",
      stat: { mtime: 1, size: 9 }
    };
    const store = new MemoryIndexStore();
    await store.open();
    const indexer = new SourceIndexer({
      source: failingSource([sourceFile]),
      store,
      parser: {
        parse: async () => {
          throw new Error("parse failed");
        }
      } as never,
      batchSize: 10,
      getDiagnosticsBase: () => ({
        schemaVersion: 1,
        parserVersion: "test",
        contractFingerprint: "test",
        sourceFiles: 0,
        atoms: 0,
        objects: 0,
        extensions: 0,
        projections: 0,
        dirtyProjections: 0,
        storeBackend: "memory"
      })
    });

    await indexer.fullRebuild();
    const queueState = indexer.queueState();
    const diagnostics = await indexer.diagnostics();

    assert.equal(diagnostics.queueCompleted, 1);
    assert.equal(queueState.failed, 1);
    assert.match(diagnostics.errors.join("\n"), /parse failed/i);
  });
});

function failingSource(files: SourceFileInfo[]): SourceAdapter {
  return {
    listMarkdownFiles() {
      return files;
    },
    async readFile(path: string) {
      const file = files.find((item) => item.path === path);
      if (!file) throw new Error("not found");
      return snapshotFromMarkdown(file.path, "- broken\n");
    },
    statFile(path: string) {
      return files.find((item) => item.path === path) ?? null;
    },
    getCurrentFile() {
      return null;
    },
    onVaultEvent(_callback: (event: VaultEvent) => void) {
      return () => undefined;
    }
  };
}
