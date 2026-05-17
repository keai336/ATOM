export interface IndexQueueState {
  pending: number;
  running: boolean;
  paused: boolean;
  completed: number;
  failed: number;
}

export class IndexQueue<T extends { path: string }> {
  private readonly pending = new Map<string, T>();
  private paused = false;
  private running = false;
  private completed = 0;
  private failed = 0;

  constructor(private readonly batchSize: number) {}

  enqueue(item: T): void {
    this.pending.set(item.path, item);
  }

  enqueueMany(items: T[]): void {
    for (const item of items) this.enqueue(item);
  }

  delete(path: string): void {
    this.pending.delete(path);
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  clear(): void {
    this.pending.clear();
  }

  state(): IndexQueueState {
    return {
      pending: this.pending.size,
      running: this.running,
      paused: this.paused,
      completed: this.completed,
      failed: this.failed
    };
  }

  async drain(worker: (item: T) => Promise<void>): Promise<void> {
    if (this.running || this.paused) return;
    this.running = true;
    try {
      while (!this.paused && this.pending.size > 0) {
        const batch = Array.from(this.pending.values()).slice(0, Math.max(1, this.batchSize));
        for (const item of batch) this.pending.delete(item.path);
        for (const item of batch) {
          try {
            await worker(item);
            this.completed += 1;
          } catch (error) {
            this.failed += 1;
            throw error;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      this.running = false;
    }
  }
}
