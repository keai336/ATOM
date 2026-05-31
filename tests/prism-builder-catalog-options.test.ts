import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { ensurePrismFieldOption, type PrismFieldCatalogOption } from "../src/prism/prism-field-catalog";
import {
  prismBuilderConditionFieldOptions,
  prismBuilderDefaultFilterField,
  prismBuilderDefaultNumericField,
  prismBuilderFieldOption,
  prismBuilderFieldSelectOptions,
  prismBuilderNumericFieldSelectOptions,
  prismBuilderSortSelectOptions,
  type PrismBuilderFieldCatalogOptionState
} from "../src/plugin/prism-builder-catalog-options";

describe("Prism Builder catalog options", () => {
  it("builds fallback field choices and keeps selected projection metadata visible", () => {
    const state = emptyState();
    state.projectionFieldMetadata = {
      customBalance: {
        field: "customBalance",
        kind: "number",
        label: "自定义余额",
        source: "projection-payload",
        stability: "projection"
      }
    };

    assert.equal(prismBuilderConditionFieldOptions(state)[0]?.field, "amount");
    assert.deepEqual(prismBuilderFieldSelectOptions(state, "customBalance")[0], ["customBalance", "自定义余额 (customBalance) · 数值"]);
    assert.deepEqual(prismBuilderNumericFieldSelectOptions(state, "customBalance")[0], ["customBalance", "自定义余额 (customBalance) · 数值"]);
    assert.equal(prismBuilderFieldOption(state, " customBalance ").field, "customBalance");
  });

  it("prefers live field catalogs while retaining a selected missing field", () => {
    const state = emptyState();
    state.fieldOptions = [option("mood", "enum", "情绪")];
    state.numericFieldOptions = [option("amount", "number", "金额")];

    assert.strictEqual(prismBuilderConditionFieldOptions(state), state.fieldOptions);
    assert.deepEqual(prismBuilderFieldSelectOptions(state), [["mood", "情绪 (mood) · 枚举"]]);
    assert.deepEqual(prismBuilderFieldSelectOptions(state, "custom"), [
      ["custom", "custom · 文本"],
      ["mood", "情绪 (mood) · 枚举"]
    ]);
    assert.deepEqual(prismBuilderNumericFieldSelectOptions(state), [["amount", "金额 (amount) · 数值"]]);
  });

  it("derives default fields without changing catalog state", () => {
    const empty = emptyState();
    assert.equal(prismBuilderDefaultNumericField(empty), "amount");
    assert.equal(prismBuilderDefaultFilterField(empty), "amount");

    const numericOnly = emptyState();
    numericOnly.numericFieldOptions = [option("duration", "number", "时长")];
    assert.equal(prismBuilderDefaultNumericField(numericOnly), "duration");
    assert.equal(prismBuilderDefaultFilterField(numericOnly), "duration");

    const withFields = emptyState();
    withFields.fieldOptions = [option("occurredAt", "date", "发生日期")];
    withFields.numericFieldOptions = [option("duration", "number", "时长")];
    assert.equal(prismBuilderDefaultFilterField(withFields), "occurredAt");
  });

  it("keeps visual-specific sort choices stable", () => {
    assert.deepEqual(prismBuilderSortSelectOptions("list"), [["recent", "最近时间"], ["value", "数值"], ["label", "标题"]]);
    assert.deepEqual(prismBuilderSortSelectOptions("timeline"), [["recent", "最近时间"], ["value", "数值"], ["label", "标题"]]);
    assert.deepEqual(prismBuilderSortSelectOptions("heatmap"), [["day", "日期"], ["value", "数值"]]);
    assert.deepEqual(prismBuilderSortSelectOptions("line"), [["day", "日期"], ["value", "数值"]]);
    assert.deepEqual(prismBuilderSortSelectOptions("rank"), [["value", "数值"], ["count", "数量"], ["label", "名称"]]);
    assert.deepEqual(prismBuilderSortSelectOptions(), [["value", "数值"], ["count", "数量"], ["label", "名称"]]);
  });

  it("keeps fallback and option-label implementation outside Modal", () => {
    const modal = readFileSync("src/plugin/prism-builder-modal.ts", "utf8");
    const options = readFileSync("src/plugin/prism-builder-catalog-options.ts", "utf8");

    assert.match(modal, /prismBuilderConditionFieldOptions\(this\.catalogState\)/);
    assert.match(modal, /prismBuilderFieldSelectOptions\(this\.catalogState, condition\.field\)/);
    assert.match(modal, /prismBuilderNumericFieldSelectOptions\(this\.catalogState, this\.params\.valueField\)/);
    assert.match(modal, /prismBuilderSortSelectOptions\(this\.params\.visual\)/);
    assert.doesNotMatch(modal, /fallbackPrismFieldCatalog|fallbackPrismNumericFieldCatalog|ensurePrismFieldOption|fieldKindLabel/);
    assert.match(options, /fallbackPrismFieldCatalog/);
    assert.match(options, /fallbackPrismNumericFieldCatalog/);
    assert.match(options, /ensurePrismFieldOption/);
    assert.match(options, /fieldKindLabel/);
  });
});

function emptyState(): PrismBuilderFieldCatalogOptionState {
  return {
    fieldOptions: [],
    numericFieldOptions: [],
    projectionFieldMetadata: {}
  };
}

function option(field: string, kind: PrismFieldCatalogOption["kind"], label: string): PrismFieldCatalogOption {
  return ensurePrismFieldOption([], field, {
    [field]: {
      field,
      kind,
      label
    }
  })[0];
}
