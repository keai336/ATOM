import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { ContractRegistry, type ContractDefinition } from "../src/contracts/contract-registry";
import { AtomRuntime } from "../src/core/AtomRuntime";
import { createAtomExtensionAPI } from "../src/api";
import { INDEX_SCHEMA_VERSION, PROJECTION_VERSIONS } from "../src/constants";
import { PLUGIN_VERSION } from "../src/core/version";
import { INDEX_SNAPSHOT_MANIFEST_PATH, LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH } from "../src/index/index-snapshot";
import { MemoryIndexStore } from "../src/index/memory-index-store";
import { SourceIndexer } from "../src/index/source-indexer";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";
import { createProjectionPayloadV2, isProjectionPayloadV2, projectionPayloadLegacyView } from "../src/projection/projection-payload";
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

  it("updates source file metadata without reparsing unchanged content", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const source = new MutableSnapshotSourceAdapter([snapshot]);
    const parser = new MarkdownParserRuntime();
    const parseCalls: string[] = [];
    const realParse = parser.parse.bind(parser);
    parser.parse = (async (input) => {
      parseCalls.push(input.path);
      return realParse(input);
    }) as MarkdownParserRuntime["parse"];
    const traceEvents: string[] = [];
    const indexer = new SourceIndexer({
      source,
      store,
      parser,
      contracts: new ContractRegistry(),
      batchSize: 10,
      trace: (event) => traceEvents.push(`${event.scope}.${event.event}`),
      getDiagnosticsBase: diagnosticsBase
    });

    await indexer.scanVault();
    assert.equal(parseCalls.length, 1);
    assert.equal((await store.getSourceFile(snapshot.path))?.mtime, snapshot.stat.mtime);

    const sameContent = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const nextMtime = snapshot.stat.mtime + 1000;
    const nextSize = snapshot.stat.size + 5;
    source.setSnapshot(sameContent, { mtime: nextMtime, size: nextSize });

    await indexer.scanVault();
    assert.equal(parseCalls.length, 1);
    assert.equal((await store.getSourceFile(snapshot.path))?.mtime, nextMtime);
    assert.equal((await store.getSourceFile(snapshot.path))?.size, nextSize);
    assert.equal(traceEvents.includes("indexer.parse.indexed"), true);
    assert.equal(traceEvents.includes("indexer.skip.hashUpdateMetadata"), true);
  });

  it("debounces rapid writes per file before queueing a reindex", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const first = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const source = new MutableSnapshotSourceAdapter([first]);
    const parser = new MarkdownParserRuntime();
    const parseCalls: string[] = [];
    const realParse = parser.parse.bind(parser);
    parser.parse = (async (input) => {
      parseCalls.push(input.content);
      return realParse(input);
    }) as MarkdownParserRuntime["parse"];
    const registry = new ContractRegistry();
    registry.register(moodContract);
    const traceEvents: string[] = [];
    const indexer = new SourceIndexer({
      source,
      store,
      parser,
      contracts: registry,
      batchSize: 10,
      trace: (event) => traceEvents.push(`${event.scope}.${event.event}`),
      getDiagnosticsBase: diagnosticsBase
    });

    indexer.enqueueFile(source.listMarkdownFiles()[0], 30);
    await new Promise((resolve) => setTimeout(resolve, 10));

    const second = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:great\n  - 1, 1\n");
    source.setSnapshot(second, { mtime: first.stat.mtime + 1, size: second.stat.size });
    indexer.enqueueFile(source.listMarkdownFiles()[0], 30);

    await waitFor(async () => (await store.queryExtensions({ namespace: "mood" })).length === 1);
    assert.match(parseCalls[0] ?? "", /MOOD:great/);
    assert.equal((await store.queryExtensions({ namespace: "mood" })).length, 1);
    assert.equal(traceEvents.filter((event) => event === "indexer.debounce.schedule").length, 2);
    assert.equal(traceEvents.includes("indexer.debounce.flush"), true);
  });

  it("deletes a stale queued source path instead of indexing an empty missing-file snapshot", async () => {
    const store = new MemoryIndexStore();
    await store.open();
    const snapshot = snapshotFromMarkdown("journal/queued.md", "- Review MOOD:good\n  - 1, 1\n");
    const source = new MissingTolerantSourceAdapter([snapshot]);
    const indexer = new SourceIndexer({
      source,
      store,
      parser: new MarkdownParserRuntime(),
      contracts: new ContractRegistry(),
      batchSize: 10,
      getDiagnosticsBase: diagnosticsBase
    });

    await indexer.scanVault();
    assert.equal((await store.getSourceFile(snapshot.path))?.status, "indexed");

    const staleFile = source.listMarkdownFiles()[0];
    source.removeSnapshot(snapshot.path);
    source.readCount = 0;
    indexer.enqueueFile(staleFile, 0);

    await waitFor(async () => (await store.getSourceFile(snapshot.path))?.status === "deleted");
    assert.equal(source.readCount, 0);
    assert.equal((await store.queryAtoms({ sourcePath: snapshot.path })).length, 0);
  });

  it("marks vault writes dirty and refreshes them lazily when background indexing is disabled", async () => {
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const source = new EventSourceAdapter([snapshot]);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `live-sync-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = source;

    await runtime.start();
    assert.equal((await runtime.store.listSourceFiles()).length, 0);

    source.emit({ type: "modify", file: source.listMarkdownFiles()[0] });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(await runtime.store.getSourceFile(snapshot.path), null);
    assert.equal(source.readCount, 0);

    await runtime.ensureFresh("test-query");
    assert.equal((await runtime.store.getSourceFile(snapshot.path))?.status, "indexed");
    assert.equal(source.readCount, 1);

    await runtime.stop();
  });

  it("coalesces bursty runtime status notifications and flushes dirty-to-idle immediately", async () => {
    const snapshot = snapshotFromMarkdown("journal/status-burst.md", "- [[钱包A]] 状态测试 #记账\n  - -1\n");
    const source = new EventSourceAdapter([snapshot]);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `status-burst-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = source;

    await runtime.start();
    const statuses: Array<ReturnType<typeof runtime.status>> = [];
    const unsubscribe = runtime.subscribeStatus((status) => statuses.push(status));
    statuses.length = 0;

    const file = source.listMarkdownFiles()[0];
    source.emit({ type: "modify", file });
    source.emit({ type: "modify", file });
    source.emit({ type: "modify", file });
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(statuses[0]?.dirtyFiles, 1);
    assert.ok(statuses.length <= 1, `expected burst to coalesce before throttle window, got ${statuses.length}`);

    await runtime.ensureFresh("status-burst");
    assert.equal(statuses.at(-1)?.dirtyFiles, 0);
    await new Promise((resolve) => setTimeout(resolve, 130));
    assert.equal(statuses.at(-1)?.dirtyFiles, 0);

    unsubscribe();
    await runtime.stop();
  });

  it("deletes a dirty source file when it disappears before foreground refresh", async () => {
    const snapshot = snapshotFromMarkdown("journal/disappears.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const source = new EventSourceAdapter([snapshot]);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `dirty-disappears-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = source;

    await runtime.start();
    await runtime.rebuildAll();
    assert.equal((await runtime.store.getSourceFile(snapshot.path))?.status, "indexed");

    const file = source.listMarkdownFiles()[0];
    source.emit({ type: "modify", file });
    source.removeSnapshot(snapshot.path);
    const readsBeforeRefresh = source.readCount;

    await runtime.ensureFresh("dirty-missing-query");

    assert.equal(source.readCount, readsBeforeRefresh);
    assert.equal((await runtime.store.getSourceFile(snapshot.path))?.status, "deleted");
    assert.equal((await runtime.store.queryAtoms({ sourcePath: snapshot.path })).length, 0);

    await runtime.stop();
  });

  it("refreshes unrelated dirty source files before app queries", async () => {
    const billSnapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const walletSnapshot = snapshotFromMarkdown("wallets/钱包A.md", "---\nsupertags:\n  - wallet\n---\n");
    const source = new EventSourceAdapter([billSnapshot, walletSnapshot]);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `dirty-query-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = source;

    await runtime.start();
    source.emit({ type: "modify", file: source.listMarkdownFiles().find((file) => file.path === billSnapshot.path)! });
    await new Promise((resolve) => setTimeout(resolve, 20));

    await runtime.ensureFresh("wallet-view", { scopePath: walletSnapshot.path });
    assert.equal(await runtime.store.getSourceFile(billSnapshot.path), null);

    source.emit({ type: "modify", file: source.listMarkdownFiles().find((file) => file.path === billSnapshot.path)! });
    await runtime.ensureFresh("wallet-view");
    assert.equal((await runtime.store.getSourceFile(billSnapshot.path))?.status, "indexed");
    assert.equal(source.readCount, 1);

    await runtime.stop();
  });

  it("treats rename as old path deleted and new path indexed", async () => {
    const oldSnapshot = snapshotFromMarkdown("journal/old-name.md", "- [[钱包A]] 旧路径 #记账\n  - -1\n");
    const source = new EventSourceAdapter([oldSnapshot]);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `rename-semantics-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = source;

    await runtime.start();
    await runtime.rebuildAll();

    const renamedFile = source.renameSnapshot(oldSnapshot.path, "journal/new-name.md");
    source.emit({ type: "rename", file: renamedFile, oldPath: oldSnapshot.path });
    await waitFor(async () => runtime.debugSnapshot().dirtyPaths.includes(renamedFile.path));
    await runtime.ensureFresh("rename-query");

    assert.equal((await runtime.store.getSourceFile(oldSnapshot.path))?.status, "deleted");
    assert.equal((await runtime.store.getSourceFile(renamedFile.path))?.status, "indexed");
    assert.equal((await runtime.store.queryAtoms({ sourcePath: oldSnapshot.path })).length, 0);
    assert.equal((await runtime.store.queryAtoms({ sourcePath: renamedFile.path })).length, 1);

    await runtime.stop();
  });

  it("recovers unflushed file changes across runtime restarts", async () => {
    const vaultIndexId = `restart-dirty-${Date.now()}`;
    const initial = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const firstSource = new EventSourceAdapter([initial]);
    const firstRuntime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    firstRuntime.source = firstSource;
    await firstRuntime.start();
    await firstRuntime.rebuildAll();
    await firstRuntime.stop();

    const changed = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -10\n");
    const secondSource = new EventSourceAdapter([changed]);
    const secondRuntime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    secondRuntime.source = secondSource;

    await secondRuntime.start();
    assert.equal(secondRuntime.debugSnapshot().dirtyFiles, 1);
    assert.equal(secondSource.readCount, 0);

    const stale = (await secondRuntime.store.queryAtoms({ atomType: "bill" }))[0];
    assert.equal(stale?.value.amount, -1);

    await secondRuntime.ensureFresh("restart-query");
    const fresh = (await secondRuntime.store.queryAtoms({ atomType: "bill" }))[0];
    assert.equal(fresh?.value.amount, -10);
    assert.equal(secondSource.readCount, 1);

    await secondRuntime.stop();
  });

  it("rebuilds old projection payload rows on startup when the projection fingerprint changes", async () => {
    const vaultIndexId = `projection-version-rebuild-${Date.now()}`;
    const wallet = snapshotFromMarkdown("wallets/main.md", `---
tags: [钱包]
初始余额: 100
---
# 主钱包
`);
    const journal = snapshotFromMarkdown("journal/2026-05-27.md", "- [[wallets/main|主钱包]] 午餐 #记账\n  - -20\n  - BILL:2026-05-27\n");
    const source = new SnapshotSourceAdapter([wallet, journal]);
    const firstRuntime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    firstRuntime.source = source;
    await firstRuntime.start();
    await firstRuntime.rebuildAll();

    const current = (await firstRuntime.store.queryProjections({ namespace: "walletSummary" }))[0];
    assert.ok(current);
    const legacy = projectionPayloadLegacyView(current.payload);
    await firstRuntime.store.upsertProjection({
      ...current,
      payload: legacy,
      version: "walletSummary@9"
    });
    await firstRuntime.store.setMeta("projectionFingerprint", "walletSummary:walletSummary@9");
    await firstRuntime.stop();

    const secondRuntime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    secondRuntime.source = new SnapshotSourceAdapter([wallet, journal]);
    await secondRuntime.start();

    const rebuilt = (await secondRuntime.store.queryProjections({ namespace: "walletSummary" }))[0];
    assert.equal(rebuilt.version, `walletSummary@${PROJECTION_VERSIONS.walletSummary}`);
    assert.equal(isProjectionPayloadV2(rebuilt.payload), true);
    assert.equal(secondRuntime.debugSnapshot().telemetry["projection.startupVersionRebuildCount"], 7);

    const publicRow = (await createAtomExtensionAPI(secondRuntime).store.queryProjections({ namespace: "walletSummary" }))[0];
    assert.equal(publicRow.payload.schema, undefined);
    assert.equal(publicRow.payload.currentBalance, 80);
    await secondRuntime.stop();
  });

  it("marks stored source files deleted during startup recovery when they no longer exist", async () => {
    const vaultIndexId = `startup-delete-${Date.now()}`;
    const initial = snapshotFromMarkdown("journal/removed-before-start.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const firstRuntime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    firstRuntime.source = new EventSourceAdapter([initial]);
    await firstRuntime.start();
    await firstRuntime.rebuildAll();
    await firstRuntime.stop();

    const secondRuntime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    secondRuntime.source = new EventSourceAdapter([]);

    await secondRuntime.start();

    assert.equal((await secondRuntime.store.getSourceFile(initial.path))?.status, "deleted");
    assert.equal(secondRuntime.debugSnapshot().telemetry["index.startupRecoveredDeletedFiles"], 1);
    assert.equal((await secondRuntime.store.queryAtoms({ sourcePath: initial.path })).length, 0);

    await secondRuntime.stop();
  });

  it("exports a portable manifest snapshot after indexing", async () => {
    const adapter = new MemorySnapshotAdapter();
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const runtime = new AtomRuntime({ vault: { adapter } } as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `snapshot-export-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = new SnapshotSourceAdapter([snapshot]);

    await runtime.start();
    await runtime.rebuildAll();
    assert.equal(await runtime.exportIndexSnapshotManifest("test"), true);
    assert.match(INDEX_SNAPSHOT_MANIFEST_PATH, /^\.obsidian\/plugins\/atom\/\.atom\//);
    assert.equal(await adapter.exists(LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH), false);

    const raw = await adapter.read(INDEX_SNAPSHOT_MANIFEST_PATH);
    const manifest = JSON.parse(raw) as { files: Array<{ path: string }>; stats: { sourceFiles: number }; pluginVersion: string };
    assert.equal(manifest.files[0]?.path, snapshot.path);
    assert.equal(manifest.stats.sourceFiles, 1);
    assert.equal(manifest.pluginVersion, PLUGIN_VERSION);

    const diagnostics = await runtime.diagnostics();
    assert.equal(diagnostics.indexSnapshot?.exists, true);
    assert.equal(diagnostics.indexSnapshot?.fileCount, 1);

    await runtime.stop();
  });

  it("reads legacy root snapshot manifests without writing new snapshots there", async () => {
    const adapter = new MemorySnapshotAdapter();
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const runtime = new AtomRuntime({ vault: { adapter } } as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `snapshot-legacy-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = new SnapshotSourceAdapter([snapshot]);

    await runtime.start();
    await runtime.rebuildAll();
    await runtime.exportIndexSnapshotManifest("test");
    const raw = await adapter.read(INDEX_SNAPSHOT_MANIFEST_PATH);
    await adapter.remove(INDEX_SNAPSHOT_MANIFEST_PATH);
    await adapter.write(LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH, raw);

    const diagnostics = await runtime.diagnostics();
    assert.equal(diagnostics.indexSnapshot?.exists, true);
    assert.equal(diagnostics.indexSnapshot?.path, LEGACY_INDEX_SNAPSHOT_MANIFEST_PATH);

    await runtime.exportIndexSnapshotManifest("test-primary");
    assert.equal(await adapter.exists(INDEX_SNAPSHOT_MANIFEST_PATH), true);

    await runtime.stop();
  });

  it("uses a synced manifest to recover dirty files when IndexedDB is empty", async () => {
    const adapter = new MemorySnapshotAdapter();
    const initial = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -1\n");
    const firstRuntime = new AtomRuntime({ vault: { adapter } } as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `snapshot-source-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    firstRuntime.source = new SnapshotSourceAdapter([initial]);
    await firstRuntime.start();
    await firstRuntime.rebuildAll();
    await firstRuntime.exportIndexSnapshotManifest("test");
    await firstRuntime.stop();

    const changed = snapshotFromMarkdown("journal/2026-05-13.md", "- [[钱包A]] 测试 #记账\n  - -10\n");
    const secondSource = new EventSourceAdapter([changed]);
    const secondRuntime = new AtomRuntime({ vault: { adapter } } as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `snapshot-empty-db-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    secondRuntime.source = secondSource;

    await secondRuntime.start();
    assert.equal(secondRuntime.debugSnapshot().dirtyFiles, 1);
    assert.equal(secondSource.readCount, 0);

    await secondRuntime.ensureFresh("snapshot-restore-query");
    const fresh = (await secondRuntime.store.queryAtoms({ atomType: "bill" }))[0];
    assert.equal(fresh?.value.amount, -10);
    assert.equal(secondSource.readCount, 1);

    const diagnostics = await secondRuntime.diagnostics();
    assert.equal(diagnostics.indexSnapshot?.exists, true);
    assert.equal(diagnostics.indexSnapshotComparison?.compatible, false);
    assert.equal(diagnostics.indexSnapshotComparison?.reason, "vault-id-mismatch");

    await secondRuntime.stop();
  });

  it("coalesces concurrent runtime starts before view registration", async () => {
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const source = new EventSourceAdapter([snapshot]);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `concurrent-start-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = source;

    await Promise.all([runtime.start(), runtime.start()]);

    assert.equal(runtime.views.has("diagnostics"), true);
    assert.equal(source.subscriptionCount, 1);
    await runtime.stop();
  });

  it("cancels scheduled projection maintenance during shutdown", async () => {
    const snapshot = snapshotFromMarkdown("journal/shutdown-maintenance.md", "- [[钱包A]] 停止测试 #记账\n  - -1\n");
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `shutdown-maintenance-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = new EventSourceAdapter([snapshot]);

    await runtime.start();
    await runtime.stop();
    await new Promise((resolve) => setTimeout(resolve, 1600));

    const debug = runtime.debugSnapshot();
    assert.equal(debug.trace.some((entry) => entry.scope === "projection" && entry.event.startsWith("maintenance")), false);
    assert.equal(Object.keys(debug.telemetry).some((key) => key.startsWith("projection.maintenance")), false);
  });

  it("waits for in-flight projection registration rebuilds during shutdown", async () => {
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `shutdown-projection-registration-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = new SnapshotSourceAdapter([]);
    let releaseCompute!: () => void;
    let reportComputeStarted!: () => void;
    const computeGate = new Promise<void>((resolve) => {
      releaseCompute = resolve;
    });
    const computeStarted = new Promise<void>((resolve) => {
      reportComputeStarted = resolve;
    });

    await runtime.start();
    runtime.registerProjection({
      namespace: "shutdownProjectionRegistration",
      version: "shutdownProjectionRegistration@1",
      async compute() {
        reportComputeStarted();
        await computeGate;
        return [];
      }
    });
    await computeStarted;
    let stopped = false;
    const stopTask = runtime.stop().then(() => {
      stopped = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(stopped, false);
    releaseCompute();
    await stopTask;
    assert.equal(stopped, true);
  });

  it("runs app-owned projection maintenance through the generic runtime scheduler", async () => {
    const snapshot = snapshotFromMarkdown("journal/app-owned-maintenance.md", "- [[钱包A]] 维护测试 #记账\n  - -1\n");
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `app-owned-maintenance-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = new EventSourceAdapter([snapshot]);

    await runtime.start();
    await new Promise((resolve) => setTimeout(resolve, 1700));

    assert.equal(await runtime.store.getMeta("financeProjectionDependencyVersion"), 1);
    const debug = runtime.debugSnapshot();
    assert.equal(debug.telemetry["projection.maintenanceTasks"], 1);
    assert.ok(debug.trace.some((entry) =>
      entry.scope === "projection"
      && entry.event === "maintenance.start"
      && entry.details?.task === "finance.dependency-compaction"
      && entry.details?.ownerApp === "finance-analysis"
    ));
    assert.equal(debug.trace.some((entry) => entry.details?.task === "finance-dependency-compaction"), false);

    await runtime.stop();
  });

  it("coalesces many file updates into a single drain pass", async () => {
    const store = new CountingMemoryIndexStore();
    await store.open();
    const snapshots = Array.from({ length: 40 }, (_, index) => snapshotFromMarkdown(`journal/file-${index}.md`, `- item ${index}\n`));
    const source = new SnapshotSourceAdapter(snapshots);
    const traceEvents: string[] = [];
    const indexer = new SourceIndexer({
      source,
      store,
      parser: new MarkdownParserRuntime(),
      contracts: new ContractRegistry(),
      batchSize: 10,
      trace: (event) => traceEvents.push(`${event.scope}.${event.event}`),
      getDiagnosticsBase: diagnosticsBase
    });

    for (const file of source.listMarkdownFiles()) {
      indexer.enqueueFile(file, 1);
    }

    await waitFor(async () => {
      const indexed = (await store.listSourceFiles()).filter((file) => file.status === "indexed").length;
      return indexed === snapshots.length && traceEvents.includes("indexer.drain.end");
    });
    assert.equal(traceEvents.filter((event) => event === "indexer.drain.start").length, 1);
    assert.equal(traceEvents.filter((event) => event === "indexer.drain.end").length, 1);
    assert.equal(store.markProjectionDirtyCalls, 1);
  });

  it("exposes runtime registerContract API and unregister cleanup removes derived extensions", async () => {
    const snapshot = snapshotFromMarkdown("journal/2026-05-13.md", "- Review MOOD:good\n  - 1, 1\n");
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `contract-hot-swap-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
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

  it("exposes unified Extension SDK API for atom, projection, view, store, and diagnostics", async () => {
    const snapshot = snapshotFromMarkdown("Areas/Reading.md", `---
tags: [reading-area]
---
- Finished chapter READ:42
`);
    const runtime = new AtomRuntime({} as never, {
      maxIndexBatchSize: 10,
      enableBackgroundIndex: false,
      debugMode: false,
      vaultIndexId: `extension-sdk-${Date.now()}`,
      enableExternalAppPackages: false,
      externalAppPackagesPath: ".obsidian/plugins/atom/apps"
    });
    runtime.source = new SnapshotSourceAdapter([snapshot]);
    const api = createAtomExtensionAPI(runtime);

    const unregisterAtom = api.registerAtomType({
      type: "reading",
      matches: (text) => /\bREAD\s*:/i.test(text),
      parseValue: (text) => ({ pages: Number(text.match(/\bREAD\s*:\s*(\d+)/i)?.[1] ?? 0) })
    });
    const unregisterObject = api.registerObjectType({
      objectType: "readingArea",
      supertags: ["reading-area"],
      version: "readingArea@1"
    });

    await api.rebuildIndex();
    assert.equal((await api.store.queryAtoms({ atomType: "reading" })).length, 1);
    assert.equal((await api.store.queryObjects({ objectType: "readingArea" })).length, 1);
    assert.equal("reset" in api.store, false);

    const unregisterProjection = api.registerProjection({
      namespace: "readingSummary",
      version: "readingSummary@1",
      fields: [{
        field: "count",
        label: "Count",
        kind: "number",
        description: "Reading atom count.",
        payloadPath: "app.reading.count",
        legacyFlattened: true
      }],
      async compute(store) {
        const atoms = await store.queryAtoms({ atomType: "reading" });
        return [{
          projectionId: "readingSummary:all",
          namespace: "readingSummary",
          key: "all",
          payload: createProjectionPayloadV2({
            namespace: "readingSummary",
            generatedAt: Date.now(),
            app: { reading: { count: atoms.length } },
            legacy: { count: atoms.length, mirrorOnly: "compat leak" }
          }),
          dependencies: atoms.map((atom) => atom.sourcePath),
          dirty: false,
          computedAt: Date.now(),
          version: "readingSummary@1"
        }];
      }
    });
    await waitFor(async () => (await api.store.queryProjections({ namespace: "readingSummary" })).length === 1);
    const flattenedProjection = (await api.store.queryProjections({ namespace: "readingSummary" }))[0];
    const ownedProjection = (await api.store.queryOwnedProjections({ namespace: "readingSummary" }))[0];
    assert.equal(flattenedProjection.payload.count, 1);
    assert.equal(flattenedProjection.payload.mirrorOnly, "compat leak");
    assert.deepEqual(ownedProjection.payload, { count: 1 });

    const unregisterView = api.registerView("sdk-reading", () => undefined, { description: "SDK reading test" });
    assert.equal(runtime.views.has("sdk-reading"), true);
    assert.deepEqual(runtime.extensions.list(), [{ id: "sdk-reading", description: "SDK reading test", source: "extension" }]);
    assert.equal((await api.diagnostics()).sourceFiles, 1);

    unregisterView();
    unregisterProjection();
    unregisterObject();
    unregisterAtom();
    await waitFor(async () => (await api.store.queryAtoms({ atomType: "reading" })).length === 0);
    await waitFor(async () => (await api.store.queryObjects({ objectType: "readingArea" })).length === 0);
    assert.equal(runtime.views.has("sdk-reading"), false);
    await runtime.stop();
  });
});

function diagnosticsBase(): Omit<DiagnosticsSnapshot, "queuePending" | "queueCompleted" | "lastIndexDuration" | "errors" | "warnings"> {
  return {
    schemaVersion: INDEX_SCHEMA_VERSION,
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

class MutableSnapshotSourceAdapter implements SourceAdapter {
  private readonly snapshots = new Map<string, MarkdownFileSnapshot>();

  constructor(snapshots: MarkdownFileSnapshot[]) {
    for (const snapshot of snapshots) this.snapshots.set(snapshot.path, snapshot);
  }

  setSnapshot(snapshot: MarkdownFileSnapshot, statOverride?: Partial<MarkdownFileSnapshot["stat"]>): void {
    this.snapshots.set(snapshot.path, {
      ...snapshot,
      stat: {
        mtime: statOverride?.mtime ?? snapshot.stat.mtime,
        size: statOverride?.size ?? snapshot.stat.size
      }
    });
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

class CountingMemoryIndexStore extends MemoryIndexStore {
  markProjectionDirtyCalls = 0;

  async markProjectionDirty(query: Parameters<MemoryIndexStore["markProjectionDirty"]>[0]): Promise<void> {
    this.markProjectionDirtyCalls += 1;
    await super.markProjectionDirty(query);
  }
}

class MemorySnapshotAdapter {
  private readonly files = new Map<string, string>();
  private readonly dirs = new Set<string>();

  async exists(path: string): Promise<boolean> {
    return this.files.has(path) || this.dirs.has(path);
  }

  async read(path: string): Promise<string> {
    const value = this.files.get(path);
    if (value === undefined) throw new Error(`Missing snapshot adapter file: ${path}`);
    return value;
  }

  async write(path: string, data: string): Promise<void> {
    this.files.set(path, data);
  }

  async mkdir(path: string): Promise<void> {
    this.dirs.add(path);
  }

  async rename(path: string, newPath: string): Promise<void> {
    const value = this.files.get(path);
    if (value === undefined) throw new Error(`Missing snapshot adapter file: ${path}`);
    this.files.delete(path);
    this.files.set(newPath, value);
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
    this.dirs.delete(path);
  }
}

class MissingTolerantSourceAdapter implements SourceAdapter {
  private readonly snapshots: Map<string, MarkdownFileSnapshot>;
  readCount = 0;

  constructor(snapshots: MarkdownFileSnapshot[]) {
    this.snapshots = new Map(snapshots.map((snapshot) => [snapshot.path, snapshot]));
  }

  removeSnapshot(path: string): void {
    this.snapshots.delete(path);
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
    this.readCount += 1;
    return this.snapshots.get(path) ?? snapshotFromMarkdown(path, "");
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

class EventSourceAdapter implements SourceAdapter {
  private readonly snapshots: Map<string, MarkdownFileSnapshot>;
  private callback: ((event: VaultEvent) => void) | null = null;
  subscriptionCount = 0;
  readCount = 0;

  constructor(snapshots: MarkdownFileSnapshot[]) {
    this.snapshots = new Map(snapshots.map((snapshot) => [snapshot.path, snapshot]));
  }

  emit(event: VaultEvent): void {
    this.callback?.(event);
  }

  removeSnapshot(path: string): void {
    this.snapshots.delete(path);
  }

  renameSnapshot(path: string, newPath: string): SourceFileInfo {
    const snapshot = this.snapshots.get(path);
    if (!snapshot) throw new Error(`Missing test snapshot: ${path}`);
    const renamed = snapshotFromMarkdown(newPath, snapshot.content);
    this.snapshots.delete(path);
    this.snapshots.set(newPath, {
      ...renamed,
      stat: {
        mtime: snapshot.stat.mtime + 1,
        size: renamed.stat.size
      }
    });
    const file = this.statFile(newPath);
    if (!file) throw new Error(`Missing renamed test snapshot: ${newPath}`);
    return file;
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
    this.readCount += 1;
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

  onVaultEvent(callback: (event: VaultEvent) => void): () => void {
    this.subscriptionCount += 1;
    this.callback = callback;
    return () => {
      if (this.callback === callback) this.callback = null;
    };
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
