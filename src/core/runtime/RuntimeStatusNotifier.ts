export type RuntimeStatusNotifierListener<TStatus> = (status: TStatus) => void;

export interface RuntimeStatusNotifyOptions {
  immediate?: boolean;
}

export class RuntimeStatusNotifier<TStatus> {
  private readonly listeners = new Set<RuntimeStatusNotifierListener<TStatus>>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending = false;

  constructor(
    private readonly getStatus: () => TStatus,
    private readonly throttleMs: number
  ) {}

  subscribe(listener: RuntimeStatusNotifierListener<TStatus>): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) this.clear();
    };
  }

  notify(options: RuntimeStatusNotifyOptions = {}): void {
    if (!this.listeners.size) {
      this.clear();
      return;
    }
    if (options.immediate) {
      this.clear();
      this.emit();
      return;
    }
    if (!this.timer) {
      this.emit();
      this.timer = setTimeout(() => {
        this.timer = null;
        if (!this.pending) return;
        this.pending = false;
        this.emit();
      }, this.throttleMs);
      return;
    }
    this.pending = true;
  }

  clear(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending = false;
  }

  private emit(): void {
    const snapshot = this.getStatus();
    for (const listener of this.listeners) listener(snapshot);
  }
}
