import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  runPrismBuilderPreviewFlow,
  type PrismBuilderPreviewFlowOutcome
} from "../src/plugin/prism-builder-preview-flow";
import type { PrismExecutionResultV1, PrismSpecV1 } from "../src/prism/prism-spec";

describe("Prism Builder preview flow", () => {
  const result = { facetBuckets: [] } as unknown as PrismExecutionResultV1;

  it("keeps reset, source write, async execute, stale guard, and render continuation ordered", async () => {
    const calls: string[] = [];
    const outcome = await runPrismBuilderPreviewFlow({
      reset: () => calls.push("reset"),
      createExecution: () => {
        calls.push("create");
        return {
          spec: {} as PrismSpecV1,
          source: "schema: prism@1",
          execute: async () => {
            calls.push("execute");
            return result;
          }
        };
      },
      renderSource: (source) => calls.push(`source:${source}`),
      executeIsCurrent: () => {
        calls.push("current");
        return true;
      },
      handleResult: (previewResult) => {
        assert.equal(previewResult, result);
        calls.push("result");
        return { kind: "render-preview" };
      },
      renderError: () => calls.push("error")
    });

    assert.deepEqual(outcome, { kind: "render-preview" });
    assert.deepEqual(calls, ["reset", "create", "source:schema: prism@1", "execute", "current", "result"]);
  });

  it("skips result continuation when the run is stale after execution", async () => {
    const calls: string[] = [];
    const outcome = await runPrismBuilderPreviewFlow({
      reset: () => calls.push("reset"),
      createExecution: () => ({
        spec: {} as PrismSpecV1,
        source: "source",
        execute: async () => {
          calls.push("execute");
          return result;
        }
      }),
      renderSource: () => calls.push("source"),
      executeIsCurrent: () => false,
      handleResult: () => {
        calls.push("result");
        return { kind: "render-preview" };
      },
      renderError: () => calls.push("error")
    });

    assert.deepEqual(outcome, { kind: "stale" });
    assert.deepEqual(calls, ["reset", "source", "execute"]);
  });

  it("renders errors only for the current run", async () => {
    const currentCalls: string[] = [];
    const currentOutcome = await failingFlow(true, currentCalls);
    assert.deepEqual(currentOutcome, { kind: "error" });
    assert.deepEqual(currentCalls, ["reset", "source", "execute", "current", "error:preview failed"]);

    const staleCalls: string[] = [];
    const staleOutcome = await failingFlow(false, staleCalls);
    assert.deepEqual(staleOutcome, { kind: "stale" });
    assert.deepEqual(staleCalls, ["reset", "source", "execute"]);
  });

  it("keeps Modal as callback owner for catalog state, rerender, and renderer helpers", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const flow = readFileSync("src/plugin/prism-builder-preview-flow.ts", "utf8");
    const resultController = readFileSync("src/plugin/prism-builder-preview-result-controller.ts", "utf8");

    assert.match(modal, /runPrismBuilderPreviewFlow/);
    assert.match(modal, /executeIsCurrent: \(\) => run\.isCurrent\(\)/);
    assert.match(modal, /handlePrismBuilderPreviewResult/);
    assert.match(modal, /renderPrismBuilderPreviewSource/);
    assert.match(modal, /renderPrismBuilderPreviewError/);
    assert.match(modal, /renderPrismBuilderPreviewResult/);
    assert.match(modal, /renderPreservingScroll/);

    assert.match(flow, /input\.renderSource\(preview\.source\)/);
    assert.match(flow, /await preview\.execute\(\)/);
    assert.match(flow, /if \(!input\.executeIsCurrent\(\)\) return \{ kind: "stale" \}/);
    assert.match(flow, /return input\.handleResult\(result\)/);
    assert.match(flow, /input\.renderError\(error\)/);
    assert.doesNotMatch(flow, /renderPreservingScroll/);
    assert.doesNotMatch(flow, /prismBuilderPreviewResultAction/);

    assert.match(resultController, /prismBuilderPreviewResultAction/);
    assert.match(resultController, /input\.rerenderPreservingScroll\(\)/);
    assert.match(resultController, /input\.renderPreview\(input\.result\)/);
  });
});

async function failingFlow(current: boolean, calls: string[]): Promise<PrismBuilderPreviewFlowOutcome> {
  return runPrismBuilderPreviewFlow({
    reset: () => calls.push("reset"),
    createExecution: () => ({
      spec: {} as PrismSpecV1,
      source: "source",
      execute: async () => {
        calls.push("execute");
        throw new Error("preview failed");
      }
    }),
    renderSource: () => calls.push("source"),
    executeIsCurrent: () => {
      if (current) calls.push("current");
      return current;
    },
    handleResult: () => {
      calls.push("result");
      return { kind: "render-preview" };
    },
    renderError: (error) => calls.push(`error:${error instanceof Error ? error.message : String(error)}`)
  });
}
