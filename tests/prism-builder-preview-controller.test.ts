import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PrismBuilderPreviewController, type PrismBuilderPreviewRun } from "../src/plugin/prism-builder-preview-controller";

describe("Prism builder preview controller", () => {
  it("debounces scheduled preview refreshes", async () => {
    const generations: number[] = [];
    const controller = new PrismBuilderPreviewController((run) => {
      generations.push(run.generation);
    });

    controller.schedule(20);
    controller.schedule(0);
    await sleep(30);

    assert.deepEqual(generations, [1]);
  });

  it("marks older async preview runs stale when a newer run starts", async () => {
    const runs: PrismBuilderPreviewRun[] = [];
    const firstRunCurrentAfterSecondRun: boolean[] = [];
    const controller = new PrismBuilderPreviewController(async (run) => {
      runs.push(run);
      if (run.generation === 1) {
        await sleep(20);
        firstRunCurrentAfterSecondRun.push(run.isCurrent());
      }
    });

    controller.schedule(0);
    await sleep(5);
    controller.schedule(0);
    await sleep(40);

    assert.deepEqual(runs.map((run) => run.generation), [1, 2]);
    assert.deepEqual(firstRunCurrentAfterSecondRun, [false]);
    assert.equal(runs[1]?.isCurrent(), true);
  });

  it("cancels scheduled preview work without invalidating an already started run", async () => {
    const currentStates: boolean[] = [];
    const controller = new PrismBuilderPreviewController(async (run) => {
      await sleep(5);
      currentStates.push(run.isCurrent());
    });

    controller.schedule(0);
    await sleep(1);
    controller.cancelScheduled();
    await sleep(20);

    assert.deepEqual(currentStates, [true]);

    const cancelledRuns: number[] = [];
    const nextController = new PrismBuilderPreviewController((run) => {
      cancelledRuns.push(run.generation);
    });
    nextController.schedule(10);
    nextController.cancelScheduled();
    await sleep(20);

    assert.deepEqual(cancelledRuns, []);
  });
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
