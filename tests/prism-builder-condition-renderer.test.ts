import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderConditionDatalistValues,
  prismBuilderConditionMultiValues,
  prismBuilderConditionStaticText
} from "../src/plugin/prism-builder-condition-renderer";
import type { PrismFieldCatalogOption } from "../src/prism/prism-field-catalog";

describe("Prism builder condition renderer helpers", () => {
  it("keeps no-input condition labels stable", () => {
    assert.equal(prismBuilderConditionStaticText("thisMonth"), "保存时写入固定月份范围");
    assert.equal(prismBuilderConditionStaticText("isEmpty"), "无需输入");
  });

  it("derives multi-value chips from structured values or legacy text", () => {
    assert.deepEqual(prismBuilderConditionMultiValues({
      kind: "field",
      field: "atomType",
      operator: "in",
      values: ["bill", "event"],
      value: "stale"
    }), ["bill", "event"]);
    assert.deepEqual(prismBuilderConditionMultiValues({
      kind: "field",
      field: "atomType",
      operator: "in",
      value: "bill, event"
    }), ["bill", "event"]);
  });

  it("filters datalist suggestions already present as chips", () => {
    assert.deepEqual(prismBuilderConditionDatalistValues(field("atomType", ["bill", "event", "task"]), ["bill"]), ["event", "task"]);
  });
});

function field(fieldName: string, uniqueValues: string[]): PrismFieldCatalogOption {
  return {
    field: fieldName,
    kind: "enum",
    label: fieldName,
    source: "atom-base",
    count: 0,
    sampleSize: 0,
    numericCount: 0,
    dateCount: 0,
    uniqueValues,
    examples: [],
    applicableAtomTypes: [],
    applicabilityLabel: "适用: 待采样",
    stability: "sample",
    applicableObjectTypes: []
  };
}
