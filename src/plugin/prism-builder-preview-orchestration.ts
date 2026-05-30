import type { PrismExecutionResultV1 } from "../prism/prism-spec";

export type PrismBuilderPreviewResultAction =
  | { kind: "rerender"; reason: "field-catalog" | "facet-catalog" }
  | { kind: "render-preview" };

export function prismBuilderPreviewResultAction(input: {
  result: PrismExecutionResultV1;
  updateFieldCatalog: (result: PrismExecutionResultV1) => boolean;
  updateFacetSuggestionCatalog: (result: PrismExecutionResultV1) => boolean;
}): PrismBuilderPreviewResultAction {
  if (input.updateFieldCatalog(input.result)) {
    return { kind: "rerender", reason: "field-catalog" };
  }
  if (input.updateFacetSuggestionCatalog(input.result)) {
    return { kind: "rerender", reason: "facet-catalog" };
  }
  return { kind: "render-preview" };
}
