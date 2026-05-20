import type { ScriptContext } from "./script-context";
import { renderScriptEmptyState, renderScriptErrorPanel, ScriptSecurityError, ScriptTimeoutError } from "./script-error-panel";

const MAX_SCRIPT_LENGTH = 10 * 1024;
const DEFAULT_TIMEOUT_MS = 5000;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<unknown>;

export interface ScriptBlockRunnerOptions {
  timeoutMs?: number;
}

export class ScriptBlockRunner {
  constructor(private readonly options: ScriptBlockRunnerOptions = {}) {}

  async execute(code: string, context: ScriptContext): Promise<void> {
    context.container.empty();
    context.container.addClass("lifeos-script"); context.container.addClass("atom-script");
    if (!code.trim()) {
      renderScriptEmptyState(context.container);
      return;
    }
    const startedAt = Date.now();
    try {
      precheckScript(code);
      const names = Object.keys(context) as Array<keyof ScriptContext>;
      const values = names.map((name) => context[name]);
      const fn = new AsyncFunction(...names, `"use strict";\n${code}`);
      await withTimeout(Promise.resolve(fn(...values)), this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    } catch (error) {
      renderScriptErrorPanel(context.container, { code, error, elapsedMs: Date.now() - startedAt });
    }
  }
}

export function precheckScript(code: string): void {
  if (code.length > MAX_SCRIPT_LENGTH) {
    throw new ScriptSecurityError(`脚本长度 ${code.length} 字符超过 10KB 上限。`, "max-length");
  }
  const infiniteLoop = firstMatch(code, [
    { rule: "while-true", pattern: /\bwhile\s*\(\s*(?:true|1)\s*\)/ },
    { rule: "for-ever", pattern: /\bfor\s*\(\s*;\s*;\s*\)/ }
  ]);
  if (infiniteLoop) {
    throw new ScriptTimeoutError("检测到同步死循环模式，已阻止执行。", 0, infiniteLoop.line);
  }
  const violation = firstMatch(code, [
    { rule: "import", pattern: /\bimport\b|import\s*\(/ },
    { rule: "require", pattern: /\brequire\s*\(/ },
    { rule: "eval", pattern: /\beval\s*\(/ },
    { rule: "Function", pattern: /\bFunction\s*\(/ },
    { rule: "window.fetch", pattern: /\b(?:window\.)?fetch\s*\(/ },
    { rule: "XMLHttpRequest", pattern: /\bXMLHttpRequest\b/ },
    { rule: "navigator.sendBeacon", pattern: /\bnavigator\.sendBeacon\s*\(/ }
  ]);
  if (violation) {
    throw new ScriptSecurityError(`脚本包含被禁止的能力：${violation.rule}。lifeos-script 只能读取 LifeOS 数据并渲染 UI。`, violation.rule, violation.line);
  }
}

async function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new ScriptTimeoutError(`脚本执行超过 ${timeoutMs}ms。`, timeoutMs)), timeoutMs);
  });
  try {
    return await Promise.race([task, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function firstMatch(code: string, rules: Array<{ rule: string; pattern: RegExp }>): { rule: string; line: number } | null {
  for (const item of rules) {
    const match = item.pattern.exec(code);
    if (match?.index !== undefined) return { rule: item.rule, line: lineAt(code, match.index) };
  }
  return null;
}

function lineAt(code: string, index: number): number {
  return code.slice(0, index).split(/\r?\n/).length;
}
