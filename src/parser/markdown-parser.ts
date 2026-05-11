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
    const lines = snapshot.content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const rawLine = lines[index];
      const listMatch = rawLine.match(/^\s*[-*]\s+(.*)$/);
      if (!listMatch) continue;
      const rawText = listMatch[1].trim();
      if (!rawText) continue;
      const blockMatch = rawText.match(/\s\^([A-Za-z0-9_-]+)\s*$/);
      const blockId = blockMatch?.[1];
      const withoutBlock = blockId ? rawText.replace(/\s\^[A-Za-z0-9_-]+\s*$/, "").trim() : rawText;
      const atomDefinition = this.atomRegistry.resolve(withoutBlock);
      const atomId = `atom:${stableHashSync(`${snapshot.path}:${blockId ?? index + 1}:${withoutBlock}:${PARSER_VERSION}`)}`;
      const displayParts = toDisplayParts(stripProtocolText(withoutBlock));
      const displayText = partsToText(displayParts);
      const atom: AtomRecord = {
        atomId,
        atomType: atomDefinition.type,
        sourcePath: snapshot.path,
        blockId,
        line: index + 1,
        occurredAt: extractDate(withoutBlock, snapshot.path),
        text: withoutBlock,
        cleanText: stripProtocolText(withoutBlock),
        displayText,
        displayParts,
        value: atomDefinition.parseValue(withoutBlock),
        rawText: rawText,
        sourceHash,
        parserVersion: PARSER_VERSION
      };
      atoms.push(atom);
      links.push(...extractLinks(atomId, withoutBlock));
      tags.push(...extractTags(atomId, withoutBlock));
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

function toDisplayParts(text: string): DisplayPart[] {
  const parts: DisplayPart[] = [];
  const linkRegex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push({ type: "text", text: text.slice(lastIndex, match.index) });
    const target = match[1].trim();
    const alias = match[2]?.trim();
    parts.push({ type: "link", target, alias, text: alias ?? target });
    lastIndex = linkRegex.lastIndex;
  }
  if (lastIndex < text.length) parts.push({ type: "text", text: text.slice(lastIndex) });
  return parts.length ? parts : [{ type: "text", text }];
}

function partsToText(parts: DisplayPart[]): string {
  return parts.map((part) => part.type === "link" ? part.text : part.text).join("").replace(/\s+/g, " ").trim();
}

function extractLinks(atomId: string, text: string): AtomLinkRecord[] {
  const links: AtomLinkRecord[] = [];
  const regex = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match: RegExpExecArray | null;
  let position = 0;
  while ((match = regex.exec(text)) !== null) {
    const targetName = match[1].trim();
    const alias = match[2]?.trim();
    const before = text.slice(Math.max(0, match.index - 16), match.index).toUpperCase();
    const role: AtomLinkRecord["role"] = before.includes("SOURCE:") ? "source" : position === 0 ? "object" : "unknown";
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

