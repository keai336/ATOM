import type { PrismExecutionResultV1 } from "../prism/prism-spec";

export type PrismBuilderPreviewStepRow = [label: string, value: string];

export function prismBuilderPreviewStepRows(result: PrismExecutionResultV1): PrismBuilderPreviewStepRow[] {
  const outputCount = result.spec.transform.kind === "group" ? result.buckets.length : result.records.length;
  const outputUnit = result.spec.transform.kind === "group" ? "桶" : "条";
  return [
    ["源", `${result.trace.selected.count} 条`],
    ["范围", `${result.trace.scoped.count} 条`],
    ["候选面", `${result.facetBuckets.length} 桶`],
    ["条件后", `${result.trace.filtered.count} 条`],
    ["输出", `${outputCount} ${outputUnit}`]
  ];
}

export function prismBuilderPreviewNotes(
  result: PrismExecutionResultV1,
  executionFlowSteps: string[]
): string[] {
  return [
    `执行顺序：${executionFlowSteps.join(" -> ")}`,
    ...result.trace.diagnostics
      .filter((diagnostic) => diagnostic.severity === "warning")
      .map((diagnostic) => diagnostic.message)
  ];
}

export function prismBuilderTraceStageLabel(stage: string | undefined): string {
  if (stage === "scope") return "范围";
  if (stage === "provenance") return "解析";
  if (stage === "facet") return "标签/链接";
  if (stage === "filter") return "字段";
  if (stage === "condition") return "条件";
  return "未命中";
}

export function renderPrismBuilderPreviewSemantics(
  container: HTMLElement,
  result: PrismExecutionResultV1,
  executionFlowSteps: string[]
): void {
  const metrics = container.createDiv({ cls: "atom-prism-builder-step-counts" });
  for (const [label, value] of prismBuilderPreviewStepRows(result)) {
    const step = metrics.createDiv({ cls: "atom-prism-builder-step-count" });
    step.createSpan({ cls: "atom-prism-builder-step-count-label", text: label });
    step.createSpan({ cls: "atom-prism-builder-step-count-value", text: value });
  }
  const notes = prismBuilderPreviewNotes(result, executionFlowSteps);
  if (notes.length) {
    const noteHost = container.createDiv({ cls: "atom-prism-builder-preview-notes" });
    for (const note of notes) noteHost.createDiv({ cls: "atom-prism-builder-preview-note", text: note });
  }
  renderPrismBuilderSemanticTrace(container, result);
}

function renderPrismBuilderSemanticTrace(container: HTMLElement, result: PrismExecutionResultV1): void {
  const traces = result.trace.recordTraces.slice(0, 8);
  if (!traces.length) return;
  const details = container.createEl("details", {
    cls: "atom-prism-builder-trace",
    attr: { "data-debug-surface": "prism-sample-trace" }
  });
  details.createEl("summary", { text: "高级排查：样本解释" });
  const list = details.createDiv({ cls: "atom-prism-builder-trace-list" });
  for (const trace of traces) {
    const row = list.createDiv({ cls: `atom-prism-builder-trace-row ${trace.included ? "is-included" : "is-excluded"}` });
    const header = row.createDiv({ cls: "atom-prism-builder-trace-header" });
    header.createSpan({ cls: "atom-prism-builder-trace-status", text: trace.included ? "包含" : `排除: ${prismBuilderTraceStageLabel(trace.excludedAt)}` });
    header.createSpan({ cls: "atom-prism-builder-trace-title", text: trace.displayText || trace.atomId });
    row.createDiv({ cls: "atom-prism-builder-trace-meta", text: `${trace.sourcePath}${trace.line ? `:${trace.line}` : ""}` });
    const reasons = [
      trace.scope,
      ...trace.provenance,
      ...trace.facets,
      ...trace.filters,
      ...trace.conditions
    ].filter((reason) => reason.status !== "skipped").slice(0, 8);
    const reasonHost = row.createDiv({ cls: "atom-prism-builder-trace-reasons" });
    for (const reason of reasons) {
      const reasonEl = reasonHost.createDiv({ cls: `atom-prism-builder-trace-reason is-${reason.status}` });
      reasonEl.createSpan({ cls: "atom-prism-builder-trace-stage", text: prismBuilderTraceStageLabel(reason.stage) });
      reasonEl.createSpan({ cls: "atom-prism-builder-trace-label", text: reason.detail ? `${reason.label} · ${reason.detail}` : reason.label });
    }
  }
}
