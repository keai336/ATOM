import type { App } from "obsidian";
import { executePrism } from "../../prism/prism-executor";
import { parsePrismParams } from "../../prism/prism-serializer";
import type { PrismAggregateBucketV1, PrismEvidenceModeV1, PrismExecutionResultV1, PrismFacetedAtomV1, PrismSpecV1 } from "../../prism/prism-spec";
import { formatMoney, formatSignedNumber } from "../view-kit";
import { LifeOSUICore, type CalendarHeatmapDay, type CalendarHeatmapViewState } from "../uicore";
import type { ViewContext, ViewRegistry } from "../view-registry";

export function registerPrismView(registry: ViewRegistry): void {
  registry.register("prism", async (container, context, params) => {
    container.addClass("atom-prism-view");
    if (!context.store) throw new Error("Prism requires the runtime read-only index store.");
    const spec = parsePrismParams(params);
    const result = await executePrism(context.store, spec, { currentPath: activePath(context) });
    if (context.editPrism) {
      const toolbar = container.createDiv({ cls: "atom-prism-toolbar" });
      const edit = toolbar.createEl("button", {
        cls: "atom-prism-edit-button",
        text: "编辑",
        attr: { type: "button" }
      });
      edit.addEventListener("click", () => context.editPrism?.(params));
    }
    renderPrismResult(container, context.app, result);
  });
}

export function renderPrismResult(container: HTMLElement, app: App, result: PrismExecutionResultV1): void {
  const { spec } = result;
  const evidence = evidenceMode(spec);
  if (result.trace.diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    LifeOSUICore.renderBoundedList(container, {
      title: spec.visual.title ?? "棱镜诊断",
      items: result.trace.diagnostics,
      renderItem: (host, diagnostic) => host.createDiv({ text: diagnostic.message }),
      emptyTitle: "规格不可执行"
    });
    return;
  }
  switch (spec.visual.kind) {
    case "list":
      renderRecordList(container, app, result.records, spec);
      return;
    case "timeline":
      renderTimeline(container, app, result.records, spec);
      return;
    case "heatmap":
      renderHeatmap(container, app, result, spec, evidence);
      return;
    case "rank":
      renderRank(container, app, result, spec, evidence);
      break;
    case "doughnut":
      renderDoughnut(container, app, result, spec);
      break;
    case "line":
      renderLine(container, result, spec);
      break;
  }
  if (evidence === "panel") renderBucketDrilldown(container, app, result.buckets, spec);
}

function renderRecordList(container: HTMLElement, app: App, items: PrismFacetedAtomV1[], spec: PrismSpecV1): void {
  LifeOSUICore.renderRecordList(container, {
    app,
    title: spec.visual.title ?? "棱镜记录",
    items,
    pageSize: 20,
    detail: traceDetail(items.length, spec),
    emptyTitle: "暂无匹配原子",
    emptyDetail: "当前棱镜规格没有找到匹配的记录。",
    displayParts: (item) => item.displayParts,
    displayText: (item) => item.displayText,
    date: (item) => item.occurredAt ? new Date(item.occurredAt).toISOString().slice(0, 10) : "",
    tags: (item) => [...item.facetTags, ...item.facetLinks.map((link) => `[[${link.targetPath || link.targetName}|${link.label}]]`)],
    amount: (item) => finiteValue(item.value.amount),
    source: (item) => item
  });
}

function renderTimeline(container: HTMLElement, app: App, items: PrismFacetedAtomV1[], spec: PrismSpecV1): void {
  LifeOSUICore.renderTimeline(container, {
    app,
    title: spec.visual.title ?? "棱镜时间线",
    items,
    detail: traceDetail(items.length, spec),
    emptyTitle: "暂无匹配时间线",
    emptyDetail: "当前棱镜规格没有找到带时间的记录。",
    item: (item) => ({
      title: item.displayText,
      displayParts: item.displayParts,
      occurredAt: item.occurredAt,
      amount: finiteValue(item.value.amount),
      time: finiteValue(item.value.time),
      emotion: finiteValue(item.value.emotion),
      sourcePath: item.sourcePath,
      line: item.line
    })
  });
}

