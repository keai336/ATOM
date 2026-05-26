import { ChartAdapter, colorWithAlpha } from "./chart-adapter";
import type {
  ChartSpec,
  DivergingBarChartSpec,
  DivergingBarDatum,
  DoughnutChartSpec,
  DualAxisLineChartPoint,
  DualAxisLineChartSpec,
  LineChartPoint,
  LineChartSeries,
  LineChartSpec
} from "./uicore";
import { ViewKit } from "./view-kit";

export function renderChartShell(container: HTMLElement, spec: ChartSpec): HTMLElement {
  const body = ViewKit.renderModuleShell(container, {
    title: spec.title,
    count: spec.count,
    detail: spec.detail
  });
  addClasses(body, "atom-uicore-chart-shell", spec.priority ? `is-${spec.priority}` : undefined, spec.className);
  return body;
}

export function renderDivergingBarChart(container: HTMLElement, spec: DivergingBarChartSpec): void {
  const rows = [...spec.rows]
    .filter((row) => Number.isFinite(row.value) && row.value !== 0)
    .sort((left, right) => Math.abs(right.value) - Math.abs(left.value))
    .slice(0, spec.maxRows ?? 12);
  const body = renderChartShell(container, {
    title: spec.title,
    count: spec.count ?? rows.length,
    detail: spec.detail,
    height: spec.height ?? 260,
    priority: spec.priority,
    className: spec.className
  });
  if (!rows.length) {
    ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无图表数据", spec.emptyDetail ?? "当前窗口内没有可绘制的记录。");
    return;
  }
  const chartHost = body.createDiv({ cls: "atom-chart-host" });
  chartHost.style.position = "relative";
  chartHost.style.height = `${spec.height ?? 260}px`;
  chartHost.style.width = "100%";
  const theme = ChartAdapter.theme(body);
  const chart = ChartAdapter.createChart(chartHost, {
    type: "bar",
    data: {
      labels: rows.map((row) => row.label),
      datasets: [{
        label: spec.title,
        data: rows.map((row) => row.value),
        backgroundColor: rows.map((row) => colorWithAlpha(row.value >= 0 ? theme.green : theme.red, 0.74)),
        borderColor: rows.map((row) => row.value >= 0 ? theme.green : theme.red),
        borderWidth: 1,
        borderRadius: 5,
        barPercentage: 0.82,
        categoryPercentage: 0.82
      }]
    },
    options: {
      indexAxis: "y",
      layout: { padding: { right: 14 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => {
              const row = rows[item.dataIndex];
              return [spec.valueLabel(row.value), row.meta].filter(Boolean).join(" · ");
            }
          }
        }
      },
      onClick: (_event, elements) => {
        const row = rows[elements[0]?.index ?? -1];
        if (row?.target && spec.onOpenTarget) spec.onOpenTarget(row);
      },
      scales: {
        x: {
          ticks: { callback: (value) => spec.valueLabel(Number(value)) }
        },
        y: {
          ticks: {
            autoSkip: false,
            callback: (_value, index) => rows[index]?.label ?? ""
          }
        }
      }
    }
  });
  if (!chart) {
    renderDivergingBarFallback(body, rows, spec.valueLabel);
  }
}

