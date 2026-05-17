import type { DiagnosticTraceEvent } from "../types";

export class RuntimeTraceBuffer {
  private readonly entries: DiagnosticTraceEvent[] = [];

  constructor(private readonly limit = 200) {}

  record(entry: Omit<DiagnosticTraceEvent, "time"> & { time?: number }): DiagnosticTraceEvent {
    const fullEntry: DiagnosticTraceEvent = {
      time: entry.time ?? Date.now(),
      scope: entry.scope,
      event: entry.event,
      path: entry.path,
      durationMs: entry.durationMs,
      details: entry.details
    };
    this.entries.push(fullEntry);
    if (this.entries.length > this.limit) this.entries.splice(0, this.entries.length - this.limit);
    return fullEntry;
  }

  snapshot(limit = this.limit): DiagnosticTraceEvent[] {
    return this.entries.slice(-Math.max(0, limit));
  }

  clear(): void {
    this.entries.length = 0;
  }
}