function renderRank(container: HTMLElement, app: App, result: PrismExecutionResultV1, spec: PrismSpecV1, evidence: PrismEvidenceModeV1): void {
  const body = LifeOSUICore.renderChartShell(container, {
    title: spec.visual.title ?? "棱镜排行",
    count: result.buckets.length,
    detail: traceDetail(result.records.length, spec)
  });
  LifeOSUICore.renderRankList(body, {
    app,
    label: spec.visual.title ?? "棱镜排行",
    rows: result.buckets.map((bucket) => ({
      label: bucket.label,
      value: bucket.value,
      count: bucket.count,
      money: spec.measure.field === "amount" ? bucket.value : undefined,
      meta: `${bucket.count} 条`,
      evidence: bucket.items
    })),
    pageSize: 20,
    showEvidence: evidence === "selected",
    formatValue: (value) => formatMeasure(value, spec)
  });
}

function renderDoughnut(container: HTMLElement, app: App, result: PrismExecutionResultV1, spec: PrismSpecV1): void {
  LifeOSUICore.renderDoughnutChart(container, {
    title: spec.visual.title ?? "棱镜占比",
    count: result.buckets.length,
    detail: traceDetail(result.records.length, spec),
    rows: result.buckets.map((bucket) => ({
      label: bucket.label,
      value: bucket.value,
      meta: `${bucket.count} 条`
    })),
    valueLabel: (value) => formatMeasure(value, spec),
    legend: true
  });
  void app;
}

function renderHeatmap(container: HTMLElement, app: App, result: PrismExecutionResultV1, spec: PrismSpecV1, evidence: PrismEvidenceModeV1): void {
  let period: CalendarHeatmapViewState | undefined;
  let selectedDay = "";
  let evidenceHost: HTMLElement | undefined;
  const renderEvidence = () => {
    if (!evidenceHost || !period) return;
    const keys = new Set(selectedDay ? [selectedDay] : period.visibleDays.map((day) => day.day));
    const items = uniqueItems(result.buckets.filter((bucket) => keys.has(bucket.key)).flatMap((bucket) => bucket.items));
    evidenceHost.empty();
    renderRecordList(evidenceHost, app, items, {
      ...spec,
      visual: { kind: "list", title: `${heatmapEvidenceRange(period, selectedDay)} 来源` }
    });
  };
  LifeOSUICore.renderCalendarHeatmap(container, {
    app,
    title: spec.visual.title ?? "棱镜热力图",
    count: result.buckets.length,
    detail: traceDetail(result.records.length, spec),
    days: result.buckets.map((bucket) => dayBucket(bucket, spec)),
    singleSeries: {
      label: measureLabel(spec),
      value: (day) => Number(day.value ?? 0),
      valueLabel: (value) => formatMeasure(value, spec),
      cellValueLabel: (value) => formatHeatmapCellMeasure(value, spec),
      itemValue: (item) => Number(item.seriesValue ?? 0),
      tone: spec.measure.kind === "count" || spec.measure.field === "time" ? "intensity" : "diverging"
    },
    emptyTitle: "暂无热力数据",
    emptyDetail: "当前棱镜规格没有找到可按日呈现的记录。",
    onViewChange: evidence === "panel" ? (view) => {
      period = view;
      if (selectedDay && !view.visibleDays.some((day) => day.day === selectedDay)) selectedDay = "";
      renderEvidence();
    } : undefined,
    onDaySelect: evidence === "panel" ? (day) => {
      selectedDay = day.day;
      renderEvidence();
    } : undefined
  });
  if (evidence === "panel") {
    const shell = container.createDiv({ cls: "atom-prism-drilldown atom-prism-period-evidence" });
    evidenceHost = shell.createDiv({ cls: "atom-prism-drilldown-host" });
    renderEvidence();
  }
}

function renderLine(container: HTMLElement, result: PrismExecutionResultV1, spec: PrismSpecV1): void {
  LifeOSUICore.renderLineChart(container, {
    title: spec.visual.title ?? "棱镜趋势",
    count: result.buckets.length,
    detail: traceDetail(result.records.length, spec),
    points: result.buckets.map((bucket) => ({ key: bucket.key, label: bucket.label, values: { value: bucket.value } })),
    series: [{ key: "value", label: measureLabel(spec) }],
    valueLabel: (value) => formatMeasure(value, spec),
    emptyTitle: "暂无趋势数据",
    emptyDetail: "当前棱镜规格没有找到可按日呈现的记录。"
  });
}

