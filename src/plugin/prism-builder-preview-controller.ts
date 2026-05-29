export interface PrismBuilderPreviewRun {
  generation: number;
  isCurrent(): boolean;
}

export type PrismBuilderPreviewRefresh = (run: PrismBuilderPreviewRun) => Promise<void> | void;

export class PrismBuilderPreviewController {
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly refresh: PrismBuilderPreviewRefresh) {}

  schedule(delayMs = 150): void {
    this.cancelScheduled();
    this.timer = setTimeout(() => {
      this.timer = null;
      const run = this.startRun();
      void this.refresh(run);
    }, delayMs);
  }

  cancelScheduled(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private startRun(): PrismBuilderPreviewRun {
    const generation = ++this.generation;
    return {
      generation,
      isCurrent: () => generation === this.generation
    };
  }
}
