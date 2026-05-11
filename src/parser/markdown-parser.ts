import { INDEX_SCHEMA_VERSION, PARSER_VERSION, contractFingerprint } from "../constants";
import type {
  AtomLinkRecord,
  AtomRecord,
  AtomTagRecord,
  DisplayPart,
  FileIndexResult,
  MarkdownFileSnapshot,
  ObjectRecord,
  SourceFileRecord
} from "../types";
import { stableHash, stableHashSync } from "./hash";
import {
  type AtomTypeRegistry,
  createDefaultAtomRegistry,
  createDefaultObjectRegistry,
  frontmatterTags,
  type ObjectTypeRegistry
} from "./registries";
import { extractMarkdownListTree, flattenListTree } from "./list-tree";

export interface MarkdownParserOptions {
  atomRegistry?: AtomTypeRegistry;
  objectRegistry?: ObjectTypeRegistry;
}

export class MarkdownParserRuntime {
  private readonly atomRegistry: AtomTypeRegistry;
  private readonly objectRegistry: ObjectTypeRegistry;

  constructor(options: MarkdownParserOptions = {}) {
    this.atomRegistry = options.atomRegistry ?? createDefaultAtomRegistry();
    this.objectRegistry = options.objectRegistry ?? createDefaultObjectRegistry();
  }

  async parse(snapshot: MarkdownFileSnapshot): Promise<Omit<FileIndexResult, "extensions">> {
    const contentHash = await stableHash(snapshot.content);
    const sourceFile: SourceFileRecord = {
      path: snapshot.path,
      mtime: snapshot.stat.mtime,
      size: snapshot.stat.size,
      contentHash,
      indexedAt: Date.now(),
      parserVersion: PARSER_VERSION,
      contractFingerprint: contractFingerprint(),
      schemaVersion: INDEX_SCHEMA_VERSION,
      status: "indexed"
    };
    const object = this.parseObject(snapshot, contentHash);
    const { atoms, links, tags } = this.parseAtoms(snapshot, contentHash);
    return {
      sourceFile,
      objects: object ? [object] : [],
      atoms,
      links,
      tags
    };
  }

  private parseObject(snapshot: MarkdownFileSnapshot, sourceHash: string): ObjectRecord | null {
    const definition = this.objectRegistry.resolve(snapshot.frontmatter);
    if (!definition) return null;
    const tags = frontmatterTags(snapshot.frontmatter);
    const name = String(snapshot.frontmatter.name ?? snapshot.frontmatter.title ?? snapshot.basename);
    const aliases = arrayFrom(snapshot.frontmatter.aliases);
    return {
      objectId: `${definition.objectType}:${stableHashSync(snapshot.path)}`,
      objectType: definition.objectType,
      supertag: tags.find((tag) => definition.supertags.includes(tag)) ?? definition.supertags[0],
      sourcePath: snapshot.path,
      name,
      aliases,
      props: { ...snapshot.frontmatter, objectProtocolVersion: definition.version },
      createdAt: timestampFrom(snapshot.frontmatter.created),
      updatedAt: timestampFrom(snapshot.frontmatter.updated),
      sourceHash
    };
  }

