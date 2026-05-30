import { objectLinkParts, semanticText, type ParserLinkPart } from "./display-links";
import { hasJournalTag, stripTaskMarker } from "./markdown-text";
import type { MarkdownListNode } from "./types";
import { isValueLine } from "./value-lines";

export function ancestorHasJournalTag(node: MarkdownListNode): boolean {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) return false;
    if (hasJournalTag(parent.text)) return true;
    parent = parent.parent;
  }
  return false;
}

export function inheritedTagText(node: MarkdownListNode, text: string): string {
  const parts = [stripTaskMarker(text)];
  let parent = node.parent;
  while (parent) {
    if (!hasJournalTag(parent.text) || !hasDirectValueChild(parent)) parts.push(stripTaskMarker(parent.text));
    parent = parent.parent;
  }
  return parts.join(" ");
}

export function hasDirectValueChild(node: Pick<MarkdownListNode, "children">): boolean {
  return node.children.some((child) => isValueLine(child.text));
}

export function hasCompleteEventChild(node: Pick<MarkdownListNode, "children">): boolean {
  return node.children.some((child) => !isValueLine(child.text) && hasDirectValueChild(child) && !hasJournalTag(child.text));
}

export function isSuppressedDetailEvent(node: MarkdownListNode): boolean {
  const parent = node.parent;
  return !!parent && semanticText(parent.text).length > 0 && !hasCompleteEventChild(parent);
}

export function nearestAncestorLinks(node: MarkdownListNode): ParserLinkPart[] {
  let parent = node.parent;
  while (parent) {
    const links = objectLinkParts(parent.text);
    if (links.length) return links;
    parent = parent.parent;
  }
  return [];
}

export function nearestAncestorBusinessDescription(node: MarkdownListNode): string {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) break;
    const description = semanticText(parent.text);
    if (description) return description;
    parent = parent.parent;
  }
  return "";
}

export function nearestPlainAncestorDescription(node: MarkdownListNode): string {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) break;
    if (objectLinkParts(parent.text).length > 0) return "";
    const nonValueChildren = parent.children.filter((child) => !isValueLine(stripTaskMarker(child.text)));
    if (nonValueChildren.length > 0 && !nonValueChildren.some((child) => hasDirectValueChild(child))) return "";
    const description = semanticText(parent.text);
    if (description) return description;
    parent = parent.parent;
  }
  return "";
}
