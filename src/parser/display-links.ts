import type { AtomLinkRecord, AtomTagRecord, DisplayPart, MarkdownFileSnapshot } from "../types";
import { inlineTagNames, normalizeText, stripTags, stripTaskMarker } from "./markdown-text";
import { stripProtocolText } from "./value-lines";

export interface ParserLinkPart {
  target: string;
  alias?: string;
  text: string;
}

export function cleanSourceText(text: string, atomType: string, node: { parent?: { text: string; parent?: unknown } }): string {
  const withoutTags = stripTags(stripProtocolText(stripTaskMarker(text)));
  const withoutLinks = atomType === "bill"
    ? removeWalletAndSourceLinks(withoutTags).replace(/\[\[[^\]]+\]\]/g, "")
    : withoutTags.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, "");
  const parent = node.parent;
  const parentLinks = parent ? linkParts(parent.text) : [];
  if (atomType === "event" && parent && !parentLinks.length && isLinkOnly(text)) {
    return normalizeText(`${stripTags(parent.text)} ${linkParts(text).map((link) => link.text).join(" ")}`);
  }
  return normalizeText(withoutLinks);
}

function sourceFileTarget(snapshot: MarkdownFileSnapshot): string {
  return String(snapshot.path || "").replace(/\.md$/i, "");
}

export function sourceFileLabel(snapshot: MarkdownFileSnapshot): string {
  return snapshot.basename || sourceFileTarget(snapshot).split(/[\\/]/).pop() || "";
}

export function sourceFileDisplayRaw(snapshot: MarkdownFileSnapshot): string {
  const target = sourceFileTarget(snapshot);
  const label = sourceFileLabel(snapshot);
  return target ? `[[${target}|${label}]]` : label;
}

export function displaySourceText(
  text: string,
  atomType: string,
  node: { parent?: { text: string; parent?: unknown } },
  inheritedLinks: ParserLinkPart[]
): string {
  const withoutTags = stripTags(stripProtocolText(stripTaskMarker(text)));
  if (atomType === "bill") return removeWalletAndSourceLinks(withoutTags);
  if (inheritedLinks.length && !linkParts(withoutTags).length) {
    return normalizeText(`${withoutTags} ${inheritedLinks.map((link) => `[[${link.target}|${link.text}]]`).join(" ")}`);
  }
  const parent = node.parent;
  if (parent && !linkParts(parent.text).length && isLinkOnly(text)) {
    return normalizeText(`${stripTags(parent.text)} ${text}`);
  }
  return withoutTags;
}

function removeWalletAndSourceLinks(text: string): string {
  let position = 0;
  return text.replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (match) => {
      position += 1;
      return position === 1 ? "" : match;
    });
}

export function objectLinkParts(text: string): ParserLinkPart[] {
  const links: ParserLinkPart[] = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 16), match.index).toUpperCase();
    if (before.includes("SOURCE:")) continue;
    const target = match[1].trim();
    const alias = match[2]?.trim();
    links.push({ target, alias, text: alias ?? target.split(/[\\/]/).pop() ?? target });
  }
  return links;
}

export function isLinkOnly(text: string): boolean {
  const normalized = stripTaskMarker(text);
  return normalizeText(stripTags(normalized).replace(/\[\[[^\]]+\]\]/g, "")).length === 0 && linkParts(normalized).length > 0;
}

export function semanticText(text: string): string {
  return normalizeText(stripTags(stripProtocolText(stripTaskMarker(text))).replace(/\[\[[^\]]+\]\]/g, ""));
}

export function linkParts(text: string): ParserLinkPart[] {
  const links: ParserLinkPart[] = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const target = match[1].trim();
    const alias = match[2]?.trim();
    links.push({ target, alias, text: alias ?? target.split("/").pop() ?? target });
  }
  return links;
}

export function toDisplayParts(text: string): DisplayPart[] {
  const parts: DisplayPart[] = [];
  const linkRegex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const textPart = text.slice(lastIndex, match.index);
      if (textPart.trim().length > 0) parts.push({ type: "text", text: textPart });
    }
    const target = match[1].trim();
    const alias = match[2]?.trim();
    parts.push({ type: "link", target, alias, text: alias ?? target });
    lastIndex = linkRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    const textPart = text.slice(lastIndex);
    if (textPart.trim().length > 0) parts.push({ type: "text", text: textPart });
  }
  return parts.length ? parts : [{ type: "text", text }];
}

export function partsToText(parts: DisplayPart[]): string {
  return parts.map((part) => part.type === "link" ? ` ${part.text} ` : part.text).join("").replace(/\s+/g, " ").trim();
}

export function extractLinks(
  atomId: string,
  sourcePath: string,
  text: string,
  atomType: string,
  inheritedLinks: ParserLinkPart[] = []
): AtomLinkRecord[] {
  const links: AtomLinkRecord[] = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match: RegExpExecArray | null;
  let position = 0;
  while ((match = regex.exec(text)) !== null) {
    const targetName = match[1].trim();
    const alias = match[2]?.trim();
    const before = text.slice(Math.max(0, match.index - 16), match.index).toUpperCase();
    const role: AtomLinkRecord["role"] = before.includes("SOURCE:") ? "source" : atomType === "bill" && position === 0 ? "wallet" : "object";
    links.push({
      id: `${atomId}:link:${position}`,
      atomId,
      sourcePath,
      targetPath: `${targetName}.md`,
      targetName,
      alias,
      role,
      position
    });
    position += 1;
  }
  const hasOwnLinks = links.length > 0;
  for (const inherited of inheritedLinks) {
    if (links.some((link) => link.targetName === inherited.target)) continue;
    links.push({
      id: `${atomId}:link:${position}`,
      atomId,
      sourcePath,
      targetPath: `${inherited.target}.md`,
      targetName: inherited.target,
      alias: inherited.alias,
      role: atomType === "bill" && !hasOwnLinks && position === 0 ? "wallet" : "object",
      position
    });
    position += 1;
  }
  return links;
}

export function extractTags(atomId: string, sourcePath: string, text: string): AtomTagRecord[] {
  const tags: AtomTagRecord[] = [];
  let position = 0;
  for (const tag of inlineTagNames(text)) {
    tags.push({
      id: `${atomId}:tag:${position}`,
      atomId,
      sourcePath,
      tag,
      role: "content"
    });
    position += 1;
  }
  return tags;
}