export function renderDoughnutChart(container: HTMLElement, spec: DoughnutChartSpec): void {
  const rows = [...spec.rows].filter((row) => Number.isFinite(row.value) && row.value !== 0).sort((left, right) => Math.abs(right.value) - Math.abs(left.value));
  const totalAbs = rows.reduce((sum, row) => sum + Math.abs(row.value), 0);
  const body = renderChartShell(container, {
    title: spec.title,
    count: spec.count ?? rows.length,
    detail: spec.detail,
    height: spec.height ?? 280,
    priority: spec.priority,
    className: spec.className
  });
  if (!rows.length) {
    ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无饼图数据", spec.emptyDetail ?? "当前窗口内没有可切分的记录。");
    return;
  }
  const chartHost = body.createDiv({ cls: "atom-chart-host" });
  chartHost.style.position = "relative";
  chartHost.style.height = `${spec.height ?? 280}px`;
  chartHost.style.width = "100%";
  const theme = ChartAdapter.theme(body);
  const palette = [theme.blue, theme.green, theme.orange, theme.purple, theme.red, "#06b6d4", "#84cc16", "#f59e0b", "#8b5cf6", "#ef4444"];
  const chart = ChartAdapter.createChart(chartHost, {
    type: "doughnut",
    data: {
      labels: rows.map((row) => row.label),
      datasets: [{
        label: spec.title,
        data: rows.map((row) => Math.abs(row.value)),
        backgroundColor: rows.map((_, index) => colorWithAlpha(palette[index % palette.length], 0.84)),
        borderColor: rows.map((_, index) => palette[index % palette.length]),
        borderWidth: 1,
        hoverOffset: 5
      }]
    },
    options: {
      cutout: "58%",
      plugins: {
        legend: { display: spec.legend !== false, position: "right" },
        tooltip: {
          callbacks: {
            label: (item) => {
              const row = rows[item.dataIndex];
              const percent = totalAbs ? `${(Math.abs(row.value) / totalAbs * 100).toFixed(1)}%` : "";
              return [row.label, spec.valueLabel(row.value), percent, row.meta].filter(Boolean).join(" · ");
            }
          }
        }
      },
      onClick: (_event, elements) => {
        const row = rows[elements[0]?.index ?? -1];
        if (row && spec.onSelect) spec.onSelect(row);
      }
    }
  });
  if (!chart) {
    const fallback = body.createDiv({ cls: "atom-doughnut-fallback" });
    for (const row of rows) {
      fallback.createDiv({ text: `${row.label} ${spec.valueLabel(row.value)}${row.meta ? ` · ${row.meta}` : ""}` });
    }
  }
}

export function renderLineChart(container: HTMLElement, spec: LineChartSpec): void {
  const points = spec.points.filter((point) => spec.series.some((series) => Number.isFinite(point.values[series.key])));
  const body = renderChartShell(container, {
    title: spec.title,
    count: spec.count ?? points.length,
    detail: spec.detail,
    height: spec.height ?? 290,
    priority: spec.priority,
    className: spec.className
  });
  spec.renderControls?.(body);
  if (!points.length || !spec.series.length) {
    ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无趋势数据", spec.emptyDetail ?? "当前窗口内没有可绘制的趋势记录。");
    return;
  }
  const chartHost = body.createDiv({ cls: "atom-chart-host" });
  chartHost.style.position = "relative";
  chartHost.style.height = `${spec.height ?? 290}px`;
  chartHost.style.width = "100%";
  const theme = ChartAdapter.theme(body);
  const chart = ChartAdapter.createChart(chartHost, {
    type: "line",
    data: {
      labels: points.map((point) => point.label ?? point.key),
      datasets: spec.series.map((series, index) => {
        const color = seriesColor(series, index, theme);
        const fill = series.fill ?? (spec.series.length === 1 || series.key === "net");
        return {
          label: series.label,
          data: points.map((point) => Number(point.values[series.key] ?? 0)),
          borderColor: color,
          backgroundColor: fill ? lineGradientFill(color) : colorWithAlpha(color, 0.08),
          pointBackgroundColor: color,
          pointBorderColor: color,
          pointRadius: series.radius ?? 3,
          pointHitRadius: series.hitRadius ?? Math.max(8, (series.radius ?? 3) + 6),
          pointHoverRadius: (series.radius ?? 3) + 2,
          borderWidth: series.key === "net" || spec.series.length === 1 ? 2.4 : 1.8,
          tension: series.tension ?? 0.32,
          fill
        };
      })
    },
    options: {
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: spec.legend !== false },
        atomThresholds: {
          thresholds: (spec.thresholds ?? []).map((threshold) => ({ ...threshold, color: theme.red }))
        },
        tooltip: {
          callbacks: {
            label: (item: { dataIndex: number; datasetIndex: number; parsed: { y?: number | null } }) => {
              const point = points[item.dataIndex];
              const series = spec.series[item.datasetIndex];
              return spec.pointLabel?.(point, series) ?? `${series.label} ${spec.valueLabel(Number(item.parsed.y ?? 0))}`;
            }
          }
        }
      } as never,
      scales: {
        x: {
          ticks: {
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 7,
            callback: (_value, index) => shortAxisDate(points[index]?.label ?? points[index]?.key ?? "")
          }
        },
        y: {
          beginAtZero: spec.scale === "positive",
          ticks: { callback: (value) => spec.valueLabel(Number(value)) }
        }
      }
    }
  });
  if (!chart) {
    renderLineChartFallback(body, points, spec);
  }
}

