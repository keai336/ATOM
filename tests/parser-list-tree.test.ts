import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { extractMarkdownListTree, extractMarkdownListTreeFromMetadata, flattenListTree } from "../src/parser/list-tree";
import type { MarkdownListNode } from "../src/parser/types";
import type { MarkdownMetadataSnapshot } from "../src/types";

describe("parser list tree helpers", () => {
  it("builds the indentation tree from plain markdown without changing block ids", () => {
    const roots = extractMarkdownListTree([
      "- Parent ^p1",
      "  - Child",
      "\t- Tab child",
      "- Sibling",
      "+ ignored"
    ].join("\n"), 10);

    assert.deepEqual(simplify(roots), [
      {
        line: 10,
        indent: 0,
        rawText: "Parent ^p1",
        text: "Parent",
        blockId: "p1",
        children: [{
          line: 11,
          indent: 2,
          rawText: "Child",
          text: "Child",
          blockId: undefined,
          children: [{
            line: 12,
            indent: 4,
            rawText: "Tab child",
            text: "Tab child",
            blockId: undefined,
            children: []
          }]
        }]
      },
      {
        line: 13,
        indent: 0,
        rawText: "Sibling",
        text: "Sibling",
        blockId: undefined,
        children: []
      }
    ]);

    assert.equal(roots[0].children[0].parent, roots[0]);
    assert.deepEqual(flattenListTree(roots).map((node) => node.text), ["Parent", "Child", "Tab child", "Sibling"]);
  });

  it("builds the metadata tree by parent line while skipping ignored sections", () => {
    const content = [
      "```",
      "- ignored",
      "```",
      "- Parent ^raw",
      "  - Child",
      "  - Explicit child ^inline",
      "- Orphan"
    ].join("\n");
    const metadata: MarkdownMetadataSnapshot = {
      sections: [{
        type: "code",
        position: { start: { line: 0 }, end: { line: 2 } }
      }],
      listItems: [
        item(1, -1, "^ignored"),
        item(3, -1, "^from-meta"),
        item(4, 3),
        item(5, 3, "explicit-id"),
        item(6, 1)
      ]
    };

    const roots = extractMarkdownListTreeFromMetadata(content, metadata);

    assert.deepEqual(simplify(roots), [
      {
        line: 4,
        indent: 0,
        rawText: "Parent ^raw",
        text: "Parent",
        blockId: "from-meta",
        children: [
          {
            line: 5,
            indent: 2,
            rawText: "Child",
            text: "Child",
            blockId: undefined,
            children: []
          },
          {
            line: 6,
            indent: 2,
            rawText: "Explicit child ^inline",
            text: "Explicit child",
            blockId: "explicit-id",
            children: []
          }
        ]
      },
      {
        line: 7,
        indent: 0,
        rawText: "Orphan",
        text: "Orphan",
        blockId: undefined,
        children: []
      }
    ]);

    assert.equal(roots[0].children[0].parent, roots[0]);
    assert.equal(roots[1].parent, undefined);
  });
});

function item(line: number, parent: number, id?: string) {
  return {
    id,
    parent,
    position: { start: { line }, end: { line } }
  };
}

function simplify(nodes: MarkdownListNode[]): unknown[] {
  return nodes.map((node) => ({
    line: node.line,
    indent: node.indent,
    rawText: node.rawText,
    text: node.text,
    blockId: node.blockId,
    children: simplify(node.children)
  }));
}
