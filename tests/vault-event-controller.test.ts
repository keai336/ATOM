import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { VaultEventController } from "../src/core/runtime/VaultEventController";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../src/source/SourceAdapter";
import type { DiagnosticTraceEvent, MarkdownFileSnapshot } from "../src/types";

describe("VaultEventController", () => {
  it("marks create and modify events dirty and stops subscriptions", () => {
    const source = new EventOnlySourceAdapter();
    const calls = createCalls(source);
    const controller = new VaultEventController(calls.options);
    const file = sourceFile("journal/a.md");

    controller.start();
    controller.start();
    assert.equal(source.subscriptionCount, 1);

    source.emit({ type: "create", file });
    source.emit({ type: "modify", file });

    assert.deepEqual(calls.dirty, [`${file.path}:vault.create`, `${file.path}:vault.modify`]);
    assert.deepEqual(calls.traces.map((entry) => `${entry.scope}.${entry.event}`), ["vault.create", "vault.modify"]);

    controller.stop();
    source.emit({ type: "modify", file });
    assert.equal(calls.dirty.length, 2);
  });

  it("deletes removed files and schedules snapshot writes", async () => {
    const source = new EventOnlySourceAdapter();
    const calls = createCalls(source);
    const controller = new VaultEventController(calls.options);
    const file = sourceFile("journal/removed.md");

    controller.start();
    source.emit({ type: "delete", file });
    await waitFor(() => calls.snapshotWrites.includes("vault-delete"));

    assert.deepEqual(calls.cleared, [file.path]);
    assert.deepEqual(calls.refreshed, ["vault-delete"]);
    assert.deepEqual(calls.snapshotWrites, ["vault-delete"]);
    assert.equal(calls.traces.some((entry) => entry.scope === "runtime" && entry.event === "deleteFile" && entry.path === file.path), true);
  });

  it("treats rename as old path deleted and new path dirty", async () => {
    const source = new EventOnlySourceAdapter();
    const calls = createCalls(source);
    const controller = new VaultEventController(calls.options);
    const oldPath = "journal/old.md";
    const newFile = sourceFile("journal/new.md");

    controller.start();
    source.emit({ type: "rename", file: newFile, oldPath });
    await waitFor(() => calls.dirty.includes(`${newFile.path}:vault.rename`));

    assert.deepEqual(calls.cleared, [oldPath]);
    assert.deepEqual(calls.dirty, [`${newFile.path}:vault.rename`]);
    assert.equal(calls.traces.some((entry) => entry.scope === "vault" && entry.event === "rename" && entry.path === newFile.path && entry.details?.oldPath === oldPath), true);
  });

  it("records delete errors without throwing from the event callback", async () => {
    const source = new EventOnlySourceAdapter();
    const calls = createCalls(source);
    calls.options.deleteFileIndex = async () => {
      throw new Error("delete failed");
    };
    const controller = new VaultEventController(calls.options);

    controller.start();
    source.emit({ type: "delete", file: sourceFile("journal/error.md") });
    await waitFor(() => calls.telemetry["index.vaultDeleteError"] === "delete failed");

    assert.equal(calls.errors.length, 1);
    assert.deepEqual(calls.refreshed, []);
    assert.deepEqual(calls.snapshotWrites, []);
  });

  it("waits for in-flight delete work when stopped", async () => {
    const source = new EventOnlySourceAdapter();
    const calls = createCalls(source);
    let releaseDelete = () => {};
    calls.options.deleteFileIndex = () => new Promise<void>((resolve) => {
      releaseDelete = resolve;
    });
    const controller = new VaultEventController(calls.options);
    let stopped = false;

    controller.start();
    source.emit({ type: "delete", file: sourceFile("journal/pending.md") });
    const stopTask = controller.stop().then(() => {
      stopped = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(stopped, false);
    releaseDelete();
    await stopTask;
    assert.deepEqual(calls.refreshed, ["vault-delete"]);
    assert.deepEqual(calls.snapshotWrites, ["vault-delete"]);
  });
});

function createCalls(source: EventOnlySourceAdapter) {
  const telemetry: Record<string, number | string | boolean> = {};
  const traces: Array<Omit<DiagnosticTraceEvent, "time">> = [];
  const dirty: string[] = [];
  const cleared: string[] = [];
  const deleted: string[] = [];
  const refreshed: string[] = [];
  const snapshotWrites: string[] = [];
  const errors: unknown[] = [];
  return {
    telemetry,
    traces,
    dirty,
    cleared,
    deleted,
    refreshed,
    snapshotWrites,
    errors,
    options: {
      source,
      telemetry,
      trace: (entry: Omit<DiagnosticTraceEvent, "time">) => traces.push(entry),
      clearDirtySourceFile: (path: string) => {
        cleared.push(path);
      },
      markSourceDirty: (file: SourceFileInfo, reason: string) => {
        dirty.push(`${file.path}:${reason}`);
      },
      deleteFileIndex: async (path: string) => {
        deleted.push(path);
      },
      refreshDirtyProjections: async (reason: string) => {
        refreshed.push(reason);
      },
      scheduleIndexSnapshotWrite: (reason: string) => {
        snapshotWrites.push(reason);
      },
      onDeleteError: (error: unknown) => {
        errors.push(error);
      }
    }
  };
}

function sourceFile(path: string): SourceFileInfo {
  return {
    path,
    basename: path.split("/").pop()?.replace(/\.md$/i, "") ?? path,
    extension: "md",
    stat: { mtime: 1, size: 1 }
  };
}

class EventOnlySourceAdapter implements SourceAdapter {
  private callback: ((event: VaultEvent) => void) | null = null;
  subscriptionCount = 0;

  emit(event: VaultEvent): void {
    this.callback?.(event);
  }

  listMarkdownFiles(): SourceFileInfo[] {
    return [];
  }

  async readFile(path: string): Promise<MarkdownFileSnapshot> {
    throw new Error(`Unexpected read: ${path}`);
  }

  statFile(_path: string): SourceFileInfo | null {
    return null;
  }

  getCurrentFile(): SourceFileInfo | null {
    return null;
  }

  onVaultEvent(callback: (event: VaultEvent) => void): () => void {
    this.subscriptionCount += 1;
    this.callback = callback;
    return () => {
      if (this.callback === callback) this.callback = null;
    };
  }
}

async function waitFor(predicate: () => boolean): Promise<void> {
  const deadline = Date.now() + 1000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("Timed out waiting for vault event side effect");
}
