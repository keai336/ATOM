import type { PrismExecutionResultV1 } from "../prism/prism-spec";
import type { PrismBuilderPreviewExecution } from "./prism-builder-preview-execution";
import type { PrismBuilderPreviewResultAction } from "./prism-builder-preview-orchestration";

export type PrismBuilderPreviewFlowOutcome =
  | PrismBuilderPreviewResultAction
  | { kind: "error" }
  | { kind: "stale" };

export interface PrismBuilderPreviewFlowInput {
  reset(): void;
  createExecution(): PrismBuilderPreviewExecution;
  renderSource(source: string): void;
  executeIsCurrent(): boolean;
  handleResult(result: PrismExecutionResultV1): PrismBuilderPreviewResultAction;
  renderError(error: unknown): void;
}

export async function runPrismBuilderPreviewFlow(input: PrismBuilderPreviewFlowInput): Promise<PrismBuilderPreviewFlowOutcome> {
  input.reset();
  try {
    const preview = input.createExecution();
    input.renderSource(preview.source);
    const result = await preview.execute();
    if (!input.executeIsCurrent()) return { kind: "stale" };
    return input.handleResult(result);
  } catch (error) {
    if (!input.executeIsCurrent()) return { kind: "stale" };
    input.renderError(error);
    return { kind: "error" };
  }
}
