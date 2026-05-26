import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RuntimeStatusNotifier } from "../src/core/runtime/RuntimeStatusNotifier";

describe("RuntimeStatusNotifier", () => {
  it("emits initial status, coalesces bursts, and flushes immediate updates", async () => {
    let status = { dirtyFiles: 0 };
    const received: number[] = [];
    const notifier = new RuntimeStatusNotifier(() => status, 25);
    const unsubscribe = notifier.subscribe((snapshot) => received.push(snapshot.dirtyFiles));

    assert.deepEqual(received, [0]);

    status = { dirtyFiles: 1 };
    notifier.notify();
    status = { dirtyFiles: 2 };
    notifier.notify();
    status = { dirtyFiles: 3 };
    notifier.notify();

    assert.deepEqual(received, [0, 1]);
    await delay(40);
    assert.deepEqual(received, [0, 1, 3]);

    status = { dirtyFiles: 4 };
    notifier.notify();
    status = { dirtyFiles: 0 };
    notifier.notify({ immediate: true });
    assert.deepEqual(received, [0, 1, 3, 4, 0]);
    await delay(40);
    assert.deepEqual(received, [0, 1, 3, 4, 0]);

    unsubscribe();
    status = { dirtyFiles: 9 };
    notifier.notify();
    await delay(40);
    assert.deepEqual(received, [0, 1, 3, 4, 0]);
  });
});

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
