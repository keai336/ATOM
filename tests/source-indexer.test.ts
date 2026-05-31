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

  it("surfaces parser syntax warnings without failing the index item", async () => {
    const sourceFile = {
      path: "01 日记/2026-05-25 周一.md",
      basename: "2026-05-25 周一",
      extension: "md",
      stat: { mtime: 1, size: 64 }
    };
    const store = new MemoryIndexStore();
    await store.open();
    const indexer = new SourceIndexer({
      source: snapshotSource([sourceFile], `- [[现金钱包]] 午餐 #记账
  - BILL:2026-05-25
`),
      store,
      batchSize: 10,
      getDiagnosticsBase: diagnosticsBase
    });

    await indexer.fullRebuild();
    const diagnostics = await indexer.diagnostics();

    assert.equal(diagnostics.queueCompleted, 1);
    assert.equal(diagnostics.queueFailed ?? 0, 0);
    assert.match(diagnostics.warnings.join("\n"), /parser:bill-missing-amount/);
  });

  it("cancels pending debounced files when stopped", async () => {
    const sourceFile = {
      path: "notes/stopped.md",
      basename: "stopped",
      extension: "md",
      stat: { mtime: 1, size: 9 }
    };
    const store = new MemoryIndexStore();
    await store.open();
    const traceEvents: string[] = [];
    const indexer = new SourceIndexer({
      source: snapshotSource([sourceFile], "- stopped\n"),
      store,
      batchSize: 10,
      trace: (event) => traceEvents.push(`${event.scope}.${event.event}`),
      getDiagnosticsBase: diagnosticsBase
    });

    indexer.enqueueFile(sourceFile, 20);
    await indexer.stop();
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.equal(await store.getSourceFile(sourceFile.path), null);
    assert.equal(indexer.queueState().pending, 0);
    assert.equal(traceEvents.includes("indexer.debounce.flush"), false);
  });
});

function failingSource(files: SourceFileInfo[]): SourceAdapter {
  return snapshotSource(files, "- broken\n");
}

function snapshotSource(files: SourceFileInfo[], content: string): SourceAdapter {
  return {
    listMarkdownFiles() {
      return files;
    },
    async readFile(path: string) {
      const file = files.find((item) => item.path === path);
      if (!file) throw new Error("not found");
      return snapshotFromMarkdown(file.path, content);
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

function diagnosticsBase() {
  return {
    schemaVersion: 1,
    parserVersion: "test",
    contractFingerprint: "test",
    sourceFiles: 0,
    atoms: 0,
    objects: 0,
    extensions: 0,
    projections: 0,
    dirtyProjections: 0,
    storeBackend: "memory" as const
  };
}
