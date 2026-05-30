import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ancestorHasJournalTag,
  hasCompleteEventChild,
  hasDirectValueChild,
  inheritedTagText,
  isSuppressedDetailEvent,
  nearestAncestorBusinessDescription,
  nearestAncestorLinks,
  nearestPlainAncestorDescription
} from "../src/parser/list-context";
import type { MarkdownListNode } from "../src/parser/types";

describe("parser list context helpers", () => {
  it("detects inherited journal signal only before direct value child boundaries", () => {
    const parent = node("[[钱包A]] 午餐 #记账");
    const child = node("明细 #餐饮", parent);
    assert.equal(ancestorHasJournalTag(child), true);

    const billParent = node("[[钱包A]] 午餐 #记账");
    node("-20", billParent);
    const sibling = node("补充说明 #餐饮", billParent);
    assert.equal(ancestorHasJournalTag(sibling), false);
    assert.equal(hasDirectValueChild(billParent), true);
  });

  it("builds inherited tag text while avoiding completed bill parent tags", () => {
    const project = node("项目复盘 #项目");
    const note = node("推进事项 #会议", project);
    assert.equal(inheritedTagText(note, note.text), "推进事项 #会议 项目复盘 #项目");

    const billParent = node("[[钱包A]] 午餐 #记账 #餐饮");
    node("-20", billParent);
    const child = node("补充 #发票", billParent);
    assert.equal(inheritedTagText(child, child.text), "补充 #发票");
  });

  it("finds nearest ancestor object links without inheriting source protocol links", () => {
    const root = node("[[项目A]] SOURCE:[[票据A]]");
    const middle = node("阶段说明", root);
    const child = node("具体事项", middle);

    assert.deepEqual(nearestAncestorLinks(child), [
      { target: "项目A", alias: undefined, text: "项目A" }
    ]);
  });

  it("keeps event child and description suppression semantics stable", () => {
    const parent = node("复盘");
    const detail = node("细节一", parent);
    assert.equal(isSuppressedDetailEvent(detail), true);

    const completeChild = node("完成事项", parent);
    node("30, 5", completeChild);
    assert.equal(hasCompleteEventChild(parent), true);
    assert.equal(isSuppressedDetailEvent(detail), false);
  });

  it("derives business and plain ancestor descriptions conservatively", () => {
    const plainParent = node("项目推进");
    const child = node("细节", plainParent);
    assert.equal(nearestAncestorBusinessDescription(child), "项目推进");
    assert.equal(nearestPlainAncestorDescription(child), "");
    node("30", child);
    assert.equal(nearestPlainAncestorDescription(child), "项目推进");

    const linkedParent = node("[[项目A]] 项目推进");
    const linkedChild = node("细节", linkedParent);
    assert.equal(nearestAncestorBusinessDescription(linkedChild), "项目推进");
    assert.equal(nearestPlainAncestorDescription(linkedChild), "");
  });
});

function node(text: string, parent?: MarkdownListNode): MarkdownListNode {
  const current: MarkdownListNode = {
    line: parent ? parent.children.length + 2 : 1,
    indent: parent ? parent.indent + 2 : 0,
    rawText: text,
    text,
    parent,
    children: []
  };
  parent?.children.push(current);
  return current;
}
