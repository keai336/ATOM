import type { MarkdownListNode } from "./types";
import type { MarkdownMetadataSnapshot } from "../types";
import {
  appendListNodeByIndent,
  attachListNodesByMetadataParent,
  markdownListNode,
  parseMarkdownListLine,
  type OrderedMarkdownListNode
} from "./list-tree-builder";

export function extractMarkdownListTree(content: string, startLine = 1): MarkdownListNode[] {
  const roots: MarkdownListNode[] = [];
  const stack: MarkdownListNode[] = [];
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const parsed = parseMarkdownListLine(lines[index]);
    if (!parsed) continue;
    appendListNodeByIndent(roots, stack, markdownListNode(startLine + index, parsed));
  }
  return roots;
}

export function extractMarkdownListTreeFromMetadata(content: string, metadata: MarkdownMetadataSnapshot): MarkdownListNode[] {
  const listItems = metadata.listItems ?? [];
  if (listItems.length === 0) return [];
  const ignoredRanges = (metadata.sections ?? [])
    .filter((section) => IGNORED_SECTION_TYPES.has(section.type))
    .map((section) => ({
      start: section.position.start.line,
      end: section.position.end.line
    }));
  const lines = content.split(/\r?\n/);
  const ordered: OrderedMarkdownListNode[] = [];
  for (const item of [...listItems].sort((a, b) => a.position.start.line - b.position.start.line)) {
    const zeroLine = item.position.start.line;
    if (isInIgnoredRange(zeroLine, ignoredRanges)) continue;
    const parsed = parseMarkdownListLine(lines[zeroLine] ?? "", item.id);
    if (!parsed) continue;
    const node = markdownListNode(zeroLine + 1, parsed);
    ordered.push({ zeroLine, parent: item.parent, node });
  }
  return attachListNodesByMetadataParent(ordered);
}

export function flattenListTree(nodes: MarkdownListNode[]): MarkdownListNode[] {
  const result: MarkdownListNode[] = [];
  const visit = (node: MarkdownListNode) => {
    result.push(node);
    for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return result;
}

const IGNORED_SECTION_TYPES = new Set(["code", "yaml", "html"]);

function isInIgnoredRange(line: number, ranges: Array<{ start: number; end: number }>): boolean {
  return ranges.some((range) => line >= range.start && line <= range.end);
}