  private parseAtoms(snapshot: MarkdownFileSnapshot, sourceHash: string): {
    atoms: AtomRecord[];
    links: AtomLinkRecord[];
    tags: AtomTagRecord[];
  } {
    const atoms: AtomRecord[] = [];
    const links: AtomLinkRecord[] = [];
    const tags: AtomTagRecord[] = [];
    const roots = extractMarkdownListTree(snapshot.content);
    for (const node of flattenListTree(roots)) {
      const withoutBlock = node.text;
      if (!withoutBlock) continue;
      if (isValueLine(withoutBlock) || isProtocolOnlyLine(withoutBlock)) continue;
      const valueChild = node.children.find((child) => isValueLine(child.text));
      const protocolText = node.children.filter((child) => isProtocolOnlyLine(child.text)).map((child) => child.text).join(" ");
      const inheritedLinks = nearestAncestorLinks(node);
      const ownLinks = linkParts(withoutBlock);
      const hasJournalSignal = hasJournalTag(withoutBlock) || hasInlineMoney(withoutBlock);
      const hasEventSignal = !!valueChild && !hasJournalSignal;
      const defaultLeafEvent = !hasJournalSignal && !hasEventSignal && ownLinks.length > 0 && node.children.length === 0;
      if (!hasJournalSignal && !hasEventSignal && !defaultLeafEvent) continue;
      const rawForContracts = [withoutBlock, valueChild?.text, protocolText].filter(Boolean).join(" ");
      const atomType = hasJournalSignal ? "bill" : "event";
      const atomId = `atom:${stableHashSync(`${snapshot.path}:${node.blockId ?? node.line}:${withoutBlock}:${PARSER_VERSION}`)}`;
      const displayParts = toDisplayParts(displaySourceText(withoutBlock, atomType, node, inheritedLinks));
      const displayText = partsToText(displayParts);
      const value = atomType === "bill"
        ? parseBillValue(withoutBlock, valueChild?.text)
        : parseEventValue(valueChild?.text);
      const atom: AtomRecord = {
        atomId,
        atomType,
        sourcePath: snapshot.path,
        blockId: node.blockId,
        line: node.line,
        occurredAt: extractDate(rawForContracts, snapshot.path),
        text: withoutBlock,
        cleanText: cleanSourceText(withoutBlock, atomType, node),
        displayText,
        displayParts,
        value,
        rawText: rawForContracts,
        sourceHash,
        parserVersion: PARSER_VERSION
      };
      atoms.push(atom);
      links.push(...extractLinks(atomId, rawForContracts, atomType, inheritedLinks));
      tags.push(...extractTags(atomId, inheritedTagText(node, withoutBlock)));
    }
    return { atoms, links, tags };
  }
}

