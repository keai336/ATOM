import type { SourceAdapter, SourceFileInfo } from "../../source/SourceAdapter";

export interface DirtySourceFile {
  file: SourceFileInfo;
  reason: string;
  dirtyAt: number;
}

export interface DirtySourceSelectionOptions {
  scopePath?: string;
  maxFiles?: number;
}

export interface ExistingDirtyFiles {
  files: SourceFileInfo[];
  missingPaths: string[];
}

export class DirtySourceTracker {
  private readonly dirtySourceFiles = new Map<string, DirtySourceFile>();
  private lazyFlushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly lazyFlushDelayMs: number) {}

  size(): number {
    return this.dirtySourceFiles.size;
  }

  paths(limit?: number): string[] {
    const paths = [...this.dirtySourceFiles.keys()];
    return limit === undefined ? paths : paths.slice(-limit);
  }

  entries(): DirtySourceFile[] {
    return [...this.dirtySourceFiles.values()];
  }

  entriesFor(paths: string[]): DirtySourceFile[] {
    return paths
      .map((path) => this.dirtySourceFiles.get(path))
      .filter((entry): entry is DirtySourceFile => !!entry);
  }

  mark(file: SourceFileInfo, reason: string, dirtyAt = Date.now()): number {
    this.dirtySourceFiles.set(file.path, { file, reason, dirtyAt });
    return this.dirtySourceFiles.size;
  }

  clear(path: string): number {
    this.dirtySourceFiles.delete(path);
    return this.dirtySourceFiles.size;
  }

  clearMany(paths: string[]): number {
    for (const path of paths) this.dirtySourceFiles.delete(path);
    return this.dirtySourceFiles.size;
  }

  selectPaths(options: DirtySourceSelectionOptions): string[] {
    const scopePath = options.scopePath?.trim();
    const limit = normalizeLimit(options.maxFiles);
    if (!scopePath) return applyLimit(this.entries().map((entry) => entry.file.path), limit);
    const scoped = this.dirtySourceFiles.get(scopePath);
    return scoped ? [scoped.file.path] : [];
  }

  resolveExisting(paths: string[], source: SourceAdapter): ExistingDirtyFiles {
    const files: SourceFileInfo[] = [];
    const missingPaths: string[] = [];
    for (const path of paths) {
      const file = source.statFile(path);
      if (file) files.push(file);
      else missingPaths.push(path);
    }
    return { files, missingPaths };
  }

  scheduleLazyFlush(flush: () => void): { pending: number; delayMs: number } {
    this.cancelLazyFlush();
    this.lazyFlushTimer = setTimeout(() => {
      this.lazyFlushTimer = null;
      flush();
    }, this.lazyFlushDelayMs);
    return { pending: this.dirtySourceFiles.size, delayMs: this.lazyFlushDelayMs };
  }

  cancelLazyFlush(): void {
    if (!this.lazyFlushTimer) return;
    clearTimeout(this.lazyFlushTimer);
    this.lazyFlushTimer = null;
  }
}

function normalizeLimit(maxFiles: number | undefined): number | undefined {
  if (maxFiles === undefined) return undefined;
  if (!Number.isFinite(maxFiles) || maxFiles <= 0) return 0;
  return Math.floor(maxFiles);
}

function applyLimit(paths: string[], limit: number | undefined): string[] {
  return limit === undefined ? paths : paths.slice(0, limit);
}
