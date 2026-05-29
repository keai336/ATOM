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
import { extractMarkdownListTree, extractMarkdownListTreeFromMetadata, flattenListTree } from "./list-tree";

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
    const contentHash = await stableHash(markdownSnapshotIndexInput(snapshot));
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
    const frontmatterAtom = this.parseFrontmatterAtom(snapshot, sourceHash);
    if (frontmatterAtom) {
      atoms.push(frontmatterAtom.atom);
      links.push(...frontmatterAtom.links);
      tags.push(...frontmatterAtom.tags);
    }
    const parsedContent = parseFrontmatter(snapshot.content);
    const roots = snapshot.markdownMetadata
      ? extractMarkdownListTreeFromMetadata(snapshot.content, snapshot.markdownMetadata)
      : extractMarkdownListTree(parsedContent.body, parsedContent.bodyStartLine ?? 1);
    for (const node of flattenListTree(roots)) {
      const withoutBlock = node.text;
      if (!withoutBlock) continue;
      const bodyText = stripTaskMarker(withoutBlock);
      if (isValueLine(bodyText) || isProtocolOnlyLine(bodyText)) continue;
      const valueChild = node.children.find((child) => isValueLine(stripTaskMarker(child.text)));
      const protocolText = node.children.filter((child) => isProtocolOnlyLine(stripTaskMarker(child.text))).map((child) => child.text).join(" ");
      const inheritedLinks = nearestAncestorLinks(node);
      const ownLinks = linkParts(bodyText);
      const hasInlineMoneySignal = hasInlineCurrencyAmount(bodyText);
      const hasInheritedJournalSignal = ancestorHasJournalTag(node);
      const hasJournalSignal = hasJournalTag(bodyText) || hasInheritedJournalSignal || hasInlineMoneySignal;
      const hasEventSignal = !!valueChild && !hasJournalSignal;
      const hasLegacyInheritedNoteSignal = inheritedLinks.length > 0 && /<--/.test(bodyText);
      const defaultLinkedEvent = !hasJournalSignal && !hasEventSignal && (ownLinks.length > 0 || hasLegacyInheritedNoteSignal) && !hasCompleteEventChild(node) && !isSuppressedDetailEvent(node);
      const rawForContracts = [bodyText, valueChild?.text, protocolText].filter(Boolean).join(" ");
      const atomDefinition = this.atomRegistry.resolve(rawForContracts);
      const hasCustomAtomSignal = atomDefinition.type !== "bill" && atomDefinition.type !== "event";
      if ((hasJournalTag(bodyText) || hasInheritedJournalSignal) && !valueChild && !hasInlineMoneySignal && !/\bBILL\s*:/i.test(bodyText)) continue;
      if (!hasJournalSignal && !hasEventSignal && !defaultLinkedEvent && !hasCustomAtomSignal) continue;
      const atomType = hasCustomAtomSignal ? atomDefinition.type : hasJournalSignal ? "bill" : "event";
      const atomId = `atom:${stableHashSync(`${snapshot.path}:${node.blockId ?? node.line}:${withoutBlock}:${PARSER_VERSION}`)}`;
      const ownSemantic = semanticText(bodyText);
      const inheritedDescription = nearestAncestorBusinessDescription(node);
      const prefixDescription = atomType === "event" && !ownSemantic ? nearestPlainAncestorDescription(node) : "";
      const objectLinkCount = objectLinkParts(bodyText).length + inheritedLinks.length;
      const hasNonValueChildren = node.children.some((child) => !isValueLine(stripTaskMarker(child.text)));
      const linkOnlyTerminalAtom = !ownSemantic && objectLinkCount > 0 && !hasNonValueChildren;
      const descriptionDefaulted = atomType === "bill"
        ? !!valueChild && !ownSemantic && !inheritedDescription && objectLinkCount > 0
        : !prefixDescription && !ownSemantic && objectLinkCount > 0 && (!!valueChild || (!valueChild && linkOnlyTerminalAtom));
      const sourceLabel = sourceFileLabel(snapshot);
      const displaySource = descriptionDefaulted
        ? sourceFileDisplayRaw(snapshot)
        : displaySourceText(bodyText, atomType, node, inheritedLinks);
      const displayParts = toDisplayParts(atomType === "bill" && !normalizeText(displaySource) && inheritedDescription
        ? inheritedDescription
        : displaySource);
      const displayText = descriptionDefaulted
        ? sourceLabel
        : atomType === "bill"
          ? partsToText(displayParts) || inheritedDescription
          : partsToText(displayParts);
      const value = atomType === "bill"
        ? parseBillValue(rawForContracts, valueChild?.text)
        : atomType === "event"
          ? parseEventValue(valueChild?.text)
          : atomDefinition.parseValue(rawForContracts);
      if (atomType === "bill" && !hasNonZeroVector(value)) continue;
      if (atomType === "event" && valueChild && !hasNonZeroVector(value)) continue;
      const cleanText = descriptionDefaulted
        ? sourceLabel
        : atomType === "bill"
          ? cleanSourceText(bodyText, atomType, node) || inheritedDescription
          : cleanSourceText(bodyText, atomType, node);
      if (atomType === "event" && !cleanText && !displayText) continue;
      if (atomType === "event" && isLinkOnly(bodyText) && node.children.some((child) => /<--/.test(stripTaskMarker(child.text)))) continue;
      const atom: AtomRecord = {
        atomId,
        atomType,
        sourcePath: snapshot.path,
        blockId: node.blockId,
        line: node.line,
        occurredAt: (atomType === "bill" && value.billDate ? timestampFrom(value.billDate) : undefined)
          ?? extractDate(rawForContracts, snapshot.path)
          ?? timestampFrom(readFrontmatter(snapshot.frontmatter, ["创建时间", "created", "createdAt"])),
        text: withoutBlock,
        cleanText,
        displayText,
        displayParts,
        value,
        rawText: rawForContracts,
        sourceHash,
        parserVersion: PARSER_VERSION
      };
      atoms.push(atom);
      links.push(...extractLinks(atomId, snapshot.path, rawForContracts, atomType, inheritedLinks));
      tags.push(...extractTags(atomId, snapshot.path, inheritedTagText(node, bodyText)));
    }
    return { atoms, links, tags };
  }

  private parseFrontmatterAtom(snapshot: MarkdownFileSnapshot, sourceHash: string): {
    atom: AtomRecord;
    links: AtomLinkRecord[];
    tags: AtomTagRecord[];
  } | null {
    const frontmatter = snapshot.frontmatter;
    const rawValue = readFrontmatter(frontmatter, ["值", "value"]);
    if (rawValue === undefined) return null;
    const related = arrayFromUnknown(readFrontmatter(frontmatter, ["关联", "related"]));
    const projects = arrayFromUnknown(readFrontmatter(frontmatter, ["项目", "projects", "project"]));
    const rawCategoryTags = readFrontmatter(frontmatter, ["标签", "category", "categories"]);
    const categoryTags = arrayFromUnknown(rawCategoryTags).map(trimTag).filter(Boolean);
    const hasStructuredFields = rawValue !== undefined
      || rawCategoryTags !== undefined
      || related.length > 0
      || projects.length > 0;
    if (!hasStructuredFields) return null;

    const isJournal = frontmatterTags(frontmatter).includes("\u8bb0\u8d26");
    const numbers = numericValues(rawValue);
    if (isJournal && (numbers.length === 0 || numbers.every((number) => number === 0))) return null;
    const atomType = isJournal ? "bill" : "event";
    const created = readFrontmatter(frontmatter, ["创建时间", "created", "createdAt"]);
    const billingDate = readFrontmatter(frontmatter, ["入账日", "billDate", "billingDate"]);
    const serviceDays = readFrontmatter(frontmatter, ["服务天数", "lifeDays", "serviceDays"]);
    const repaymentInfo = readFrontmatter(frontmatter, ["还款信息", "repaymentInfo"]);
    const occurredAt = timestampFrom(billingDate) ?? timestampFrom(created) ?? extractDate("", snapshot.path);
    const linkText = [...related, ...projects].map(String).filter(Boolean).join(" ");
    const tagText = categoryTags.map((tag) => `#${tag}`).join(" ");
    const directives = [
      billingDate ? `BILL:${String(billingDate).slice(0, 10)}` : "",
      serviceDays ? `LIFE:${serviceDays}` : "",
      repaymentInfo ? String(repaymentInfo) : ""
    ].filter(Boolean).join(" ");
    const rawText = normalizeText([snapshot.basename, linkText, tagText, rawValue, directives].filter((part) => part !== undefined && part !== null && String(part).trim()).map(String).join(" "));
    const atomId = `atom:${stableHashSync(`${snapshot.path}:-1:${snapshot.basename}:${PARSER_VERSION}`)}`;
    const value: Record<string, number | string | boolean | null> = atomType === "bill"
      ? { amount: numbers[0] ?? null, billDate: billingDate ? String(billingDate).slice(0, 10) : null }
      : { money: 0, time: numbers[0] ?? 0, emotion: numbers[1] ?? 0, valueDefaulted: numbers.length === 0 };
    const atom: AtomRecord = {
      atomId,
      atomType,
      sourcePath: snapshot.path,
      line: -1,
      occurredAt,
      text: snapshot.basename,
      cleanText: snapshot.basename,
      displayText: snapshot.basename,
      displayParts: [{ type: "text", text: snapshot.basename }],
      value,
      rawText,
      sourceHash,
      parserVersion: PARSER_VERSION
    };
    const links = extractLinks(atomId, snapshot.path, rawText, atomType);
    const tags = categoryTags.map((tag, position) => ({
      id: `${atomId}:tag:${position}`,
      atomId,
      sourcePath: snapshot.path,
      tag,
      role: "content" as const
    }));
    const frontmatterTagsRecords = frontmatterTags(frontmatter).map((tag, index) => ({
      id: `${atomId}:frontmatter-tag:${index}`,
      atomId,
      sourcePath: snapshot.path,
      tag,
      role: "directive" as const
    }));
    return { atom, links, tags: [...frontmatterTagsRecords, ...tags] };
  }
}

