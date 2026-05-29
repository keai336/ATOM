import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DirtySourceTracker } from "../src/core/runtime/DirtySourceTracker";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "../src/source/SourceAdapter";
import type { MarkdownFileSnapshot } from "../src/types";

describe("DirtySourceTracker", () => {
  it("selects dirty paths by scope and resolves missing files through source stats", () => {
    const tracker = new DirtySourceTracker(10);
    const fileA = sourceFile("journal/a.md");
    const fileB = sourceFile("journal/b.md");
    const source = new StatOnlySourceAdapter([fileA]);

    tracker.mark(fileA, "test");
    tracker.mark(fileB, "test");

    assert.deepEqual(tracker.selectPaths({ scopePath: fileA.path }), [fileA.path]);
    assert.deepEqual(tracker.selectPaths({ scopePath: "missing.md" }), []);
    assert.deepEqual(tracker.selectPaths({}), [fileA.path, fileB.path]);
    assert.deepEqual(tracker.selectPaths({ maxFiles: 1 }), [fileA.path]);
    assert.deepEqual(tracker.selectPaths({ maxFiles: 0 }), []);

    const resolved = tracker.resolveExisting([fileA.path, fileB.path], source);
    assert.deepEqual(resolved.files.map((file) => file.path), [fileA.path]);
    assert.deepEqual(resolved.missingPaths, [fileB.path]);
  });

  it("cancels scheduled lazy flush callbacks", async () => {
    const tracker = new DirtySourceTracker(5);
    tracker.mark(sourceFile("journal/a.md"), "test");
    let flushed = false;

    tracker.scheduleLazyFlush(() => {
      flushed = true;
    });
    tracker.cancelLazyFlush();
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(flushed, false);
  });
});

function sourceFile(path: string): SourceFileInfo {
  return {
    path,
    basename: path.split("/").pop()?.replace(/\.md$/i, "") ?? path,
    extension: "md",
    stat: { mtime: 1, size: 1 }
  };
}

class StatOnlySourceAdapter implements SourceAdapter {
  private readonly files: Map<string, SourceFileInfo>;

  constructor(files: SourceFileInfo[]) {
    this.files = new Map(files.map((file) => [file.path, file]));
  }

  listMarkdownFiles(): SourceFileInfo[] {
    return [...this.files.values()];
  }

  async readFile(path: string): Promise<MarkdownFileSnapshot> {
    throw new Error(`Unexpected read: ${path}`);
  }

  statFile(path: string): SourceFileInfo | null {
    return this.files.get(path) ?? null;
  }

  getCurrentFile(): SourceFileInfo | null {
    return null;
  }

  onVaultEvent(_callback: (event: VaultEvent) => void): () => void {
    return () => {};
  }
}
