import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  hasInlineCurrencyAmount,
  hasNonZeroVector,
  isProtocolOnlyLine,
  isValueLine,
  looksLikeMalformedValueLine,
  parseBillValue,
  parseEventValue,
  stripProtocolText
} from "../src/parser/value-lines";
import { stripProtocolText as stripProtocolTextFromParser } from "../src/parser/markdown-parser";

describe("parser value lines", () => {
  it("keeps value-line classification strict and protocol-aware", () => {
    assert.equal(isValueLine("-20"), true);
    assert.equal(isValueLine("30, 5"), true);
    assert.equal(isValueLine("30 5"), true);
    assert.equal(isValueLine("[[钱包A]] -20"), false);
    assert.equal(isValueLine("-20 #记账"), false);
    assert.equal(isValueLine("BILL:2026-05-30"), false);
  });

  it("classifies protocol-only lines without treating them as value rows", () => {
    assert.equal(isProtocolOnlyLine("BILL:2026-05-30"), true);
    assert.equal(isProtocolOnlyLine("LIFE:30@@"), true);
    assert.equal(isProtocolOnlyLine("SOURCE:[[票据]]"), true);
    assert.equal(isProtocolOnlyLine("20260530@-20#20260531@-10"), true);
    assert.equal(isProtocolOnlyLine("REPAY:loan-a"), true);
    assert.equal(isProtocolOnlyLine("[[钱包A]] 午餐"), false);
  });

  it("parses bill values from child rows, inline currency, and BILL directives", () => {
    assert.deepEqual(parseBillValue("[[钱包A]] 午餐 #记账 BILL:2026-05-30", "-20"), {
      amount: -20,
      billDate: "2026-05-30"
    });
    assert.deepEqual(parseBillValue("[[钱包A]] 午餐 -20 元 #记账"), {
      amount: -20,
      billDate: null
    });
  });

  it("parses event vectors and defaulted empty values", () => {
    assert.deepEqual(parseEventValue(), { money: 0, time: 0, emotion: 0, valueDefaulted: true });
    assert.deepEqual(parseEventValue("30"), { money: 0, time: 30, emotion: 0, valueDefaulted: false });
    assert.deepEqual(parseEventValue("30, 5"), { money: 0, time: 30, emotion: 5, valueDefaulted: false });
  });

  it("detects non-zero vectors and malformed numeric hints", () => {
    assert.equal(hasNonZeroVector({ amount: 0, money: 0, time: 0, emotion: 0 }), false);
    assert.equal(hasNonZeroVector({ amount: null, money: 0, time: 30, emotion: 0 }), true);
    assert.equal(looksLikeMalformedValueLine("心情: 5"), true);
    assert.equal(looksLikeMalformedValueLine("[[钱包A]] 午餐"), false);
  });

  it("keeps protocol stripping and markdown-parser re-export behavior stable", () => {
    const text = "BILL:2026-05-30 LIFE:30@@ MULTI:x SOURCE:[[票据]] keep";

    assert.equal(stripProtocolText(text), "keep");
    assert.equal(stripProtocolTextFromParser(text), stripProtocolText(text));
    assert.equal(hasInlineCurrencyAmount("[[钱包A]] 午餐 -20 元 #记账"), true);
    assert.equal(hasInlineCurrencyAmount("[[钱包A]] 午餐 -20 #记账"), false);
  });
});
