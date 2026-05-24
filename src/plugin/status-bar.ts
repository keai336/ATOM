import type { IndexerQueueState } from "../index/source-indexer";

export interface AtomStatusBarRuntime {
  status(): {
    started: boolean;
    backend: "indexeddb" | "memory";
    queue: IndexerQueueState | null;
    dirtyFiles: number;
  };
  subscribeStatus(listener: (status: ReturnType<AtomStatusBarRuntime["status"]>) => void): () => void;
  debugSnapshot(limit?: number): {
    dirtyFiles: number;
    telemetry: Record<string, number | string | boolean>;
    trace: Array<{ scope: string; event: string; path?: string; durationMs?: number; details?: Record<string, unknown> }>;
  };
}

export interface AtomStatusBarHost {
  openDiagnostics(): Promise<void>;
}

export class AtomStatusBarController {
  private unsubscribe: (() => void) | null = null;
  private latestStatus: ReturnType<AtomStatusBarRuntime["status"]> | null = null;

  constructor(
    private readonly item: HTMLElement,
    private readonly runtime: AtomStatusBarRuntime,
    private readonly host: AtomStatusBarHost
  ) {
    this.item.addClass("atom-status-bar");
    this.item.addEventListener("click", () => {
      void this.host.openDiagnostics();
    });
    this.render("starting");
  }

  start(): void {
    if (this.unsubscribe) return;
    if (!this.runtime.status().started) {
      this.render("starting");
      return;
    }
    this.unsubscribe = this.runtime.subscribeStatus((status) => {
      this.latestStatus = status;
      this.render();
    });
    this.render();
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.latestStatus = null;
  }

  refresh(): void {
    this.render();
  }

  private render(forcedState?: "starting"): void {
    const status = this.latestStatus ?? this.runtime.status();
    const queue = status.queue;
    const debug = status.started ? this.runtime.debugSnapshot(40) : null;
    const failed = queue?.failed ?? 0;
    const pending = queue?.pending ?? 0;
    const dirty = status.dirtyFiles;
    const running = !!queue?.running;

    const state = forcedState ?? statusBarState(status.started, running, pending, failed, dirty);
    this.item.toggleClass("is-starting", state === "starting");
    this.item.toggleClass("is-indexing", state === "indexing");
    this.item.toggleClass("is-dirty", state === "dirty");
    this.item.toggleClass("is-failed", state === "failed");
    this.item.toggleClass("is-idle", state === "idle");
    this.item.setText(statusBarLabel(state, pending, failed, dirty));
    this.item.setAttribute("title", statusBarTooltip(state, status.backend, queue, debug));
    this.item.setAttribute("aria-label", "atom index status");
  }
}

function statusBarState(
  started: boolean,
  running: boolean,
  pending: number,
  failed: number,
  dirty: number
): "starting" | "indexing" | "dirty" | "failed" | "idle" {
  if (!started) return "starting";
  if (failed > 0) return "failed";
  if (running || pending > 0) return "indexing";
  if (dirty > 0) return "dirty";
  return "idle";
}

function statusBarLabel(
  state: "starting" | "indexing" | "dirty" | "failed" | "idle",
  pending: number,
  failed: number,
  dirty: number
): string {
  if (state === "starting") return "⚛ …";
  if (state === "failed") return `⚛ ! ${failed}`;
  if (state === "indexing") return pending > 0 ? `⚛ ⟳ ${pending}` : "⚛ ⟳";
  if (state === "dirty") return `⚛ ◆ ${dirty}`;
  return "⚛ ✓";
}

function statusBarTooltip(
  state: "starting" | "indexing" | "dirty" | "failed" | "idle",
  backend: "indexeddb" | "memory",
  queue: IndexerQueueState | null | undefined,
  debug: ReturnType<AtomStatusBarRuntime["debugSnapshot"]> | null
): string {
  const recent = recentIndexedPaths(debug);
  const telemetry = debug?.telemetry ?? {};
  const lines = [
    `索引状态: ${statusBarStateLabel(state)}`,
    `backend: ${backend}`,
    `pending: ${queue?.pending ?? 0}`,
    `completed: ${queue?.completed ?? 0}`,
    `failed: ${queue?.failed ?? 0}`,
    `dirty: ${debug?.dirtyFiles ?? 0}`,
    `last index: ${queue?.lastIndexDuration ?? 0}ms`
  ];
  if (telemetry["index.lastDirtyPath"]) {
    lines.push(`最近变更: ${String(telemetry["index.lastDirtyPath"])}`);
  }
  if (recent.length) {
    lines.push("近期索引:");
    lines.push(...recent.map((path) => `- ${path}`));
  }
  lines.push("点击打开运行时诊断");
  return lines.join("\n");
}

function statusBarStateLabel(state: "starting" | "indexing" | "dirty" | "failed" | "idle"): string {
  if (state === "starting") return "启动中";
  if (state === "indexing") return "索引中";
  if (state === "dirty") return "等待刷新";
  if (state === "failed") return "索引异常";
  return "空闲";
}

function recentIndexedPaths(debug: ReturnType<AtomStatusBarRuntime["debugSnapshot"]> | null): string[] {
  if (!debug) return [];
  const paths: string[] = [];
  for (const event of [...debug.trace].reverse()) {
    if (event.scope !== "indexer" || event.event !== "parse.indexed" || !event.path) continue;
    if (!paths.includes(event.path)) paths.push(event.path);
    if (paths.length >= 5) break;
  }
  return paths;
}
