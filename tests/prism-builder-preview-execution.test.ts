import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { MemoryIndexStore } from "../src/index/memory-index-store";
import { createPrismBuilderPreviewExecution } from "../src/plugin/prism-builder-preview-execution";
import type { AtomRecord } from "../src/types";

describe("Prism Builder preview execution", () => {
  it("serializes the preview source and forwards execution options", async () => {
    const store = await seededStore();
    const preview = createPrismBuilderPreviewExecution({
      store,
      currentPath: "Daily/current.md",
      sampleSize: 1,
      traceSampleSize: 1,
      params: {
        schema: "prism@1",
        source: "atoms",
        atomType: "bill",
        scope: "current-file",
        groupBy: "day",
        measure: "sum",
        valueField: "amount",
        visual: "rank"
      }
    });

    assert.equal(preview.spec.scope?.kind, "current-file");
    assert.match(preview.source, /schema: prism@1/);
    assert.match(preview.source, /scope: current-file/);

    const result = await preview.execute();

    assert.deepEqual(result.records.map((record) => record.atomId), ["current-bill"]);
    assert.equal(result.trace.selected.count, 2);
    assert.equal(result.trace.selected.records.length, 1);
    assert.equal(result.trace.recordTraces.length, 1);
  });

  it("keeps preview source assignment before async execution in the Modal", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const helper = readFileSync("src/plugin/prism-builder-preview-execution.ts", "utf8");
    const flow = readFileSync("src/plugin/prism-builder-preview-flow.ts", "utf8");

    assert.match(modal, /createPrismBuilderPreviewExecution/);
    assert.match(modal, /runPrismBuilderPreviewFlow/);
    assert.doesNotMatch(modal, /from "\.\.\/prism\/prism-executor"/);
    assert.doesNotMatch(modal, /from "\.\.\/prism\/prism-serializer"/);
    assert.doesNotMatch(modal, /executePrism\(/);
    assert.match(helper, /parsePrismParams/);
    assert.match(helper, /serializePrismBlock/);
    assert.match(helper, /executePrism/);

    const sourceIndex = flow.indexOf("input.renderSource(preview.source)");
    const executeIndex = flow.indexOf("await preview.execute()");
    assert.ok(sourceIndex >= 0, "preview flow should render serialized Markdown source");
    assert.ok(executeIndex >= 0, "preview flow should still await preview execution");
    assert.ok(sourceIndex < executeIndex, "serialized source should render before async execution can fail");
  });

  it("leaves stale-run guard and rerender decision outside the execution helper", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const flow = readFileSync("src/plugin/prism-builder-preview-flow.ts", "utf8");
    const resultController = readFileSync("src/plugin/prism-builder-preview-result-controller.ts", "utf8");
    const renderer = readFileSync("src/plugin/prism-builder-preview-renderer.ts", "utf8");

    for (const token of [
      "run.isCurrent",
      "renderPreservingScroll",
      "renderPrismBuilderPreviewResult",
      "renderPrismBuilderPreviewError",
      "renderFacetOptions"
    ]) {
      assert.match(modal, new RegExp(escapeRegExp(token)));
    }
    assert.match(flow, /executeIsCurrent/);
    assert.match(resultController, /prismBuilderPreviewResultAction/);
    assert.match(resultController, /input\.rerenderPreservingScroll\(\)/);
    assert.match(resultController, /input\.renderPreview\(input\.result\)/);

    for (const token of [
      "renderPrismBuilderPreviewSemantics",
      "renderFacetOptions",
      "renderPrismResult",
      "atom-prism-builder-error"
    ]) {
      assert.match(renderer, new RegExp(escapeRegExp(token)));
    }
  });
});

async function seededStore(): Promise<MemoryIndexStore> {
  const store = new MemoryIndexStore();
  await store.open();
  store.atoms.set("current-bill", atom("current-bill", "Coffee", -28, "Daily/current.md"));
  store.atoms.set("other-bill", atom("other-bill", "Lunch", -46, "Daily/other.md"));
  return store;
}

function atom(atomId: string, displayText: string, amount: number, sourcePath: string): AtomRecord {
  return {
    atomId,
    atomType: "bill",
    sourcePath,
    occurredAt: Date.parse("2026-05-30T00:00:00Z"),
    text: displayText,
    cleanText: displayText,
    displayText,
    displayParts: [{ type: "text", text: displayText }],
    value: { amount },
    rawText: displayText,
    sourceHash: "hash",
    parserVersion: "test"
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
