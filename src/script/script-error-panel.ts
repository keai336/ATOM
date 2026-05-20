export type ScriptErrorKind = "SyntaxError" | "ReferenceError" | "Timeout" | "SecurityViolation" | "ScriptError";

export class ScriptSecurityError extends Error {
  constructor(message: string, readonly rule: string, readonly line?: number) {
    super(message);
    this.name = "SecurityViolation";
  }
}

export class ScriptTimeoutError extends Error {
  constructor(message: string, readonly elapsedMs: number, readonly line?: number) {
    super(message);
    this.name = "Timeout";
  }
}

export interface ScriptErrorPanelOptions {
  code: string;
  error: unknown;
  elapsedMs?: number;
}

export function renderScriptErrorPanel(container: HTMLElement, options: ScriptErrorPanelOptions): void {
  container.empty();
  addClasses(container, "lifeos-script", "atom-script", "is-error");
  const normalized = normalizeScriptError(options.error, options.code, options.elapsedMs);
  const panel = container.createDiv({ cls: "atom-script-error-panel" });
  panel.createDiv({ cls: "atom-script-error-title", text: normalized.title });
  panel.createDiv({ cls: "atom-script-error-message", text: normalized.message });
  if (normalized.detail) panel.createDiv({ cls: "atom-script-error-detail", text: normalized.detail });
  renderCodeFrame(panel, options.code, normalized.line);
  if (normalized.stack) {
    const details = panel.createEl("details", { cls: "atom-script-error-stack" });
    details.createEl("summary", { text: "完整堆栈" });
    details.createEl("pre", { text: normalized.stack });
  }
  const copy = panel.createEl("button", {
    cls: "atom-script-error-copy",
    text: "复制错误信息",
    attr: { type: "button" }
  });
  copy.addEventListener("click", () => {
    const text = `${normalized.title}\n${normalized.message}${normalized.stack ? `\n\n${normalized.stack}` : ""}`;
    void navigator.clipboard?.writeText(text);
  });
}

export function renderScriptEmptyState(container: HTMLElement): void {
  container.empty();
  addClasses(container, "lifeos-script", "atom-script", "is-empty");
  const panel = container.createDiv({ cls: "atom-script-empty" });
  panel.createDiv({ cls: "atom-script-empty-title", text: "空脚本" });
  panel.createDiv({ cls: "atom-script-empty-detail", text: "请在 lifeos-script 代码块中编写要执行的 JavaScript。" });
}

function normalizeScriptError(error: unknown, code: string, elapsedMs?: number): {
  title: string;
  message: string;
  detail?: string;
  line?: number;
  stack?: string;
} {
  if (error instanceof ScriptSecurityError) {
    return {
      title: "SecurityViolation",
      message: error.message,
      detail: `触发规则：${error.rule}`,
      line: error.line,
      stack: error.stack
    };
  }
  if (error instanceof ScriptTimeoutError) {
    return {
      title: "Timeout",
      message: error.message,
      detail: `执行耗时 ${error.elapsedMs}ms。请拆分逻辑、减少查询数据量，或避免同步死循环。`,
      line: error.line,
      stack: error.stack
    };
  }
  if (error instanceof Error) {
    const line = lineFromStack(error.stack) ?? fallbackSyntaxLine(error, code);
    const title = error.name || "ScriptError";
    return {
      title,
      message: error.message,
      line,
      stack: error.stack
    };
  }
  return {
    title: "ScriptError",
    message: String(error),
    detail: elapsedMs ? `执行耗时 ${elapsedMs}ms` : undefined
  };
}

function renderCodeFrame(container: HTMLElement, code: string, line?: number): void {
  const lines = code.split(/\r?\n/);
  const target = Math.max(1, Math.min(line ?? 1, lines.length || 1));
  const start = Math.max(1, target - 3);
  const end = Math.min(lines.length || 1, target + 3);
  const frame = container.createEl("pre", { cls: "atom-script-code-frame" });
  for (let index = start; index <= end; index += 1) {
    const row = frame.createEl("div", { cls: index === target ? "is-error-line" : "" });
    row.createEl("span", { cls: "atom-script-code-line-no", text: String(index).padStart(3, " ") });
    row.createEl("code", { text: lines[index - 1] ?? "" });
  }
}

function fallbackSyntaxLine(error: Error, code: string): number | undefined {
  if (error.name !== "SyntaxError") return undefined;
  return code.trim() ? 1 : undefined;
}

function lineFromStack(stack?: string): number | undefined {
  if (!stack) return undefined;
  const match = stack.match(/<anonymous>:(\d+):\d+/);
  if (!match) return undefined;
  const line = Number(match[1]) - 2;
  return Number.isFinite(line) && line > 0 ? line : undefined;
}

function addClasses(element: HTMLElement, ...classes: string[]): void {
  for (const value of classes) {
    for (const token of value.split(/\s+/).filter(Boolean)) element.addClass(token);
  }
}