function hasNonZeroVector(value: Record<string, number | string | boolean | null>): boolean {
  return Number(value.amount ?? 0) !== 0
    || Number(value.money ?? 0) !== 0
    || Number(value.time ?? 0) !== 0
    || Number(value.emotion ?? 0) !== 0;
}

export function parseFrontmatter(content: string): { frontmatter: Record<string, unknown>; body: string; bodyStartLine?: number } {
  if (!content.startsWith("---")) return { frontmatter: {}, body: content, bodyStartLine: 1 };
  const end = content.indexOf("\n---", 3);
  if (end < 0) return { frontmatter: {}, body: content, bodyStartLine: 1 };
  const yaml = content.slice(3, end).trim();
  const frontmatter: Record<string, unknown> = {};
  const lines = yaml.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (!value) {
      const items: string[] = [];
      while (index + 1 < lines.length) {
        const itemMatch = lines[index + 1].match(/^\s*-\s*(.+?)\s*$/);
        if (!itemMatch) break;
        items.push(unquoteYamlScalar(itemMatch[1]));
        index += 1;
      }
      frontmatter[key] = items;
    } else if (value.startsWith("[") && value.endsWith("]")) {
      frontmatter[key] = value.slice(1, -1).split(",").map((item) => unquoteYamlScalar(item.trim())).filter(Boolean);
    } else if (value.includes(",")) {
      frontmatter[key] = value.split(",").map((item) => unquoteYamlScalar(item.trim())).filter(Boolean);
    } else {
      frontmatter[key] = unquoteYamlScalar(value);
    }
  }
  return { frontmatter, body: content.slice(end + 4), bodyStartLine: content.slice(0, end + 4).split(/\r?\n/).length + 1 };
}

