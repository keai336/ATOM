import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  prismBuilderConditionForOperator,
  prismBuilderConditionInputValue,
  prismBuilderConditionValueFromInput,
  prismBuilderConditionValueOrFallback,
  prismBuilderSingleConditionInputType,
  prismBuilderTodayInput
} from "../src/plugin/prism-builder-condition-editor";
import type { PrismFieldCatalogOption, PrismFieldKind } from "../src/prism/prism-field-catalog";

describe("Prism builder condition editor helpers", () => {
  const fixedNow = new Date("2026-05-30T12:00:00.000Z");

  it("normalizes operator changes while preserving valid values", () => {
    const amount = field("amount", "number");

    assert.deepEqual(prismBuilderConditionForOperator({
      kind: "field",
      field: "amount",
      operator: "=",
      value: "12"
    }, "between", amount, fixedNow), {
      kind: "field",
      field: "amount",
      operator: "between",
      value: "12",
      valueEnd: "12"
    });

    assert.deepEqual(prismBuilderConditionForOperator({
      kind: "field",
      field: "amount",
      operator: "=",
      value: "bad"
    }, "between", amount, fixedNow), {
      kind: "field",
      field: "amount",
      operator: "between",
      value: "0",
      valueEnd: "0"
    });
  });

  it("uses fixed date fallbacks for date ranges and clears values for no-input operators", () => {
    const date = field("occurredAt", "date", { dateStorage: "timestamp" });

    assert.deepEqual(prismBuilderConditionForOperator({
      kind: "field",
      field: "occurredAt",
      operator: "on",
      value: "not-a-date"
    }, "between", date, fixedNow), {
      kind: "field",
      field: "occurredAt",
      operator: "between",
      value: "2026-05-30",
      valueEnd: "2026-05-30"
    });

    assert.deepEqual(prismBuilderConditionForOperator({
      kind: "field",
      field: "occurredAt",
      operator: "between",
      value: "2026-05-01",
      valueEnd: "2026-05-10",
      values: ["stale"],
      days: 7
    }, "thisMonth", date, fixedNow), {
      kind: "field",
      field: "occurredAt",
      operator: "thisMonth"
    });
  });

  it("normalizes multi-value and rolling-day operator state", () => {
    const atomType = field("atomType", "enum", { uniqueValues: ["bill", "event"] });
    const date = field("occurredAt", "date");

    assert.deepEqual(prismBuilderConditionForOperator({
      kind: "field",
      field: "atomType",
      operator: "=",
      value: "bill, event"
    }, "in", atomType, fixedNow), {
      kind: "field",
      field: "atomType",
      operator: "in",
      values: ["bill", "event"],
      value: undefined,
      valueEnd: undefined
    });

    assert.deepEqual(prismBuilderConditionForOperator({
      kind: "field",
      field: "occurredAt",
      operator: "on",
      value: "14"
    }, "lastDays", date, fixedNow), {
      kind: "field",
      field: "occurredAt",
      operator: "lastDays",
      days: 14,
      value: "14",
      valueEnd: undefined,
      values: undefined
    });
  });

  it("centralizes input display and storage conversions", () => {
    const path = field("sourcePath", "path");
    const date = field("occurredAt", "date", { dateStorage: "timestamp" });
    const text = field("displayText", "text");

    assert.equal(prismBuilderSingleConditionInputType("underFolder", path), "text");
    assert.equal(prismBuilderSingleConditionInputType("=", date), "date");
    assert.equal(prismBuilderConditionInputValue(String(Date.parse("2026-05-30T00:00:00.000Z")), date), "2026-05-30");
    assert.equal(prismBuilderConditionValueFromInput("2026-05-30", date), String(Date.parse("2026-05-30T00:00:00.000Z")));
    assert.equal(prismBuilderConditionValueFromInput("\\Daily\\Finance\\", path), "Daily/Finance/");
    assert.equal(prismBuilderConditionValueFromInput("  rent  ", text), "rent");
    assert.equal(prismBuilderConditionValueOrFallback("bad", "2026-05-30", date), "2026-05-30");
    assert.equal(prismBuilderTodayInput(fixedNow), "2026-05-30");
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
