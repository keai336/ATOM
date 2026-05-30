import type { MarkdownListNode } from "./types";

export interface ParsedMarkdownListLine {
  indent: number;
  rawText: string;
  text: string;
  blockId?: string;
}

export interface OrderedMarkdownListNode {
  zeroLine: number;
  parent: number;
  node: MarkdownListNode;
}

const LIST_ITEM_PATTERN = /^(\s*)[-*]\s+(.*)$/;
const BLOCK_ID_PATTERN = /\s\^([A-Za-z0-9_-]+)\s*$/;

export function parseMarkdownListLine(rawLine: string, blockIdHint?: string): ParsedMarkdownListLine | undefined {
  const match = rawLine.match(LIST_ITEM_PATTERN);
  if (!match) return undefined;
  const indent = match[1].replace(/\t/g, "    ").length;
  const rawText = match[2].trim();
  const blockId = normalizeBlockId(blockIdHint) ?? rawText.match(BLOCK_ID_PATTERN)?.[1];
  return {
    indent,
    rawText,
    text: blockId ? rawText.replace(BLOCK_ID_PATTERN, "").trim() : rawText,
    blockId
  };
}

export function markdownListNode(line: number, parsed: ParsedMarkdownListLine): MarkdownListNode {
  return {
    line,
    indent: parsed.indent,
    rawText: parsed.rawText,
    text: parsed.text,
    blockId: parsed.blockId,
    children: []
  };
}

export function appendListNodeByIndent(roots: MarkdownListNode[], stack: MarkdownListNode[], node: MarkdownListNode): void {
  while (stack.length && stack[stack.length - 1].indent >= node.indent) stack.pop();
  const parent = stack[stack.length - 1];
  if (parent) {
    node.parent = parent;
    parent.children.push(node);
  } else {
    roots.push(node);
  }
  stack.push(node);
}

export function attachListNodesByMetadataParent(ordered: OrderedMarkdownListNode[]): MarkdownListNode[] {
  const nodesByZeroLine = new Map<number, MarkdownListNode>();
  for (const item of ordered) nodesByZeroLine.set(item.zeroLine, item.node);
  const roots: MarkdownListNode[] = [];
  for (const item of ordered) {
    const parent = item.parent >= 0 ? nodesByZeroLine.get(item.parent) : undefined;
    if (parent) {
      item.node.parent = parent;
      parent.children.push(item.node);
    } else {
      roots.push(item.node);
    }
  }
  return roots;
}

function normalizeBlockId(id?: string): string | undefined {
  const clean = id?.replace(/^\^/, "").trim();
  return clean || undefined;
}
