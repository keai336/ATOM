import type { App } from "obsidian";
import type { PrismExecutionResultV1 } from "../prism/prism-spec";
import { renderPrismResult } from "../view/views/prism";
import { renderPrismBuilderPreviewSemantics } from "./prism-builder-preview-semantics";

export interface PrismBuilderPreviewRenderHosts {
  resultHost: HTMLElement;
  metaHost: HTMLElement;
  facetsHost: HTMLElement;
  sourceHost: HTMLElement;
}

export interface PrismBuilderPreviewResultRenderInput {
  app: App;
  result: PrismExecutionResultV1;
  executionFlowSteps: string[];
  renderFacetOptions(container: HTMLElement, result: PrismExecutionResultV1): void;
}

export function resetPrismBuilderPreviewRenderHosts(hosts: PrismBuilderPreviewRenderHosts): void {
  hosts.resultHost.empty();
  hosts.metaHost.empty();
  hosts.facetsHost.empty();
  hosts.sourceHost.setText("");
}

export function renderPrismBuilderPreviewSource(hosts: PrismBuilderPreviewRenderHosts, source: string): void {
  hosts.sourceHost.setText(source);
}

export function renderPrismBuilderPreviewResult(hosts: PrismBuilderPreviewRenderHosts, input: PrismBuilderPreviewResultRenderInput): void {
  renderPrismBuilderPreviewSemantics(hosts.metaHost, input.result, input.executionFlowSteps);
  input.renderFacetOptions(hosts.facetsHost, input.result);
  renderPrismResult(hosts.resultHost, input.app, input.result);
}

export function renderPrismBuilderPreviewError(hosts: PrismBuilderPreviewRenderHosts, error: unknown): void {
  hosts.resultHost.createDiv({
    cls: "atom-prism-builder-error",
    text: prismBuilderPreviewErrorMessage(error)
  });
}

export function prismBuilderPreviewErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
