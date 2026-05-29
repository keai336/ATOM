import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cleanSourceText,
  displaySourceText,
  extractLinks,
  extractTags,
  objectLinkParts,
  partsToText,
  semanticText,
  sourceFileDisplayRaw,
  sourceFileLabel,
  toDisplayParts
} from "../src/parser/display-links";
import { MarkdownParserRuntime, snapshotFromMarkdown } from "../src/parser/markdown-parser";

describe("parser display and link helpers", () => {
  it("derives source file labels and display links from snapshots", () => {
    const snapshot = snapshotFromMarkdown("Journal/2026-05-30.md", "- item");

    assert.equal(sourceFileLabel(snapshot), "2026-05-30");
    assert.equal(sourceFileDisplayRaw(snapshot), "[[Journal/2026-05-30|2026-05-30]]");
    assert.equal(sourceFileLabel({ ...snapshot, basename: "" }), "2026-05-30");
  });

  it("keeps source protocol links out of object link inheritance", () => {
    assert.deepEqual(objectLinkParts("[[钱包A]] SOURCE:[[票据A]] with receipt context [[项目A|项目]]"), [
      { target: "钱包A", alias: undefined, text: "钱包A" },
      { target: "项目A", alias: "项目", text: "项目" }
    ]);
  });

  it("preserves link roles, source links, and inherited wallet fallback", () => {
    const links = extractLinks("atom:x", "daily.md", "[[钱包A]] 午餐 SOURCE:[[票据A]] with receipt context [[项目A]]", "bill");

    assert.deepEqual(links.map((link) => [link.targetName, link.role, link.position]), [
      ["钱包A", "wallet", 0],
      ["票据A", "source", 1],
      ["项目A", "object", 2]
    ]);

    const inheritedLinks = extractLinks("atom:y", "daily.md", "午餐 #记账", "bill", [
      { target: "钱包A", text: "钱包A" }
    ]);
    assert.deepEqual(inheritedLinks.map((link) => [link.targetName, link.role, link.position]), [
      ["钱包A", "wallet", 0]
    ]);
  });

  it("keeps display text, clean text, and tags protocol-aware", () => {
    const billText = "[[钱包A]] 午餐 SOURCE:[[票据A]] [[项目A]] #记账 BILL:2026-05-30";
    const billDisplay = displaySourceText(billText, "bill", {}, []);

    assert.equal(partsToText(toDisplayParts(billDisplay)), "午餐 项目A");
    assert.equal(cleanSourceText(billText, "bill", {}), "午餐");
    assert.equal(semanticText(billText), "午餐");
    assert.deepEqual(extractTags("atom:x", "daily.md", billText).map((tag) => tag.tag), ["记账"]);

    const eventDisplay = displaySourceText("复盘", "event", {}, [{ target: "项目A", text: "项目 A" }]);
    assert.equal(partsToText(toDisplayParts(eventDisplay)), "复盘 项目 A");
  });

  it("keeps markdown parser output stable for display/link extraction", async () => {
    const result = await new MarkdownParserRuntime().parse(snapshotFromMarkdown(
      "Journal/2026-05-30.md",
      "- [[钱包A]] 午餐 SOURCE:[[票据A]] with receipt context [[项目A]] #记账 BILL:2026-05-30\n  - -20"
    ));

    assert.equal(result.atoms.length, 1);
    assert.equal(result.atoms[0].atomType, "bill");
    assert.equal(result.atoms[0].displayText, "午餐 with receipt context 项目A");
    assert.equal(result.atoms[0].cleanText, "午餐 with receipt context");
    assert.deepEqual(result.links.map((link) => [link.targetName, link.role, link.position]), [
      ["钱包A", "wallet", 0],
      ["票据A", "source", 1],
      ["项目A", "object", 2]
    ]);
    assert.deepEqual(result.tags.map((tag) => tag.tag), ["记账"]);
  });
});
