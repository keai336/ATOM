import type { MarkdownFileSnapshot } from "../types";

export type VaultEventType = "create" | "modify" | "delete" | "rename";

export interface SourceFileInfo {
  path: string;
  basename: string;
  extension: string;
  stat: {
    mtime: number;
    size: number;
  };
}

export interface SourceAdapter {
  listMarkdownFiles(): SourceFileInfo[];
  readFile(path: string): Promise<MarkdownFileSnapshot>;
  statFile(path: string): SourceFileInfo | null;
  getCurrentFile(): SourceFileInfo | null;
  onVaultEvent(callback: (event: VaultEvent) => void): () => void;
}

export type VaultEvent =
  | { type: "create" | "modify" | "delete"; file: SourceFileInfo }
  | { type: "rename"; file: SourceFileInfo; oldPath: string };

