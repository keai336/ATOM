import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { ContractRegistry, type ContractDefinition } from "../src/contracts/contract-registry";
import { LifeOSRuntime } from "../src/core/LifeOSRuntime";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { SourceIndexer } from "../src/index/source-indexer";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import type { AtomRecord, DiagnosticsSnapshot, MarkdownFileSnapshot } from "../src/types";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../src/source/SourceAdapter";

Object.defineProperty(globalThis, "indexedDB", {
  value: indexedDB,
  configurable: true
});

describe("Contract hot-swap", () => {
  const moodContract: ContractDefinition = {
    namespace: "mood",
    ownerType: "atom",
    version: "1",
    appliesTo: (record) => /\bMOOD\s*:/i.test((record as AtomRecord).rawText),
    parse: (record) => ({
      payload: {
        mood: (record as AtomRecord).rawText.match(/\bMOOD\s*:\s*([^\s;,，]+)/i)?.[1] ?? null
      }
    })
  };

  it("registers, applies, unregisters, and stops emitting custom extensions", async () => {
    const registry = new ContractRegistry();
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const parsed = await new MarkdownParserRuntime().parse(snapshot);

    registry.register(moodContract);
    assert.equal(registry.has("mood"), true);
    assert.equal(registry.apply(parsed.atoms, parsed.objects).at(0)?.payload.mood, "good");

    assert.equal(registry.unregister("mood"), true);
    assert.equal(registry.has("mood"), false);
    assert.equal(registry.apply(parsed.atoms, parsed.objects).some((extension) => extension.namespace === "mood"), false);
  });

  it("invalidates fingerprint cache and notifies on register/unregister", () => {
    const registry = new ContractRegistry();
    const changes: string[] = [];
    registry.onChange((change) => changes.push(`${change.type}:${change.namespace}:${registry.fingerprint()}`));

    const initial = registry.fingerprint();
    registry.register(moodContract);
    const registered = registry.fingerprint();
    registry.unregister("mood");
    const unregistered = registry.fingerprint();

    assert.notEqual(registered, initial);
    assert.equal(unregistered, initial);
    assert.deepEqual(changes, ["register:mood:mood@1", "unregister:mood:"]);
  });

  it("reindexes unchanged files when the active contract fingerprint changes", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const registry = new ContractRegistry();
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const source = new SnapshotSourceAdapter([snapshot]);
    const indexer = new SourceIndexer({
      source,
      store,
      contracts: registry,
      batchSize: 10,
      getDiagnosticsBase: diagnosticsBase
    });

    await indexer.reindexAllKnownFiles();
    assert.equal((await store.queryExtensions({ namespace: "mood" })).length, 0);
    assert.equal((await store.getSourceFile(snapshot.path))?.contractFingerprint, "");

    registry.register(moodContract);
    await indexer.reindexAllKnownFiles();
    assert.equal((await store.queryExtensions({ namespace: "mood" })).length, 1);
    assert.equal((await store.getSourceFile(snapshot.path))?.contractFingerprint, "mood@1");

    registry.unregister("mood");
    await indexer.reindexSourcePaths([snapshot.path]);
    assert.equal((await store.queryExtensions({ namespace: "mood" })).length, 0);
    assert.equal((await store.getSourceFile(snapshot.path))?.contractFingerprint, "");
  });

  it("exposes runtime registerContract API and unregister cleanup removes derived extensions", async () => {
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const runtime = new LifeOSRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `contract-hot-swap-${Date.now()}`
    });
    runtime.source = new SnapshotSourceAdapter([snapshot]);

    await runtime.start();
    await runtime.rebuildAll();
    assert.equal((await runtime.store.queryExtensions({ namespace: "mood" })).length, 0);

    const unregister = runtime.registerContract(moodContract);
    await waitFor(async () => (await runtime.store.queryExtensions({ namespace: "mood" })).length === 1);
    assert.match((await runtime.diagnostics()).contractFingerprint, /\bmood@1\b/);

    unregister();
    await waitFor(async () => (await runtime.store.queryExtensions({ namespace: "mood" })).length === 0);
    assert.doesNotMatch((await runtime.diagnostics()).contractFingerprint, /\bmood@1\b/);
    await runtime.stop();
  });
});

function diagnosticsBase(): Omit<DiagnosticsSnapshot, "queuePending" | "queueCompleted" | "lastIndexDuration" | "errors" | "warnings"> {
  return {
    schemaVersion: 2,
    parserVersion: "test",
    contractFingerprint: "test",
    sourceFiles: 0,
    atoms: 0,
    objects: 0,
    extensions: 0,
    projections: 0,
    dirtyProjections: 0
  };
}

class SnapshotSourceAdapter implements SourceAdapter {
  private readonly snapshots: Map<string, MarkdownFileSnapshot>;

  constructor(snapshots: MarkdownFileSnapshot[]) {
    this.snapshots = new Map(snapshots.map((snapshot) => [snapshot.path, snapshot]));
  }

  listMarkdownFiles(): SourceFileInfo[] {
    return [...this.snapshots.values()].map((snapshot) => ({
      path: snapshot.path,
      basename: snapshot.basename,
      extension: "md",
      stat: snapshot.stat
    }));
  }

  async readFile(path: string): Promise<MarkdownFileSnapshot> {
    const snapshot = this.snapshots.get(path);
    if (!snapshot) throw new Error(`Missing test snapshot: ${path}`);
    return snapshot;
  }

  statFile(path: string): SourceFileInfo | null {
    return this.listMarkdownFiles().find((file) => file.path === path) ?? null;
  }

  getCurrentFile(): SourceFileInfo | null {
    return this.listMarkdownFiles()[0] ?? null;
  }

  onVaultEvent(_callback: (event: VaultEvent) => void): () => void {
    return () => {};
  }
}

async function waitFor(predicate: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 1000;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("Timed out waiting for contract hot-swap side effect");
}
