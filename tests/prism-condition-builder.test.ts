import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compilePrismBuilderConditions,
  parsePrismBuilderConditions,
  parsePrismBuilderValueFilter,
  serializePrismBuilderValueFilter,
  type PrismBuilderCondition
} from "../src/prism/prism-condition-builder";
import type { PrismFieldCatalogOption, PrismFieldKind } from "../src/prism/prism-field-catalog";
import type { PrismValueFilterV1 } from "../src/prism/prism-spec";

describe("Prism condition builder", () => {
  const fields = [
    field("occurredAt", "date", { dateStorage: "timestamp", label: "发生日期" }),
    field("billDate", "date", { dateStorage: "date-string", label: "账单日期" }),
    field("amount", "number", { label: "金额" }),
    field("atomType", "enum", { label: "原子类型", uniqueValues: ["bill", "event", "task"] }),
    field("sourcePath", "path", { label: "来源路径" }),
    field("displayText", "text", { label: "显示文本" })
  ];

  it("compiles timestamp date-on to a half-open day range and parses it back", () => {
    const result = compilePrismBuilderConditions([
      { kind: "field", field: "occurredAt", operator: "on", value: "2026-04-25" }
    ], { fieldOptions: fields });

    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual(result.filters, [
      { field: "occurredAt", operator: ">=", value: Date.parse("2026-04-25T00:00:00.000Z") },
      { field: "occurredAt", operator: "<", value: Date.parse("2026-04-26T00:00:00.000Z") }
    ]);
    assert.deepEqual(parsePrismBuilderConditions({ filters: result.filters }, { fieldOptions: fields }).conditions, [
      { kind: "field", field: "occurredAt", operator: "on", value: "2026-04-25" }
    ]);
  });

  it("compiles date-string ranges as inclusive date filters", () => {
    const result = compilePrismBuilderConditions([
      { kind: "field", field: "billDate", operator: "between", value: "2026-04-01", valueEnd: "2026-04-30" }
    ], { fieldOptions: fields });

    assert.deepEqual(result.filters, [
      { field: "billDate", operator: ">=", value: "2026-04-01" },
      { field: "billDate", operator: "<=", value: "2026-04-30" }
    ]);
    assert.deepEqual(parsePrismBuilderConditions({ filters: result.filters }, { fieldOptions: fields }).conditions, [
      { kind: "field", field: "billDate", operator: "between", value: "2026-04-01", valueEnd: "2026-04-30" }
    ]);
  });

  it("compiles negative numeric ranges and rejects inverted ranges", () => {
    const result = compilePrismBuilderConditions([
      { kind: "field", field: "amount", operator: "between", value: "-500", valueEnd: "0" }
    ], { fieldOptions: fields });

    assert.deepEqual(result.filters, [
      { field: "amount", operator: ">=", value: -500 },
      { field: "amount", operator: "<=", value: 0 }
    ]);
    assert.deepEqual(parsePrismBuilderConditions({ filters: result.filters }, { fieldOptions: fields }).conditions, [
      { kind: "field", field: "amount", operator: "between", value: "-500", valueEnd: "0" }
    ]);

    const invalid = compilePrismBuilderConditions([
      { kind: "field", field: "amount", operator: "between", value: "10", valueEnd: "0" }
    ], { fieldOptions: fields });
    assert.ok(invalid.diagnostics.some((item) => item.code === "condition-range"));
  });

  it("compiles enum in/not-in groups and recognizes them on parse", () => {
    const include = compilePrismBuilderConditions([
      { kind: "field", field: "atomType", operator: "in", values: ["bill", "event"] }
    ], { fieldOptions: fields });
    assert.deepEqual(include.condition, {
      kind: "group",
      logic: "or",
      children: [
        { kind: "rule", field: "atomType", operator: "=", value: "bill" },
        { kind: "rule", field: "atomType", operator: "=", value: "event" }
      ]
    });
    assert.deepEqual(parsePrismBuilderConditions({ condition: include.condition }, { fieldOptions: fields }).conditions, [
      { kind: "field", field: "atomType", operator: "in", values: ["bill", "event"] }
    ]);

    const exclude = compilePrismBuilderConditions([
      { kind: "field", field: "atomType", operator: "notIn", values: ["project", "task"] }
    ], { fieldOptions: fields });
    assert.deepEqual(parsePrismBuilderConditions({ filters: exclude.filters }, { fieldOptions: fields }).conditions, [
      { kind: "field", field: "atomType", operator: "notIn", values: ["project", "task"] }
    ]);
  });

  it("compiles empty and under-folder conditions without UI-only params", () => {
    const result = compilePrismBuilderConditions([
      { kind: "field", field: "displayText", operator: "isEmpty" },
      { kind: "field", field: "sourcePath", operator: "underFolder", value: "Daily\\Finance" }
    ], { fieldOptions: fields });

    assert.deepEqual(result.filters, [
      { field: "displayText", operator: "isEmpty", value: null },
      { field: "sourcePath", operator: "startsWith", value: "Daily/Finance/" }
    ]);
    assert.equal(serializePrismBuilderValueFilter(result.filters![0]), "displayText isEmpty");
    assert.deepEqual(parsePrismBuilderValueFilter("displayText isNotEmpty"), {
      field: "displayText",
      operator: "isNotEmpty",
      value: null
    });
  });

  it("keeps mixed advanced groups as Prism condition JSON", () => {
    const conditions: PrismBuilderCondition[] = [
      { kind: "field", field: "amount", operator: "between", value: "-20", valueEnd: "0" },
      { kind: "field", field: "atomType", operator: "in", values: ["bill", "event"] }
    ];
    const result = compilePrismBuilderConditions(conditions, { fieldOptions: fields });

    assert.equal(result.filters, undefined);
    assert.equal(result.condition?.kind, "group");
    assert.equal(result.condition?.kind === "group" ? result.condition.children.length : 0, 2);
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
