import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  collectPrismFieldCatalog,
  ensurePrismFieldOption,
  fieldSourceLabel,
  getPrismFieldMetadata,
  normalizePrismOperatorForField,
  prismFieldMetadataFromProjectionFields,
  prismFieldDisplayLabel,
  prismFieldMetadataLabel,
  prismFieldOwnershipLabel,
  prismFilterInputType,
  prismFilterInputValue,
  prismFilterValueFromInput,
  prismNumericFieldDisplayLabel,
  prismOperatorOptions
} from "../src/prism/prism-field-catalog";
import type { PrismFacetedAtomV1 } from "../src/prism/prism-spec";
import type { PrismProjectionFieldMetadataInput } from "../src/prism/prism-field-catalog";

describe("Prism field catalog", () => {
  it("classifies common fields and keeps date filters type-aware", () => {
    const records = [
      atom({
        value: { amount: -12.5, billDate: "2026-05-01", category: "餐饮" },
        occurredAt: Date.parse("2026-05-01T10:00:00.000Z"),
        atomType: "bill"
      }),
      atom({
        value: { amount: 18, billDate: "2026-05-02", category: "餐饮" },
        occurredAt: Date.parse("2026-05-02T10:00:00.000Z"),
        atomType: "bill"
      })
    ];
    const options = collectPrismFieldCatalog(records);
    assert.deepEqual(options.slice(0, 6).map((option) => option.field), [
      "amount",
      "occurredAt",
      "billDate",
      "atomType",
      "sourcePath",
      "displayText"
    ]);
    const occurredAt = options.find((option) => option.field === "occurredAt");
    const billDate = options.find((option) => option.field === "billDate");
    const amount = options.find((option) => option.field === "amount");
    const atomType = options.find((option) => option.field === "atomType");
    const sourcePath = options.find((option) => option.field === "sourcePath");
    assert.equal(occurredAt?.kind, "date");
    assert.equal(occurredAt?.dateStorage, "timestamp");
    assert.equal(billDate?.kind, "date");
    assert.equal(billDate?.dateStorage, "date-string");
    assert.equal(amount?.kind, "number");
    assert.equal(amount?.source, "atom-value");
    assert.equal(amount?.namespace, "atom.value.bill");
    assert.equal(amount?.ownerApp, "parser");
    assert.equal(amount?.stability, "parser");
    assert.equal(amount?.applicabilityLabel, "适用: 全部样本");
    assert.deepEqual(amount?.applicableAtomTypes, ["bill"]);
    assert.equal(atomType?.kind, "enum");
    assert.equal(atomType?.source, "atom-base");
    assert.equal(atomType?.namespace, "atom.core");
    assert.equal(atomType?.ownerApp, "core");
    assert.equal(sourcePath?.kind, "path");
    assert.equal(sourcePath?.source, "atom-base");
    assert.equal(fieldSourceLabel("projection-payload"), "投影载荷");
    assert.match(prismFieldDisplayLabel(amount!), /amount · 数值 · 原子值 2\/2 · atom\.value\.bill · parser · 适用: 全部样本/);
    assert.match(prismNumericFieldDisplayLabel(amount!), /amount · 数值 · 原子值 2\/2 · atom\.value\.bill · parser/);
    assert.match(prismFieldMetadataLabel(amount!), /金额：数值 · 来源 原子值 · atom\.value\.bill · parser · 声明 bill atom amount · 适用: 全部样本/);
    assert.deepEqual(prismOperatorOptions(occurredAt!).map(([operator]) => operator).includes("contains"), false);
    assert.equal(normalizePrismOperatorForField("contains", occurredAt!), "=");
    assert.equal(prismFilterInputType(occurredAt!), "date");
    assert.equal(prismFilterInputValue(String(Date.parse("2026-05-03T00:00:00.000Z")), occurredAt!), "2026-05-03");
    assert.equal(prismFilterInputValue("2026-05-03", occurredAt!), "2026-05-03");
    assert.equal(prismFilterValueFromInput("2026-05-04", occurredAt!), String(Date.parse("2026-05-04T00:00:00.000Z")));
    assert.equal(prismFilterValueFromInput("2026-05-04", billDate!), "2026-05-04");
  });

  it("marks partial atom-value fields with sample applicability", () => {
    const options = collectPrismFieldCatalog([
      atom({ atomType: "bill", value: { amount: -12.5, category: "餐饮" } }),
      atom({ atomType: "event", value: { time: 2 } })
    ]);

    const category = options.find((option) => option.field === "category");
    assert.equal(category?.source, "atom-value");
    assert.equal(category?.stability, "sample");
    assert.equal(category?.applicabilityLabel, "适用: bill 1/2");
    assert.deepEqual(category?.applicableAtomTypes, ["bill"]);
    assert.match(prismFieldDisplayLabel(category!), /category · 枚举 · 原子值 1\/2 · 样本字段 · 适用: bill 1\/2/);
  });

  it("adds stable registry ownership for projection and app-facing fields", () => {
    const projectionMetadata = prismFieldMetadataFromProjectionFields([
      projectionField("currentBalance", "当前余额", "number", "wallet", "walletSummary"),
      projectionField("expectedEffort", "期望努力值", "number", "project", "projectSummary"),
      projectionField("totalAmount", "合计金额", "number", "project", "projectSummary")
    ]);
    const metadata = getPrismFieldMetadata("currentBalance", projectionMetadata);
    assert.equal(metadata?.source, "projection-payload");
    assert.equal(metadata?.namespace, "wallet.summary");
    assert.equal(metadata?.ownerApp, "wallet");
    assert.equal(metadata?.stability, "projection");
    assert.match(metadata?.description ?? "", /field/i);
    assert.deepEqual(metadata?.applicableObjectTypes, ["wallet"]);
    assert.equal(metadata?.payloadPath, "app.wallet.currentBalance");
    assert.equal(metadata?.legacyFlattened, true);

    const currentBalance = ensurePrismFieldOption([], "currentBalance", projectionMetadata)[0];
    assert.equal(currentBalance.kind, "number");
    assert.equal(currentBalance.source, "projection-payload");
    assert.equal(currentBalance.namespace, "wallet.summary");
    assert.equal(currentBalance.ownerApp, "wallet");
    assert.equal(currentBalance.stability, "projection");
    assert.deepEqual(currentBalance.applicableObjectTypes, ["wallet"]);
    assert.equal(currentBalance.payloadPath, "app.wallet.currentBalance");
    assert.match(prismFieldDisplayLabel(currentBalance), /currentBalance · 数值 · 投影载荷 · wallet\.summary · wallet · 适用: 待采样/);
    assert.match(prismFieldMetadataLabel(currentBalance), /当前余额：数值 · 来源 投影载荷 · wallet\.summary · wallet · 声明 wallet object summary · 载荷 app\.wallet\.currentBalance · 兼容扁平字段/);

    const expectedEffort = ensurePrismFieldOption([], "expectedEffort", projectionMetadata)[0];
    assert.equal(expectedEffort.namespace, "project.summary");
    assert.equal(expectedEffort.ownerApp, "project");
    assert.deepEqual(expectedEffort.applicableObjectTypes, ["project"]);
    assert.equal(getPrismFieldMetadata("budget"), undefined);

    const custom = ensurePrismFieldOption([], "customField")[0];
    assert.equal(custom.stability, "sample");
    assert.equal(prismFieldOwnershipLabel(custom), "样本字段");
  });

  it("builds projection field metadata from app-owned contract inventory without overriding core fields", () => {
    const generated = prismFieldMetadataFromProjectionFields([
      projectionField("amount", "Amount", "number", "mood", "moodSummary"),
      projectionField("moodScore", "Mood score", "number", "mood", "moodSummary")
    ]);

    assert.equal(generated.amount, undefined);
    assert.equal(generated.moodScore?.namespace, "mood.summary");
    assert.equal(generated.moodScore?.ownerApp, "mood");
    assert.equal(generated.moodScore?.source, "projection-payload");
    assert.deepEqual(generated.moodScore?.applicableObjectTypes, ["mood"]);
  });

  it("marks registered fields as mixed when samples prove a different source", () => {
    const projectionMetadata = prismFieldMetadataFromProjectionFields([
      projectionField("totalAmount", "合计金额", "number", "project", "projectSummary")
    ]);
    const options = collectPrismFieldCatalog([
      atom({ atomType: "bill", value: { totalAmount: 42 } })
    ], projectionMetadata);

    const totalAmount = options.find((option) => option.field === "totalAmount");
    assert.equal(totalAmount?.source, "mixed");
    assert.equal(totalAmount?.namespace, "project.summary");
    assert.equal(totalAmount?.ownerApp, "project");
    assert.match(prismFieldDisplayLabel(totalAmount!), /totalAmount · 数值 · 混合来源 1\/1 · project\.summary · project/);
  });
});

function atom(overrides: Partial<PrismFacetedAtomV1>): PrismFacetedAtomV1 {
  return {
    atomId: "atom",
    atomType: "bill",
    sourcePath: "daily.md",
    line: 1,
    occurredAt: Date.parse("2026-05-01T00:00:00.000Z"),
    text: "text",
    cleanText: "text",
    displayText: "text",
    displayParts: [],
    value: {},
    rawText: "text",
    sourceHash: "hash",
    parserVersion: "parser@1",
    facetTags: [],
    facetLinks: [],
    ...overrides
  };
}

function projectionField(
  field: string,
  label: string,
  kind: PrismProjectionFieldMetadataInput["kind"],
  ownerApp: string,
  projectionNamespace: string
): PrismProjectionFieldMetadataInput {
  return {
    field,
    label,
    kind,
    description: `${label} field.`,
    namespace: ownerApp,
    ownerApp,
    projectionNamespace,
    applicabilityScope: `${ownerApp} object summary`,
    applicableObjectTypes: [ownerApp],
    payloadPath: `app.${ownerApp}.${field}`,
    legacyFlattened: true
  };
}