function unquoteYamlScalar(value: string): string {
  return value.replace(/^["']|["']$/g, "");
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

export function markdownSnapshotIndexInput(snapshot: MarkdownFileSnapshot): string {
  if (!snapshot.markdownMetadata) return snapshot.content;
  return `${snapshot.content}\n\n<!-- lifeos-metadata:${stableHashSync(JSON.stringify(snapshot.markdownMetadata))} -->`;
}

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

function looksLikeMalformedValueLine(text: string): boolean {
  const clean = stripTags(stripProtocolText(text)).replace(/\[\[[^\]]+\]\]/g, "").trim();
  return /[+-]?\d/.test(clean)
    && /\b(?:心情|emotion|专注|focus|time|amount|金额|元)\b|[:：]/i.test(clean);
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
  if (/\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text)) return false;
  if (text.includes("[[") || text.includes("#")) return false;

  const clean = stripTags(stripProtocolText(text))
    .replace(/\[\[.*?\]\]/g, "")
    .replace(/[\[\]]/g, "")
    .replace(/^[,，]\s*|\s*[,，]$/g, "")
    .trim();
  return /^-?\d+(?:\.\d+)?(?:\s*[,，\s]\s*-?\d+(?:\.\d+)?){0,2}$/.test(clean);
}

function isProtocolOnlyLine(text: string): boolean {
  const withoutProtocols = stripProtocolText(text).replace(/[;；,，]/g, " ").trim();
  return withoutProtocols.length === 0 && /\b(?:BILL|LIFE|MULTI|SOURCE)\s*:/i.test(text)
    || /^\s*(?:\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?)(?:#\d{4}(?:[-/]?\d{2}){2}@[-+]?\d+(?:\.\d+)?)*\s*$/.test(text)
    || /^\s*(?:REPAY|还款)\s*:\s*[^\s;,，]+/i.test(text);
}

const INLINE_TAG_REGEX = /#[^\s#[\]]+/gu;

function inlineTagNames(text: string): string[] {
  return [...String(text || "").matchAll(INLINE_TAG_REGEX)]
    .map((match) => match[0]
      .replace(/^#/, "")
      .replace(/\[\[[\s\S]*$/, "")
      .replace(/[\[\]]/g, "")
      .trim())
    .filter(Boolean);
}

function hasJournalTag(text: string): boolean {
  return inlineTagNames(text).includes("\u8bb0\u8d26");
}

function ancestorHasJournalTag(node: { parent?: { text: string; children?: Array<{ text: string }>; parent?: unknown } }): boolean {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) return false;
    if (hasJournalTag(parent.text)) return true;
    parent = parent.parent as typeof parent;
  }
  return false;
}

function hasInlineCurrencyAmount(text: string): boolean {
  return /(?:^|\s)[+-]?\d+(?:\.\d+)?\s+(?:元|CNY|RMB)(?=\s|$|[;；,，])/i.test(stripProtocolText(text));
}

function inheritedTagText(node: { parent?: unknown }, text: string): string {
  const parts = [stripTaskMarker(text)];
  let parent = (node as { parent?: { text: string; children?: Array<{ text: string }>; parent?: unknown } }).parent;
  while (parent) {
    if (!hasJournalTag(parent.text) || !hasDirectValueChild(parent)) parts.push(stripTaskMarker(parent.text));
    parent = parent.parent as typeof parent;
  }
  return parts.join(" ");
}

function cleanSourceText(text: string, atomType: string, node: { parent?: { text: string; parent?: unknown } }): string {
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

function sourceFileLabel(snapshot: MarkdownFileSnapshot): string {
  return snapshot.basename || sourceFileTarget(snapshot).split(/[\\/]/).pop() || "";
}

function sourceFileDisplayRaw(snapshot: MarkdownFileSnapshot): string {
  const target = sourceFileTarget(snapshot);
  const label = sourceFileLabel(snapshot);
  return target ? `[[${target}|${label}]]` : label;
}

function displaySourceText(
  text: string,
  atomType: string,
  node: { parent?: { text: string; parent?: unknown } },
  inheritedLinks: { target: string; alias?: string; text: string }[]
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

function stripTags(text: string): string {
  return text.replace(INLINE_TAG_REGEX, " ");
}

function stripTaskMarker(text: string): string {
  return String(text ?? "").replace(/^\s*(?:[-*+]\s*)?\[(?:\s|x|X|\/)\]\s*/, "");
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

function objectLinkParts(text: string): { target: string; alias?: string; text: string }[] {
  const links: { target: string; alias?: string; text: string }[] = [];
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

function isLinkOnly(text: string): boolean {
  const normalized = stripTaskMarker(text);
  return normalizeText(stripTags(normalized).replace(/\[\[[^\]]+\]\]/g, "")).length === 0 && linkParts(normalized).length > 0;
}

function semanticText(text: string): string {
  return normalizeText(stripTags(stripProtocolText(stripTaskMarker(text))).replace(/\[\[[^\]]+\]\]/g, ""));
}

function hasDirectValueChild(node: { children?: Array<{ text: string }> }): boolean {
  return (node.children ?? []).some((child) => isValueLine(child.text));
}

function hasCompleteEventChild(node: { children?: Array<{ text: string; children?: Array<{ text: string }> }> }): boolean {
  return (node.children ?? []).some((child) => !isValueLine(child.text) && hasDirectValueChild(child) && !hasJournalTag(child.text));
}

function isSuppressedDetailEvent(node: { parent?: { text: string; children?: Array<{ text: string; children?: Array<{ text: string }> }> } }): boolean {
  const parent = node.parent;
  return !!parent && semanticText(parent.text).length > 0 && !hasCompleteEventChild(parent);
}

function nearestAncestorLinks(node: { parent?: { text: string; parent?: unknown } }): { target: string; alias?: string; text: string }[] {
  let parent = node.parent;
  while (parent) {
    const links = objectLinkParts(parent.text);
    if (links.length) return links;
    parent = parent.parent as typeof parent;
  }
  return [];
}

function nearestAncestorBusinessDescription(node: { parent?: { text: string; children?: Array<{ text: string }>; parent?: unknown } }): string {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) break;
    const description = semanticText(parent.text);
    if (description) return description;
    parent = parent.parent as typeof parent;
  }
  return "";
}

function nearestPlainAncestorDescription(node: { parent?: { text: string; children?: Array<{ text: string; children?: Array<{ text: string }> }>; parent?: unknown } }): string {
  let parent = node.parent;
  while (parent) {
    if (hasDirectValueChild(parent)) break;
    if (objectLinkParts(parent.text).length > 0) return "";
    const nonValueChildren = (parent.children ?? []).filter((child) => !isValueLine(stripTaskMarker(child.text)));
    if (nonValueChildren.length > 0 && !nonValueChildren.some((child) => hasDirectValueChild(child))) return "";
    const description = semanticText(parent.text);
    if (description) return description;
    parent = parent.parent as typeof parent;
  }
  return "";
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
  sourcePath: string,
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

function extractTags(atomId: string, sourcePath: string, text: string): AtomTagRecord[] {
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

function extractDate(text: string, path: string): number | undefined {
  const explicit = text.match(/(?:^|\s)@(\d{4}[-/]?\d{2}[-/]?\d{2}|\d{8})\b/);
  const match = explicit ? [explicit[0], normalizeDateToken(explicit[1])] : path.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (!match) return undefined;
  const time = Date.parse(match[1]);
  return Number.isFinite(time) ? time : undefined;
}

function normalizeDateToken(value: string): string {
  const clean = value.replace(/\//g, "-");
  if (/^\d{8}$/.test(clean)) return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  return clean;
}

function readFrontmatter(frontmatter: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (frontmatter[key] !== undefined) return frontmatter[key];
  }
  return undefined;
}

function arrayFromUnknown(value: unknown): unknown[] {
  if (value === undefined || value === null || value === "") return [];
  if (Array.isArray(value)) return value;
  return [value];
}

function numericValues(value: unknown): number[] {
  if (value === undefined || value === null || value === "") return [];
  if (Array.isArray(value)) return value.map(Number).filter(Number.isFinite);
  if (typeof value === "number") return Number.isFinite(value) ? [value] : [];
  return String(value)
    .replace(INLINE_TAG_REGEX, "")
    .replace(/\[\[.*?\]\]/g, "")
    .replace(/[\[\]]/g, "")
    .split(/[,，\s]+/)
    .map(Number)
    .filter(Number.isFinite);
}

function arrayFrom(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.length > 0) return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}

function trimTag(tag: unknown): string {
  return String(tag).trim().replace(/^#/, "");
}

function timestampFrom(value: unknown): number | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : undefined;
}
