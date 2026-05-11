import type {
  AtomLinkRecord,
  AtomRecord,
  AtomTagRecord,
  ObjectRecord,
  SourceFileRecord
} from "../types";

export interface ParseSource {
  path: string;
  basename: string;
  content: string;
  frontmatter: Record<string, unknown>;
  stat: {
    mtime: number;
    size: number;
  };
}

export interface MarkdownListNode {
  line: number;
  indent: number;
  rawText: string;
  text: string;
  blockId?: string;
  parent?: MarkdownListNode;
  children: MarkdownListNode[];
}

export interface ParsedFileIndex {
  sourceFile: SourceFileRecord;
  objects: ObjectRecord[];
  atoms: AtomRecord[];
  links: AtomLinkRecord[];
  tags: AtomTagRecord[];
  rawContexts: MarkdownListNode[];
  warnings: string[];
}

