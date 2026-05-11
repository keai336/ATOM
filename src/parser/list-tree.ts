import type { MarkdownListNode } from "./types";

export function extractMarkdownListTree(content: string): MarkdownListNode[] {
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
      line: index + 1,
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

export function flattenListTree(nodes: MarkdownListNode[]): MarkdownListNode[] {
  const result: MarkdownListNode[] = [];
  const visit = (node: MarkdownListNode) => {
    result.push(node);
    for (const child of node.children) visit(child);
  };
  for (const node of nodes) visit(node);
  return result;
}

