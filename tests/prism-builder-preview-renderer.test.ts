import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  prismBuilderPreviewErrorMessage,
  renderPrismBuilderPreviewError,
  renderPrismBuilderPreviewSource,
  resetPrismBuilderPreviewRenderHosts,
  type PrismBuilderPreviewRenderHosts
} from "../src/plugin/prism-builder-preview-renderer";
import { FakeElement } from "./test-utils";

describe("Prism Builder preview renderer", () => {
  it("resets preview DOM hosts and writes Markdown source independently of execution", () => {
    const { hosts, raw } = fakeHosts();
    raw.resultHost.createDiv({ text: "old result" });
    raw.metaHost.createDiv({ text: "old meta" });
    raw.facetsHost.createDiv({ text: "old facets" });
    raw.sourceHost.setText("old source");

    resetPrismBuilderPreviewRenderHosts(hosts);

    assert.equal(raw.resultHost.textContent, "");
    assert.equal(raw.metaHost.textContent, "");
    assert.equal(raw.facetsHost.textContent, "");
    assert.equal(raw.sourceHost.textContent, "");

    renderPrismBuilderPreviewSource(hosts, "```atom-prism\nschema: prism@1\n```");

    assert.match(raw.sourceHost.textContent, /schema: prism@1/);
  });

  it("renders preview errors with the existing error class and message fallback", () => {
    const { hosts, raw } = fakeHosts();

    renderPrismBuilderPreviewError(hosts, new Error("preview failed"));
    assert.equal(raw.resultHost.findByClass("atom-prism-builder-error")?.textContent, "preview failed");
    assert.equal(prismBuilderPreviewErrorMessage("plain failure"), "plain failure");
  });

  it("keeps render continuation in the helper while Modal owns stale guard and rerender decisions", () => {
    const renderer = readFileSync("src/plugin/prism-builder-preview-renderer.ts", "utf8");
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const flow = readFileSync("src/plugin/prism-builder-preview-flow.ts", "utf8");
    const resultController = readFileSync("src/plugin/prism-builder-preview-result-controller.ts", "utf8");

    assert.match(renderer, /renderPrismBuilderPreviewSemantics\(hosts\.metaHost, input\.result, input\.executionFlowSteps\)/);
    assert.match(renderer, /input\.renderFacetOptions\(hosts\.facetsHost, input\.result\)/);
    assert.match(renderer, /renderPrismResult\(hosts\.resultHost, input\.app, input\.result\)/);
    assert.match(renderer, /atom-prism-builder-error/);

    assert.match(modal, /run\.isCurrent/);
    assert.match(modal, /handlePrismBuilderPreviewResult/);
    assert.match(modal, /renderPreservingScroll/);
    assert.match(modal, /resetPrismBuilderPreviewRenderHosts/);
    assert.match(modal, /renderPrismBuilderPreviewSource\(renderHosts, source\)/);
    assert.match(modal, /renderPrismBuilderPreviewResult/);
    assert.match(modal, /renderPrismBuilderPreviewError/);
    assert.doesNotMatch(modal, /renderPrismBuilderPreviewSemantics/);
    assert.doesNotMatch(modal, /renderPrismResult/);

    const sourceIndex = flow.indexOf("input.renderSource(preview.source)");
    const executeIndex = flow.indexOf("await preview.execute()");
    assert.ok(sourceIndex >= 0, "preview flow should still render serialized Markdown source");
    assert.ok(executeIndex >= 0, "preview flow should still await preview execution");
    assert.ok(sourceIndex < executeIndex, "serialized source should render before async execution can fail");

    assert.match(resultController, /prismBuilderPreviewResultAction/);
    assert.match(resultController, /input\.rerenderPreservingScroll\(\)/);
    assert.match(resultController, /input\.renderPreview\(input\.result\)/);
  });
});

function fakeHosts(): {
  hosts: PrismBuilderPreviewRenderHosts;
  raw: Record<keyof PrismBuilderPreviewRenderHosts, FakeElement>;
} {
  const raw = {
    resultHost: new FakeElement(),
    metaHost: new FakeElement(),
    facetsHost: new FakeElement(),
    sourceHost: new FakeElement()
  };
  return {
    raw,
    hosts: raw as unknown as PrismBuilderPreviewRenderHosts
  };
}
