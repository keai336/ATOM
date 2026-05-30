import type { PrismExecutionResultV1 } from "../prism/prism-spec";
import {
  prismBuilderPreviewResultAction,
  type PrismBuilderPreviewResultAction
} from "./prism-builder-preview-orchestration";

export interface PrismBuilderPreviewResultControllerInput {
  result: PrismExecutionResultV1;
  updateFieldCatalog(result: PrismExecutionResultV1): boolean;
  updateFacetSuggestionCatalog(result: PrismExecutionResultV1): boolean;
  rerenderPreservingScroll(): void;
  renderPreview(result: PrismExecutionResultV1): void;
}

export function handlePrismBuilderPreviewResult(
  input: PrismBuilderPreviewResultControllerInput
): PrismBuilderPreviewResultAction {
  const action = prismBuilderPreviewResultAction({
    result: input.result,
    updateFieldCatalog: input.updateFieldCatalog,
    updateFacetSuggestionCatalog: input.updateFacetSuggestionCatalog
  });
  if (action.kind === "rerender") {
    input.rerenderPreservingScroll();
    return action;
  }
  input.renderPreview(input.result);
  return action;
}
