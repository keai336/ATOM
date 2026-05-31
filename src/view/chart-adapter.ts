import type {
  Chart as ChartType,
  ChartConfiguration,
  ChartTypeRegistry
} from "chart.js";

const thresholdLinePlugin = {
  id: "atomThresholds",
  afterDatasetsDraw(chart: any, _args: unknown, options: { thresholds?: Array<{ value: number; label?: string; color?: string }> } = {}) {
    const yScale = chart.scales.y;
    if (!yScale || !options.thresholds?.length) return;
    const { ctx, chartArea } = chart;
    for (const threshold of options.thresholds) {
      const y = yScale.getPixelForValue(threshold.value);
      if (y < chartArea.top || y > chartArea.bottom) continue;
      ctx.save();
      ctx.strokeStyle = threshold.color ?? "#dc2626";
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, y);
      ctx.lineTo(chartArea.right, y);
      ctx.stroke();
      if (threshold.label) {
        ctx.setLineDash([]);
        ctx.fillStyle = threshold.color ?? "#dc2626";
        ctx.font = "11px sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(threshold.label, chartArea.right - 4, y - 4);
      }
      ctx.restore();
    }
  }
};

let chartEnginePromise: Promise<any> | null = null;
let ChartClass: any = null;

async function ensureChartEngine(): Promise<any> {
  if (ChartClass) return ChartClass;
  if (!chartEnginePromise) {
    chartEnginePromise = (async () => {
      const chartModule = await import("./chart-engine");
      ChartClass = chartModule.Chart;
      ChartClass.register(
        chartModule.ArcElement,
        chartModule.BarController,
        chartModule.BarElement,
        chartModule.CategoryScale,
        chartModule.Filler,
        chartModule.DoughnutController,
        chartModule.Legend,
        chartModule.LinearScale,
        chartModule.LineController,
        chartModule.LineElement,
        chartModule.PointElement,
        chartModule.Tooltip,
        thresholdLinePlugin as any
      );
      return ChartClass;
    })();
  }
  return chartEnginePromise;
}

export interface LifeOSChartTheme {
  text: string;
  muted: string;
  grid: string;
  tooltipBackground: string;
  tooltipText: string;
  green: string;
  red: string;
  blue: string;
  orange: string;
  purple: string;
}

type ManagedChart = { destroy(): void; update(mode?: "none"): void; canvas?: HTMLCanvasElement | null };

const charts = new WeakMap<HTMLElement, ManagedChart>();
const liveCharts = new Set<ManagedChart>();
let themeObserver: MutationObserver | null = null;
let gcTimer: ReturnType<typeof setTimeout> | null = null;

export class ChartAdapter {
  static cleanOrphanedCharts(): void {
    for (const chart of liveCharts) {
      if (chart.canvas && !document.contains(chart.canvas)) {
        try {
          chart.destroy();
        } catch (e) {
          // Ignore
        }
        liveCharts.delete(chart);
      }
    }
    stopLifecycleWatchersIfIdle();
    scheduleGc();
  }

  static createChart<TType extends keyof ChartTypeRegistry>(
    container: HTMLElement,
    config: ChartConfiguration<TType>
  ): ChartType<TType> | null {
    ChartAdapter.cleanOrphanedCharts();
    ChartAdapter.destroyChart(container);
    const canvas = container.createEl("canvas", { cls: "atom-chartjs-canvas" }) as HTMLCanvasElement;
    const context = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    if (!context) {
      if (typeof canvas.remove === "function") canvas.remove();
      else canvas.parentElement?.removeChild(canvas);
      return null;
    }

    let realChart: any = null;
    let destroyed = false;

    const proxyChart = {
      canvas,
      destroy() {
        destroyed = true;
        if (realChart) {
          realChart.destroy();
          liveCharts.delete(realChart);
        }
        liveCharts.delete(proxyChart as any);
        stopLifecycleWatchersIfIdle();
      },
      update(mode?: "none") {
        if (realChart) {
          realChart.update(mode);
        }
      }
    };

    charts.set(container, proxyChart as any);
    liveCharts.add(proxyChart as any);

    ensureChartEngine().then((LoadedChartClass) => {
      if (destroyed || !document.contains(canvas)) {
        return;
      }
      try {
        const theme = ChartAdapter.theme(container);
        applyTheme(config, theme);
        realChart = new LoadedChartClass(context, config);
        liveCharts.add(realChart);
        if (destroyed) {
          realChart.destroy();
          liveCharts.delete(realChart);
        }
      } catch (e) {
        console.error("Failed to render async chart:", e);
      }
    });

    startThemeObserver();
    scheduleGc();
    return proxyChart as any;
  }

