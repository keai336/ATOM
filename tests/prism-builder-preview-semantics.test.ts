import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderPreviewNotes,
  prismBuilderPreviewStepRows,
  prismBuilderTraceStageLabel
} from "../src/plugin/prism-builder-preview-semantics";
import type { PrismExecutionResultV1 } from "../src/prism/prism-spec";

describe("Prism builder preview semantics helpers", () => {
  it("builds stable step counts for record and grouped outputs", () => {
    assert.deepEqual(prismBuilderPreviewStepRows(result("records", 4, 0)), [
      ["源", "12 条"],
      ["范围", "9 条"],
      ["候选面", "2 桶"],
      ["条件后", "4 条"],
      ["输出", "4 条"]
    ]);
    assert.deepEqual(prismBuilderPreviewStepRows(result("group", 0, 3)), [
      ["源", "12 条"],
      ["范围", "9 条"],
      ["候选面", "2 桶"],
      ["条件后", "4 条"],
      ["输出", "3 桶"]
    ]);
  });

  it("keeps execution-flow and warning notes separate from errors", () => {
    assert.deepEqual(prismBuilderPreviewNotes(result("records", 4, 0), ["账单", "全部", "列表"]), [
      "执行顺序：账单 -> 全部 -> 列表",
      "sample warning"
    ]);
  });

  it("labels trace stages with the existing Builder wording", () => {
    assert.equal(prismBuilderTraceStageLabel("scope"), "范围");
    assert.equal(prismBuilderTraceStageLabel("provenance"), "解析");
    assert.equal(prismBuilderTraceStageLabel("facet"), "标签/链接");
    assert.equal(prismBuilderTraceStageLabel("filter"), "字段");
    assert.equal(prismBuilderTraceStageLabel("condition"), "条件");
    assert.equal(prismBuilderTraceStageLabel(undefined), "未命中");
  });
});

function result(transformKind: "records" | "group", recordCount: number, bucketCount: number): PrismExecutionResultV1 {
  return {
    spec: { transform: { kind: transformKind } },
    records: Array.from({ length: recordCount }, (_, index) => ({ id: `record-${index}` })),
    buckets: Array.from({ length: bucketCount }, (_, index) => ({ key: `bucket-${index}` })),
    facetBuckets: [{ dimension: "tag" }, { dimension: "link" }],
    trace: {
      selected: { count: 12, records: [] },
      scoped: { count: 9, records: [] },
      filtered: { count: 4, records: [] },
      facetBuckets: [],
      transformed: [],
      diagnostics: [
        { severity: "warning", code: "sample-warning", message: "sample warning" },
        { severity: "error", code: "sample-error", message: "sample error" }
      ],
      recordTraces: []
    }
  } as unknown as PrismExecutionResultV1;
}
