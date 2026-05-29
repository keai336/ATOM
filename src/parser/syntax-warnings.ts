import type { MarkdownFileSnapshot } from "../types";
import { parseFrontmatter } from "./frontmatter";
import { extractMarkdownListTree, extractMarkdownListTreeFromMetadata, flattenListTree } from "./list-tree";
import { hasJournalTag, stripTaskMarker } from "./markdown-text";
import type { MarkdownListNode } from "./types";
import {
  hasInlineCurrencyAmount,
  isProtocolOnlyLine,
  isValueLine,
  looksLikeMalformedValueLine
} from "./value-lines";

export function collectMarkdownSyntaxWarnings(snapshot: MarkdownFileSnapshot): string[] {
  const parsedContent = parseFrontmatter(snapshot.content);
  const roots = snapshot.markdownMetadata
    ? extractMarkdownListTreeFromMetadata(snapshot.content, snapshot.markdownMetadata)
    : extractMarkdownListTree(parsedContent.body, parsedContent.bodyStartLine ?? 1);
  const warnings: string[] = [];

  for (const node of flattenListTree(roots)) {
    const bodyText = stripTaskMarker(node.text);
    if (!bodyText || isValueLine(bodyText) || isProtocolOnlyLine(bodyText)) continue;

    const valueChildren = node.children.filter((child) => isValueLine(stripTaskMarker(child.text)));
    const protocolChildren = node.children.filter((child) => isProtocolOnlyLine(stripTaskMarker(child.text)));
    const nonProtocolChildren = node.children.filter((child) => !isProtocolOnlyLine(stripTaskMarker(child.text)));
    const hasBillSignal = hasJournalTag(bodyText)
      || ancestorHasJournalTag(node)
      || /\bBILL\s*:/i.test(bodyText)
      || protocolChildren.some((child) => /\bBILL\s*:/i.test(stripTaskMarker(child.text)));
    const hasInlineMoneySignal = hasInlineCurrencyAmount(bodyText);

    if (hasBillSignal && !valueChildren.length && !hasInlineMoneySignal) {
      warnings.push(parserWarning(snapshot.path, node.line, "bill-missing-amount", "账单缺金额；金额写纯数字子行，日期写 BILL。"));
      continue;
    }

    if (hasBillSignal && valueChildren.length > 1) {
      warnings.push(parserWarning(snapshot.path, node.line, "bill-multiple-value-lines", "账单有多个数值子行；只消费第一条。"));
    }

    if (!hasBillSignal && valueChildren.length > 1) {
      warnings.push(parserWarning(snapshot.path, node.line, "event-multiple-value-lines", "事件有多个数值子行；专注/心情合并为 `30, 5`。"));
    }

    const malformedNumericChildren = nonProtocolChildren
      .map((child) => stripTaskMarker(child.text))
      .filter((text) => text && !isValueLine(text) && looksLikeMalformedValueLine(text));
    if (malformedNumericChildren.length) {
      const kind = hasBillSignal ? "bill-malformed-value-line" : "event-malformed-value-line";
      warnings.push(parserWarning(snapshot.path, node.line, kind, `疑似数值子行无法解析：${malformedNumericChildren.slice(0, 2).join(" / ")}。`));
    }
  }

  return [...new Set(warnings)];
}

function parserWarning(path: string, line: number | undefined, code: string, message: string): string {
  return `parser:${code}:${path}${line ? `:${line}` : ""}: ${message}`;
}

function ancestorHasJournalTag(node: MarkdownListNode): boolean {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) return false;
    if (hasJournalTag(parent.text)) return true;
    parent = parent.parent;
  }
  return false;
}

function hasDirectValueChild(node: { children?: Array<{ text: string }> }): boolean {
  return (node.children ?? []).some((child) => isValueLine(child.text));
}
