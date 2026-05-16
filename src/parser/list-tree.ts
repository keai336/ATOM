import type { MarkdownListNode } from "./types";
import type { MarkdownMetadataSnapshot } from "../types";

export function extractMarkdownListTree(content: string, startLine = 1): MarkdownListNode[] {
  const roots: MarkdownListNode[] = [];
  const stack: MarkdownListNode[] = [];
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const match = rawLine.match(/^(\s*)[-*]\s+(.*)$/);
    if (!match) continue;
    const indent = match[1].replace(/\t/g, "    ").length;
    const rawText = match[2].trim();
    const blockMatch = rawText.match(/\s\^([A-Za-z0-9_-]+)\s*$/);
    const node: MarkdownListNode = {
      line: startLine + index,
      indent,
      rawText,
      text: blockMatch ? rawText.replace(/\s\^[A-Za-z0-9_-]+\s*$/, "").trim() : rawText,
      blockId: blockMatch?.[1],
      children: []
    };
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) {
      node.parent = parent;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push(node);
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
  const nodesByZeroLine = new Map<number, MarkdownListNode>();
  const ordered: Array<{ zeroLine: number; parent: number; node: MarkdownListNode }> = [];
  for (const item of [...listItems].sort((a, b) => a.position.start.line - b.position.start.line)) {
    const zeroLine = item.position.start.line;
    if (isInIgnoredRange(zeroLine, ignoredRanges)) continue;
    const rawLine = lines[zeroLine] ?? "";
    const match = rawLine.match(/^(\s*)[-*]\s+(.*)$/);
    if (!match) continue;
    const indent = match[1].replace(/\t/g, "    ").length;
    const rawText = match[2].trim();
    const blockId = normalizeBlockId(item.id) ?? rawText.match(/\s\^([A-Za-z0-9_-]+)\s*$/)?.[1];
    const text = blockId ? rawText.replace(/\s\^[A-Za-z0-9_-]+\s*$/, "").trim() : rawText;
    const node: MarkdownListNode = {
      line: zeroLine + 1,
      indent,
      rawText,
      text,
      blockId,
      children: []
    };
    nodesByZeroLine.set(zeroLine, node);
    ordered.push({ zeroLine, parent: item.parent, node });
  }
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

function normalizeBlockId(id?: string): string | undefined {
  const clean = id?.replace(/^\^/, "").trim();
  return clean || undefined;
}
