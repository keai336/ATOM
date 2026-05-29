import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderConditionLogic,
  prismBuilderReadConditions,
  prismBuilderWriteConditions
} from "../src/plugin/prism-builder-condition-state";
import type { PrismBuilderCondition } from "../src/prism/prism-condition-builder";
import type { PrismFieldCatalogOption, PrismFieldKind } from "../src/prism/prism-field-catalog";
import type { PrismConditionV1 } from "../src/prism/prism-spec";

describe("Prism builder condition state helpers", () => {
  const fields = [
    field("amount", "number", { label: "金额" }),
    field("displayText", "text", { label: "显示文本" }),
    field("atomType", "enum", { label: "原子类型", uniqueValues: ["bill", "event", "task"] })
  ];

  it("reads flat filter params with explicit OR logic", () => {
    const params = {
      filter: "amount >= 10",
      "filter.2": "displayText contains \"rent\"",
      conditionLogic: "or"
    };

    assert.equal(prismBuilderConditionLogic(params), "or");
    assert.deepEqual(prismBuilderReadConditions(params, fields), [
      { kind: "field", field: "amount", operator: ">=", value: "10" },
      { kind: "field", field: "displayText", operator: "contains", value: "rent" }
    ]);
  });

  it("prefers condition JSON over stale filters and derives group logic", () => {
    const condition: PrismConditionV1 = {
      kind: "group",
      logic: "or",
      children: [
        { kind: "rule", field: "amount", operator: "<", value: 50 },
        { kind: "rule", field: "displayText", operator: "contains", value: "refund" }
      ]
    };

    const params = {
      filter: "amount >= 999",
      condition: JSON.stringify(condition)
    };

    assert.equal(prismBuilderConditionLogic(params), "or");
    assert.deepEqual(prismBuilderReadConditions(params, fields), [
      { kind: "field", field: "amount", operator: "<", value: "50" },
      { kind: "field", field: "displayText", operator: "contains", value: "refund" }
    ]);
  });

  it("writes flat filters while removing stale condition params and preserving unrelated params", () => {
    const params = {
      title: "支出",
      filter: "amount > 1",
      "filter.2": "displayText contains \"old\"",
      condition: "{\"kind\":\"rule\"}",
      conditionLogic: "or"
    };

    const next = prismBuilderWriteConditions(params, [
      { kind: "field", field: "amount", operator: ">=", value: "100" }
    ], "and", fields);

    assert.deepEqual(next, {
      title: "支出",
      "filter.1": "amount >= 100"
    });
    assert.equal(params.filter, "amount > 1");
  });

  it("keeps OR flat rules as filters plus conditionLogic", () => {
    const next = prismBuilderWriteConditions({}, [
      { kind: "field", field: "amount", operator: ">=", value: "100" },
      { kind: "field", field: "displayText", operator: "contains", value: "rent" }
    ], "or", fields);

    assert.deepEqual(next, {
      conditionLogic: "or",
      "filter.1": "amount >= 100",
      "filter.2": "displayText contains \"rent\""
    });
  });

  it("retains mixed advanced groups as Prism condition JSON", () => {
    const conditions: PrismBuilderCondition[] = [
      { kind: "field", field: "amount", operator: "between", value: "-20", valueEnd: "0" },
      { kind: "field", field: "atomType", operator: "in", values: ["bill", "event"] }
    ];

    const next = prismBuilderWriteConditions({ title: "混合条件" }, conditions, "and", fields);
    const condition = JSON.parse(next.condition ?? "") as PrismConditionV1;

    assert.equal(next.title, "混合条件");
    assert.equal(next["filter.1"], undefined);
    assert.equal(condition.kind, "group");
    assert.equal(condition.kind === "group" ? condition.children.length : 0, 2);
  });

  it("falls back to AND logic for invalid condition JSON", () => {
    assert.equal(prismBuilderConditionLogic({ condition: "{bad json" }), "and");
  });
});

function field(
  fieldName: string,
  kind: PrismFieldKind,
  extra: Partial<PrismFieldCatalogOption> = {}
): PrismFieldCatalogOption {
  return {
    field: fieldName,
    kind,
    label: fieldName,
    source: "atom-base",
    count: 0,
    sampleSize: 0,
    numericCount: kind === "number" ? 1 : 0,
    dateCount: kind === "date" ? 1 : 0,
    uniqueValues: [],
    examples: [],
    applicableAtomTypes: [],
    applicabilityLabel: "适用: 待采样",
    stability: "sample",
    applicableObjectTypes: [],
    ...extra
  };
}
