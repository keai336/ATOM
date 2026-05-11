import type { App, EventRef, TAbstractFile, TFile } from "obsidian";
import type { MarkdownFileSnapshot } from "../types";
import { parseFrontmatter } from "../parser/markdown-parser";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "./SourceAdapter";

export class ObsidianSourceAdapter implements SourceAdapter {
  constructor(private readonly app: App) {}

  listMarkdownFiles(): SourceFileInfo[] {
    return this.app.vault.getMarkdownFiles().map(fileInfoFromTFile);
  }

  async readFile(path: string): Promise<MarkdownFileSnapshot> {
    const file = this.findMarkdownFile(path);
    if (!file) throw new Error(`Markdown file not found: ${path}`);
    const content = await this.app.vault.cachedRead(file);
    const parsed = parseFrontmatter(content);
    return {
      path: file.path,
      basename: file.basename,
      stat: {
        mtime: file.stat.mtime,
        size: file.stat.size
      },
      content,
      frontmatter: this.app.metadataCache.getFileCache(file)?.frontmatter ?? parsed.frontmatter
    };
  }

  statFile(path: string): SourceFileInfo | null {
    const file = this.findMarkdownFile(path);
    return file ? fileInfoFromTFile(file) : null;
  }

  getCurrentFile(): SourceFileInfo | null {
    const file = this.app.workspace.getActiveFile();
    return file ? fileInfoFromTFile(file) : null;
  }

  onVaultEvent(callback: (event: VaultEvent) => void): () => void {
    const refs: EventRef[] = [
      this.app.vault.on("create", (file) => {
        const info = markdownInfo(file);
        if (info) callback({ type: "create", file: info });
      }),
      this.app.vault.on("modify", (file) => {
        const info = markdownInfo(file);
        if (info) callback({ type: "modify", file: info });
      }),
      this.app.vault.on("delete", (file) => {
        const info = markdownInfo(file);
        if (info) callback({ type: "delete", file: info });
      }),
      this.app.vault.on("rename", (file, oldPath) => {
        const info = markdownInfo(file);
        if (info || oldPath.endsWith(".md")) {
          callback({ type: "rename", file: info ?? fallbackInfo(oldPath), oldPath });
        }
      })
    ];
    return () => {
      for (const ref of refs) this.app.vault.offref(ref);
    };
  }

  private findMarkdownFile(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return isMarkdownFile(file) ? file : null;
  }
}

function fileInfoFromTFile(file: TFile): SourceFileInfo {
  return {
    path: file.path,
    basename: file.basename,
    extension: file.extension,
    stat: {
      mtime: file.stat.mtime,
      size: file.stat.size
    }
  };
}

function markdownInfo(file: TAbstractFile): SourceFileInfo | null {
  return isMarkdownFile(file) ? fileInfoFromTFile(file) : null;
}

function isMarkdownFile(file: TAbstractFile | null): file is TFile {
  return !!file && "extension" in file && file.extension === "md";
}

function fallbackInfo(path: string): SourceFileInfo {
  return {
    path,
    basename: path.split("/").pop()?.replace(/\.md$/i, "") ?? path,
    extension: "md",
    stat: { mtime: 0, size: 0 }
  };
}