  static destroyChart(container: HTMLElement): boolean {
    const existing = charts.get(container);
    if (!existing) return false;
    existing.destroy();
    charts.delete(container);
    liveCharts.delete(existing);
    stopLifecycleWatchersIfIdle();
    return true;
  }

  static theme(container?: HTMLElement): LifeOSChartTheme {
    if (typeof getComputedStyle !== "function" || typeof document === "undefined") return defaultTheme();
    const source = container ?? document.body;
    const style = getComputedStyle(source);
    const rootStyle = getComputedStyle(document.body);
    const css = (name: string, fallback: string) =>
      style.getPropertyValue(name).trim()
      || rootStyle.getPropertyValue(name).trim()
      || fallback;
    return {
      text: css("--text-normal", "#2f3437"),
      muted: css("--text-muted", "#6b7280"),
      grid: colorWithAlpha(css("--text-muted", "#6b7280"), 0.18),
      tooltipBackground: css("--background-secondary", "#1f2937"),
      tooltipText: css("--text-normal", "#f8fafc"),
      green: css("--color-green", "#16a34a"),
      red: css("--color-red", "#dc2626"),
      blue: css("--color-blue", "#2563eb"),
      orange: css("--color-orange", "#ea580c"),
      purple: css("--color-purple", "#7c3aed")
    };
  }
}

function defaultTheme(): LifeOSChartTheme {
  return {
    text: "#2f3437",
    muted: "#6b7280",
    grid: "rgba(107, 114, 128, 0.18)",
    tooltipBackground: "#1f2937",
    tooltipText: "#f8fafc",
    green: "#16a34a",
    red: "#dc2626",
    blue: "#2563eb",
    orange: "#ea580c",
    purple: "#7c3aed"
  };
}

function applyTheme<TType extends keyof ChartTypeRegistry>(config: ChartConfiguration<TType>, theme: LifeOSChartTheme): void {
  const options = (config.options ?? {}) as Record<string, unknown>;
  const plugins = (options.plugins ?? {}) as Record<string, unknown>;
  const scales = (options.scales ?? {}) as Record<string, unknown>;
  config.options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 260 },
    ...options,
    plugins: {
      ...plugins,
      legend: {
        labels: { color: theme.muted, usePointStyle: true, boxWidth: 10 },
        ...(plugins.legend as Record<string, unknown> | undefined)
      },
      tooltip: {
        backgroundColor: theme.tooltipBackground,
        titleColor: theme.tooltipText,
        bodyColor: theme.tooltipText,
        borderColor: theme.grid,
        borderWidth: 1,
        displayColors: true,
        ...(plugins.tooltip as Record<string, unknown> | undefined)
      }
    },
    scales: {
      ...Object.fromEntries(Object.entries(scales).map(([key, scale]) => {
        const scaleObject = (scale ?? {}) as Record<string, unknown>;
        return [key, {
          grid: { color: theme.grid, ...((scaleObject.grid as Record<string, unknown> | undefined) ?? {}) },
          ticks: { color: theme.muted, ...((scaleObject.ticks as Record<string, unknown> | undefined) ?? {}) },
          title: { color: theme.muted, ...((scaleObject.title as Record<string, unknown> | undefined) ?? {}) },
          ...scaleObject
        }];
      }))
    }
  } as ChartConfiguration<TType>["options"];
}

function startThemeObserver(): void {
  if (themeObserver || typeof MutationObserver === "undefined" || typeof document === "undefined" || !liveCharts.size) return;
  themeObserver = new MutationObserver(() => {
    for (const chart of liveCharts) {
      if (chart.canvas && !document.contains(chart.canvas)) {
        chart.destroy();
        liveCharts.delete(chart);
        continue;
      }
      chart.update("none");
    }
    stopLifecycleWatchersIfIdle();
  });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });
}

function stopLifecycleWatchersIfIdle(): void {
  if (liveCharts.size) return;
  themeObserver?.disconnect();
  themeObserver = null;
  if (gcTimer) {
    clearTimeout(gcTimer);
    gcTimer = null;
  }
}

export function colorWithAlpha(color: string, alpha: number): string {
  const value = color.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
    const hex = value.length === 4
      ? value.slice(1).split("").map((item) => item + item).join("")
      : value.slice(1);
    const number = Number.parseInt(hex, 16);
    const red = (number >> 16) & 255;
    const green = (number >> 8) & 255;
    const blue = number & 255;
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
  if (value.startsWith("rgb(")) return value.replace(/^rgb\((.*)\)$/i, `rgba($1, ${alpha})`);
  return value;
}

function scheduleGc(): void {
  if (!liveCharts.size || gcTimer || typeof setTimeout === "undefined") return;
  gcTimer = setTimeout(() => {
    gcTimer = null;
    ChartAdapter.cleanOrphanedCharts();
    scheduleGc();
  }, 10000);
}