export function renderDualAxisLineChart(container: HTMLElement, spec: DualAxisLineChartSpec): HTMLElement {
  const points = spec.points.filter((point) => Number.isFinite(point.leftValue) || Number.isFinite(point.rightValue));
  const body = renderChartShell(container, {
    title: spec.title,
    count: spec.count ?? points.length,
    detail: spec.detail,
    height: spec.height ?? 290,
    priority: spec.priority,
    className: spec.className
  });
  if (!points.length) {
    ViewKit.renderEmptyState(body, spec.emptyTitle ?? "暂无趋势数据", spec.emptyDetail ?? "当前窗口内没有可绘制的趋势记录。");
    return body;
  }
  const chartHost = body.createDiv({ cls: "atom-chart-host" });
  chartHost.style.position = "relative";
  chartHost.style.height = `${spec.height ?? 290}px`;
  chartHost.style.width = "100%";
  const theme = ChartAdapter.theme(body);
  const chart = ChartAdapter.createChart(chartHost, {
    type: "line",
    data: {
      labels: points.map((point) => point.label ?? point.key),
      datasets: [
        {
          label: spec.leftAxis.label,
          data: points.map((point) => point.leftValue),
          yAxisID: "left",
          borderColor: theme.orange,
          backgroundColor: colorWithAlpha(theme.orange, 0.12),
          pointBackgroundColor: theme.orange,
          pointBorderColor: theme.orange,
          pointRadius: spec.leftAxis.radius ?? 4,
          tension: 0.3,
          fill: false
        },
        {
          label: spec.rightAxis.label,
          data: points.map((point) => point.rightValue),
          yAxisID: "right",
          borderColor: theme.purple,
          backgroundColor: colorWithAlpha(theme.purple, 0.12),
          pointBackgroundColor: theme.purple,
          pointBorderColor: theme.purple,
          pointRadius: spec.rightAxis.radius ?? 4,
          tension: 0.3,
          fill: false
        }
      ]
    },
    options: {
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: spec.legend !== false },
        tooltip: {
          callbacks: {
            label: (item) => {
              const point = points[item.dataIndex];
              const axis = item.datasetIndex === 0 ? "left" : "right";
              const axisSpec = axis === "left" ? spec.leftAxis : spec.rightAxis;
              const value = axis === "left" ? point.leftValue : point.rightValue;
              return spec.pointLabel?.(point, axis) ?? `${axisSpec.label} ${axisSpec.valueLabel(value)}`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: {
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 8,
            callback: (_value, index) => shortAxisDate(points[index]?.label ?? points[index]?.key ?? "")
          }
        },
        left: {
          position: "left",
          min: spec.leftAxis.domain?.min,
          max: spec.leftAxis.domain?.max,
          ticks: { callback: (value) => spec.leftAxis.valueLabel(Number(value)) }
        },
        right: {
          position: "right",
          min: spec.rightAxis.domain?.min,
          max: spec.rightAxis.domain?.max,
          grid: { drawOnChartArea: false },
          ticks: { callback: (value) => spec.rightAxis.valueLabel(Number(value)) }
        }
      }
    }
  });
  if (!chart) {
    renderDualAxisLineChartFallback(body, points, spec);
  }
  return body;
}

function renderDivergingBarFallback(container: HTMLElement, rows: DivergingBarDatum[], valueLabel: (value: number) => string): void {
  const list = container.createDiv({ cls: "atom-cost-trend-fallback atom-uicore-chart-fallback" });
  for (const row of rows) list.createDiv({ text: `${row.label} ${valueLabel(row.value)}${row.meta ? ` · ${row.meta}` : ""}` });
}

