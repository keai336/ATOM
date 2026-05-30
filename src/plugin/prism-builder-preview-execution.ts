import type { IndexStore } from "../index/index-store";
import { executePrism, type PrismExecutionOptionsV1 } from "../prism/prism-executor";
import { parsePrismParams, serializePrismBlock } from "../prism/prism-serializer";
import type { PrismExecutionResultV1, PrismSpecV1 } from "../prism/prism-spec";

export interface PrismBuilderPreviewExecutionInput {
  params: Record<string, string>;
  store: IndexStore;
  currentPath?: string;
  sampleSize?: number;
  traceSampleSize?: number;
}

export interface PrismBuilderPreviewExecution {
  spec: PrismSpecV1;
  source: string;
  execute(): Promise<PrismExecutionResultV1>;
}

export function createPrismBuilderPreviewExecution(input: PrismBuilderPreviewExecutionInput): PrismBuilderPreviewExecution {
  const { store } = input;
  const spec = parsePrismParams({ ...input.params });
  const source = serializePrismBlock(spec);
  const options: PrismExecutionOptionsV1 = {
    currentPath: input.currentPath,
    sampleSize: input.sampleSize ?? 500,
    traceSampleSize: input.traceSampleSize ?? 8
  };

  return {
    spec,
    source,
    execute: () => executePrism(store, spec, options)
  };
}
