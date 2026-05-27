import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizePrismFacetStoredValue,
  parsePrismLinkTokenText,
  parsePrismTagTokenText,
  prismFacetTokenLabel,
  splitPrismFacetValues
} from "../src/prism/prism-token-input";

describe("Prism token input helpers", () => {
  it("parses Obsidian-like tag tokens with include and exclude semantics", () => {
    assert.deepEqual(parsePrismTagTokenText("#餐饮 #会议 !#转账 -#测试"), [
      { value: "餐饮", mode: undefined },
      { value: "会议", mode: undefined },
      { value: "转账", mode: "exclude" },
      { value: "测试", mode: "exclude" }
    ]);
  });

  it("parses wiki link tokens and stores stable targets without aliases", () => {
    assert.deepEqual(parsePrismLinkTokenText("[[中国银行]] ![[04 项目/FSWB|FSWB]] 现金"), [
      { value: "中国银行", mode: undefined },
      { value: "04 项目/FSWB", mode: "exclude" },
      { value: "现金", mode: undefined }
    ]);
    assert.equal(normalizePrismFacetStoredValue("[[04 项目/FSWB|FSWB]]"), "04 项目/FSWB");
    assert.equal(prismFacetTokenLabel("中国银行", "link"), "[[中国银行]]");
  });

  it("keeps persisted comma values compatible with older Prism blocks", () => {
    assert.deepEqual(splitPrismFacetValues("餐饮, 会议，转账|贷款"), ["餐饮", "会议", "转账", "贷款"]);
  });
});