function renderLineChartFallback(container: HTMLElement, points: LineChartPoint[], spec: LineChartSpec): void {
  const list = container.createDiv({ cls: "atom-cost-trend-fallback atom-uicore-chart-fallback" });
  for (const point of points) {
    const values = spec.series
      .map((series) => `${series.label} ${spec.valueLabel(Number(point.values[series.key] ?? 0))}`)
      .join(" · ");
    list.createDiv({ text: `${point.label ?? point.key} ${values}` });
  }
  for (const threshold of spec.thresholds ?? []) {
    list.createDiv({ text: `${threshold.label ?? "阈值"} ${spec.valueLabel(threshold.value)}` });
  }
  if (spec.legend !== false) renderLineChartLegend(container, spec.series);
}

function renderLineChartLegend(container: HTMLElement, series: LineChartSeries[]): void {
  const legend = container.createDiv({ cls: "atom-finance-legend" });
  for (const itemSpec of series) {
    const item = legend.createDiv({ cls: `atom-finance-legend-item is-${itemSpec.key}` });
    item.createDiv({ cls: "atom-finance-legend-line" });
    item.createDiv({ text: itemSpec.label });
  }
}

function renderDualAxisLineChartFallback(container: HTMLElement, points: DualAxisLineChartPoint[], spec: DualAxisLineChartSpec): void {
  const list = container.createDiv({ cls: "atom-cost-trend-fallback atom-uicore-chart-fallback" });
  for (const point of points.slice(-60)) {
    list.createDiv({
      text: `${point.label ?? point.key} ${spec.leftAxis.label} ${spec.leftAxis.valueLabel(point.leftValue)} · ${spec.rightAxis.label} ${spec.rightAxis.valueLabel(point.rightValue)}`
    });
  }
  if (spec.legend !== false) renderDualAxisLegend(container, spec);
}

function renderDualAxisLegend(container: HTMLElement, spec: DualAxisLineChartSpec): void {
  const legend = container.createDiv({ cls: "atom-finance-legend atom-dual-axis-legend" });
  const left = legend.createDiv({ cls: "atom-finance-legend-item is-left" });
  left.createDiv({ cls: "atom-finance-legend-line" });
  left.createDiv({ text: spec.leftAxis.label });
  const right = legend.createDiv({ cls: "atom-finance-legend-item is-right" });
  right.createDiv({ cls: "atom-finance-legend-line" });
  right.createDiv({ text: spec.rightAxis.label });
}

function seriesColor(series: LineChartSeries, index: number, theme: ReturnType<typeof ChartAdapter.theme>): string {
  const marker = `${series.key} ${series.className ?? ""} ${series.pointClassName ?? ""}`.toLowerCase();
  if (marker.includes("income")) return theme.green;
  if (marker.includes("expense")) return theme.red;
  if (marker.includes("net") || marker.includes("balance")) return theme.blue;
  return [theme.blue, theme.green, theme.red, theme.orange, theme.purple][index % 5];
}

function lineGradientFill(color: string): string | ((context: { chart?: { ctx?: CanvasRenderingContext2D; chartArea?: { top: number; bottom: number } } }) => string | CanvasGradient) {
  return (context) => {
    const ctx = context.chart?.ctx;
    const area = context.chart?.chartArea;
    if (!ctx || !area) return colorWithAlpha(color, 0.2);
    const gradient = ctx.createLinearGradient(0, area.top, 0, area.bottom);
    gradient.addColorStop(0, colorWithAlpha(color, 0.4));
    gradient.addColorStop(1, colorWithAlpha(color, 0));
    return gradient;
  };
}

function shortAxisDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[2]}-${match[3]}` : value;
}

function addClasses(element: HTMLElement, ...values: Array<string | null | undefined>): void {
  for (const value of values) {
    for (const token of String(value ?? "").split(/\s+/).filter(Boolean)) {
      element.addClass(token);
    }
  }
}