export function parseFrontmatter(content: string): { frontmatter: Record<string, unknown>; body: string } {
  if (!content.startsWith("---")) return { frontmatter: {}, body: content };
  const end = content.indexOf("\n---", 3);
  if (end < 0) return { frontmatter: {}, body: content };
  const yaml = content.slice(3, end).trim();
  const frontmatter: Record<string, unknown> = {};
  for (const line of yaml.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (value.startsWith("[") && value.endsWith("]")) {
      frontmatter[key] = value.slice(1, -1).split(",").map((item) => item.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else if (value.includes(",")) {
      frontmatter[key] = value.split(",").map((item) => item.trim()).filter(Boolean);
    } else {
      frontmatter[key] = value.replace(/^["']|["']$/g, "");
    }
  }
  return { frontmatter, body: content.slice(end + 4) };
}

export function snapshotFromMarkdown(path: string, content: string, frontmatter?: Record<string, unknown>): MarkdownFileSnapshot {
  const parsed = parseFrontmatter(content);
  const basename = path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
  return {
    path,
    basename,
    stat: {
      mtime: Date.now(),
      size: content.length
    },
    content,
    frontmatter: frontmatter ?? parsed.frontmatter
  };
}

export function stripProtocolText(text: string): string {
  return text
    .replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "")
    .replace(/\bLIFE\s*:\s*\d+(?:@@|@[^\s;,，]*)?/gi, "")
    .replace(/\bMULTI\s*:\s*[^\s;,，]+/gi, "")
    .replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseBillValue(text: string, valueText?: string): Record<string, number | string | boolean | null> {
  const source = `${text} ${valueText ?? ""}`;
  const amountMatch = valueText?.match(/([+-]?\d+(?:\.\d+)?)/)
    ?? source.match(/([+-]?\d+(?:\.\d+)?)\s*(?:元|CNY|RMB)/i)
    ?? source.replace(/\bBILL\s*:\s*[\d-]{8,10}/gi, "").match(/([+-]?\d+(?:\.\d+)?)/);
  const billMatch = source.match(/\bBILL\s*:\s*([\d-]{8,10})/i);
  return {
    amount: amountMatch ? Number(amountMatch[1]) : null,
    billDate: billMatch?.[1] ?? null
  };
}

function parseEventValue(valueText?: string): Record<string, number | string | boolean | null> {
  if (!valueText) return { money: 0, time: 0, emotion: 0, valueDefaulted: true };
  const numbers = valueText.match(/[+-]?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length >= 2) return { money: 0, time: numbers[0], emotion: numbers[1], valueDefaulted: false };
  if (numbers.length === 1) return { money: 0, time: numbers[0], emotion: 0, valueDefaulted: false };
  return { money: 0, time: 0, emotion: 0, valueDefaulted: true };
}

function isValueLine(text: string): boolean {
  return /^\s*[+-]?\d+(?:\.\d+)?(?:\s*,\s*[+-]?\d+(?:\.\d+)?)?\s*$/.test(text);
}

function isMoneyValue(text: string): boolean {
  return /^\s*[+-]?\d+(?:\.\d+)?\s*$/.test(text);
}

function isProtocolOnlyLine(text: string): boolean {
  const withoutProtocols = stripProtocolText(text).trim();
  return withoutProtocols.length === 0 && /\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text);
}

function hasJournalTag(text: string): boolean {
  return /(^|\s)#记账(?=\s|$|\[\[)/u.test(text);
}

function hasInlineMoney(text: string): boolean {
  return /[+-]?\d+(?:\.\d+)?\s*(?:元|CNY|RMB)/i.test(text);
}

function inheritedTagText(node: { parent?: unknown }, text: string): string {
  const parts = [text];
  let parent = (node as { parent?: { text: string; parent?: unknown } }).parent;
  while (parent) {
    if (!hasJournalTag(parent.text)) parts.push(parent.text);
    parent = parent.parent as typeof parent;
  }
  return parts.join(" ");
}

function cleanSourceText(text: string, atomType: string, node: { parent?: { text: string; parent?: unknown } }): string {
  const withoutTags = stripTags(stripProtocolText(text));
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

function displaySourceText(
  text: string,
  atomType: string,
  node: { parent?: { text: string; parent?: unknown } },
  inheritedLinks: { target: string; alias?: string; text: string }[]
): string {
  const withoutTags = stripTags(stripProtocolText(text));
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

function stripTags(text: string): string {
  return text.replace(/(^|\s)#[\p{L}\p{N}_/-]+/gu, " ");
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function removeWalletAndSourceLinks(text: string): string {
  let position = 0;
  return text.replace(/\bSOURCE\s*:\s*\[\[[^\]]+\]\]/gi, "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (match) => {
      position += 1;
      return position === 1 ? "" : match;
    });
}

function isLinkOnly(text: string): boolean {
  return normalizeText(stripTags(text).replace(/\[\[[^\]]+\]\]/g, "")).length === 0 && linkParts(text).length > 0;
}

function nearestAncestorLinks(node: { parent?: { text: string; parent?: unknown } }): { target: string; alias?: string; text: string }[] {
  let parent = node.parent;
  while (parent) {
    const links = linkParts(parent.text);
    if (links.length) return links;
    parent = parent.parent as typeof parent;
  }
  return [];
}

function linkParts(text: string): { target: string; alias?: string; text: string }[] {
  const links: { target: string; alias?: string; text: string }[] = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const target = match[1].trim();
    const alias = match[2]?.trim();
    links.push({ target, alias, text: alias ?? target.split("/").pop() ?? target });
  }
  return links;
}

function toDisplayParts(text: string): DisplayPart[] {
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

function partsToText(parts: DisplayPart[]): string {
  return parts.map((part) => part.type === "link" ? ` ${part.text} ` : part.text).join("").replace(/\s+/g, " ").trim();
}

function extractLinks(
  atomId: string,
  text: string,
  atomType: string,
  inheritedLinks: { target: string; alias?: string; text: string }[] = []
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
      targetPath: `${targetName}.md`,
      targetName,
      alias,
      role,
      position
    });
    position += 1;
  }
  for (const inherited of inheritedLinks) {
    if (links.some((link) => link.targetName === inherited.target)) continue;
    links.push({
      id: `${atomId}:link:${position}`,
      atomId,
      targetPath: `${inherited.target}.md`,
      targetName: inherited.target,
      alias: inherited.alias,
      role: "object",
      position
    });
    position += 1;
  }
  return links;
}

function extractTags(atomId: string, text: string): AtomTagRecord[] {
  const tags: AtomTagRecord[] = [];
  const regex = /(^|\s)#([\p{L}\p{N}_/-]+)/gu;
  let match: RegExpExecArray | null;
  let position = 0;
  while ((match = regex.exec(text)) !== null) {
    tags.push({
      id: `${atomId}:tag:${position}`,
      atomId,
      tag: match[2],
      role: "content"
    });
    position += 1;
  }
  return tags;
}

function extractDate(text: string, path: string): number | undefined {
  const match = text.match(/\b(\d{4}-\d{2}-\d{2})\b/) ?? path.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (!match) return undefined;
  const time = Date.parse(match[1]);
  return Number.isFinite(time) ? time : undefined;
}

function arrayFrom(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.length > 0) return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}

function timestampFrom(value: unknown): number | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : undefined;
}
