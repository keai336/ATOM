import type { App, CachedMetadata, EventRef, Pos, TAbstractFile, TFile } from "obsidian";
import type { MarkdownFileSnapshot, MarkdownMetadataSnapshot, MarkdownPositionSnapshot } from "../types";
import { parseFrontmatter } from "../parser/markdown-parser";
import type { SourceAdapter, SourceFileInfo, VaultEvent } from "./SourceAdapter";

export class ObsidianSourceAdapter implements SourceAdapter {
  constructor(private readonly app: App) {}

  listMarkdownFiles(): SourceFileInfo[] {
    return this.app.vault.getMarkdownFiles()
      .map(fileInfoFromTFile)
      .filter((file) => !this.isPluginPrivatePath(file.path));
  }

  async readFile(path: string): Promise<MarkdownFileSnapshot> {
    const file = this.findMarkdownFile(path);
    if (!file) {
      const basename = path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
      return {
        path,
        basename,
        stat: {
          mtime: 0,
          size: 0
        },
        content: "",
        frontmatter: {},
        markdownMetadata: emptyMetadataSnapshot()
      };
    }
    const content = await this.app.vault.cachedRead(file);
    const parsed = parseFrontmatter(content);
    const cache = this.app.metadataCache.getFileCache(file);
    return {
      path: file.path,
      basename: file.basename,
      stat: {
        mtime: file.stat.mtime,
        size: file.stat.size
      },
      content,
      frontmatter: cache?.frontmatter ?? parsed.frontmatter,
      markdownMetadata: cache ? metadataSnapshot(cache) : emptyMetadataSnapshot()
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
        if (info && !this.isPluginPrivatePath(info.path)) callback({ type: "create", file: info });
      }),
      this.app.vault.on("modify", (file) => {
        const info = markdownInfo(file);
        if (info && !this.isPluginPrivatePath(info.path)) callback({ type: "modify", file: info });
      }),
      this.app.vault.on("delete", (file) => {
        const info = markdownInfo(file);
        if (info && !this.isPluginPrivatePath(info.path)) callback({ type: "delete", file: info });
      }),
      this.app.vault.on("rename", (file, oldPath) => {
        const info = markdownInfo(file);
        if (info && this.isPluginPrivatePath(info.path)) return;
        if (this.isPluginPrivatePath(oldPath)) return;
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
    if (this.isPluginPrivatePath(path)) return null;
    const file = this.app.vault.getAbstractFileByPath(path);
    return isMarkdownFile(file) ? file : null;
  }

  private isPluginPrivatePath(path: string): boolean {
    const normalized = path.replace(/\\/g, "/").replace(/^\/+/, "");
    const configDir = String((this.app.vault as { configDir?: string }).configDir ?? ".obsidian").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    return !!configDir && (normalized === configDir || normalized.startsWith(`${configDir}/`));
  }
}

function metadataSnapshot(cache: CachedMetadata): MarkdownMetadataSnapshot {
  return {
    listItems: cache.listItems?.map((item) => ({
      id: item.id,
      parent: item.parent,
      position: positionSnapshot(item.position)
    })),
    sections: cache.sections?.map((section) => ({
      id: section.id,
      type: section.type,
      position: positionSnapshot(section.position)
    }))
  };
}

function emptyMetadataSnapshot(): MarkdownMetadataSnapshot {
  return {
    listItems: [],
    sections: []
  };
}

function positionSnapshot(position: Pos): MarkdownPositionSnapshot {
  return {
    start: {
      line: position.start.line,
      col: position.start.col,
      offset: position.start.offset
    },
    end: {
      line: position.end.line,
      col: position.end.col,
      offset: position.end.offset
    }
  };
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