function renderBucketDrilldown(container: HTMLElement, app: App, buckets: PrismAggregateBucketV1[], spec: PrismSpecV1): void {
  if (!buckets.length) return;
  const shell = container.createDiv({ cls: "atom-prism-drilldown" });
  const controls = shell.createDiv({ cls: "atom-prism-bucket-controls" });
  const host = shell.createDiv({ cls: "atom-prism-drilldown-host" });
  const buttons: HTMLElement[] = [];
  const render = (bucket: PrismAggregateBucketV1) => {
    host.empty();
    renderRecordList(host, app, bucket.items, {
      ...spec,
      visual: { kind: "list", title: `${bucket.label} 来源` }
    });
  };
  buckets.slice(0, 20).forEach((bucket, index) => {
    const button = controls.createEl("button", {
      cls: `atom-prism-bucket-button${index === 0 ? " is-active" : ""}`,
      text: `${bucket.label} (${bucket.count})`,
      attr: { type: "button" }
    });
    buttons.push(button);
    button.addEventListener("click", () => {
      buttons.forEach((current) => current.removeClass("is-active"));
      button.addClass("is-active");
      render(bucket);
    });
  });
  render(buckets[0]);
}

function dayBucket(bucket: PrismAggregateBucketV1, spec: PrismSpecV1): CalendarHeatmapDay {
  return {
    day: bucket.key,
    count: bucket.count,
    value: bucket.value,
    net: spec.measure.field === "time" ? 0 : bucket.value,
    totalTime: spec.measure.field === "time" ? bucket.value : 0,
    items: bucket.items.map((item) => ({
      sourcePath: item.sourcePath,
      line: item.line,
      displayText: item.displayText,
      amount: finiteValue(item.value.amount),
      time: finiteValue(item.value.time),
      seriesValue: measuredItemValue(item, spec)
    }))
  };
}

function traceDetail(count: number, spec: PrismSpecV1): string {
  return `${count} 条 · ${spec.transform.kind === "group" ? `按 ${spec.transform.groupBy} 聚合` : "原始记录"} · ${measureLabel(spec)}`;
}

function measureLabel(spec: PrismSpecV1): string {
  if (spec.measure.kind === "count") return "条数";
  return spec.measure.field === "amount" ? "金额" : spec.measure.field === "time" ? "时间" : spec.measure.field ?? spec.measure.kind;
}

function formatMeasure(value: number, spec: PrismSpecV1): string {
  return spec.measure.field === "amount" ? formatMoney(value) : formatSignedNumber(value);
}

function formatHeatmapCellMeasure(value: number, spec: PrismSpecV1): string {
  if (spec.measure.field !== "amount") return formatMeasure(value, spec);
  const absolute = Math.abs(value);
  if (absolute >= 10000) return `${value < 0 ? "-" : ""}${trimCompactNumber(absolute / 10000)}w`;
  if (absolute >= 1000) return `${value < 0 ? "-" : ""}${trimCompactNumber(absolute / 1000)}k`;
  return String(Number(value.toFixed(2)));
}

function trimCompactNumber(value: number): string {
  return String(Number(value.toFixed(1)));
}

function finiteValue(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number !== 0 ? number : undefined;
}

function measuredItemValue(item: PrismFacetedAtomV1, spec: PrismSpecV1): number {
  if (spec.measure.kind === "count") return 1;
  const value = Number(item.value[spec.measure.field ?? ""] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function uniqueItems(items: PrismFacetedAtomV1[]): PrismFacetedAtomV1[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.atomId)) return false;
    seen.add(item.atomId);
    return true;
  });
}

function heatmapEvidenceRange(view: CalendarHeatmapViewState, selectedDay: string): string {
  if (selectedDay) return selectedDay;
  const start = dayKey(view.period.start);
  const end = dayKey(view.period.end);
  if (view.scope === "month") return start.slice(0, 7);
  if (view.scope === "year") return start.slice(0, 4);
  return `${start} 至 ${end}`;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function evidenceMode(spec: PrismSpecV1): PrismEvidenceModeV1 {
  if (spec.visual.evidence) return spec.visual.evidence;
  if (spec.visual.kind === "rank") return "selected";
  if (spec.visual.kind === "heatmap" || spec.visual.kind === "doughnut" || spec.visual.kind === "line") return "none";
  return "panel";
}

function activePath(context: ViewContext): string | undefined {
  return context.app.workspace.getActiveFile?.()?.path;
}
