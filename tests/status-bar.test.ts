import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AtomStatusBarController, type AtomStatusBarRuntime } from "../src/plugin/status-bar";
import type { IndexerQueueState } from "../src/index/source-indexer";
import { FakeElement } from "./test-utils";

describe("atom status bar", () => {
  it("renders startup and subscribes after runtime starts", () => {
    const item = new FakeElement();
    const runtime = fakeRuntime({ started: false });
    const opened: string[] = [];
    const controller = new AtomStatusBarController(item as never, runtime, {
      openDiagnostics: async () => { opened.push("diagnostics"); }
    });

    assert.equal(item.textContent, "⚛ …");
    controller.start();
    assert.equal(runtime.subscribed, 0);

    runtime.started = true;
    runtime.queue = queueState({ running: true, pending: 3, completed: 7 });
    controller.start();

    assert.equal(runtime.subscribed, 1);
    assert.equal(item.textContent, "⚛ ⟳ 3");
    assert.equal(item.getAttribute("aria-label"), "atom index status");

    item.click();
    assert.deepEqual(opened, ["diagnostics"]);
  });

  it("surfaces recent indexed paths and dirty files in the tooltip", () => {
    const item = new FakeElement();
    const runtime = fakeRuntime({
      started: true,
      queue: queueState({ pending: 0, completed: 2 }),
      dirtyFiles: 2,
      trace: [
        { scope: "indexer", event: "parse.indexed", path: "01 日记/2026-05-24.md" },
        { scope: "indexer", event: "parse.indexed", path: "04 项目/atom.md" }
      ],
      telemetry: { "index.lastDirtyPath": "01 日记/2026-05-25.md" }
    });

    new AtomStatusBarController(item as never, runtime, { openDiagnostics: async () => undefined }).start();

    assert.equal(item.textContent, "⚛ ◆ 2");
    assert.match(item.getAttribute("title") ?? "", /近期索引/);
    assert.match(item.getAttribute("title") ?? "", /04 项目\/atom\.md/);
    assert.match(item.getAttribute("title") ?? "", /最近变更: 01 日记\/2026-05-25\.md/);
  });

  it("prioritizes failed state over pending and dirty state", () => {
    const item = new FakeElement();
    const runtime = fakeRuntime({
      started: true,
      queue: queueState({ running: true, pending: 4, failed: 1 }),
      dirtyFiles: 3
    });

    new AtomStatusBarController(item as never, runtime, { openDiagnostics: async () => undefined }).start();

    assert.equal(item.textContent, "⚛ ! 1");
    assert.ok(item.classes.has("is-failed"));
    assert.match(item.getAttribute("title") ?? "", /索引异常/);
  });

  it("returns from dirty to idle when runtime dirty files are cleared", () => {
    const item = new FakeElement();
    const runtime = fakeRuntime({
      started: true,
      queue: queueState({ pending: 0, completed: 2 }),
      dirtyFiles: 1
    });

    new AtomStatusBarController(item as never, runtime, { openDiagnostics: async () => undefined }).start();
    assert.equal(item.textContent, "⚛ ◆ 1");

    runtime.dirtyFiles = 0;
    runtime.emitStatus();

    assert.equal(item.textContent, "⚛ ✓");
    assert.ok(item.classes.has("is-idle"));
    assert.ok(!item.classes.has("is-dirty"));
  });
});

function fakeRuntime(options: {
  started: boolean;
  queue?: IndexerQueueState;
  dirtyFiles?: number;
  telemetry?: Record<string, number | string | boolean>;
  trace?: Array<{ scope: string; event: string; path?: string; durationMs?: number; details?: Record<string, unknown> }>;
}): AtomStatusBarRuntime & {
  started: boolean;
  queue: IndexerQueueState;
  dirtyFiles: number;
  subscribed: number;
  emitStatus: () => void;
} {
  let listener: ((status: ReturnType<AtomStatusBarRuntime["status"]>) => void) | null = null;
  return {
    started: options.started,
    queue: options.queue ?? queueState(),
    dirtyFiles: options.dirtyFiles ?? 0,
    subscribed: 0,
    status() {
      return {
        started: this.started,
        backend: "indexeddb",
        queue: this.started ? this.queue : null,
        dirtyFiles: this.dirtyFiles
      };
    },
    subscribeStatus(next: (status: ReturnType<AtomStatusBarRuntime["status"]>) => void) {
      this.subscribed += 1;
      listener = next;
      next(this.status());
      return () => {
        this.subscribed -= 1;
        listener = null;
      };
    },
    debugSnapshot() {
      return {
        dirtyFiles: this.dirtyFiles,
        telemetry: options.telemetry ?? {},
        trace: options.trace ?? []
      };
    },
    emitStatus() {
      listener?.(this.status());
    }
  };
}

function queueState(overrides: Partial<IndexerQueueState> = {}): IndexerQueueState {
  return {
    pending: 0,
    running: false,
    paused: false,
    completed: 0,
    failed: 0,
    lastIndexDuration: 0,
    errors: [],
    warnings: [],
    ...overrides
  };
}
