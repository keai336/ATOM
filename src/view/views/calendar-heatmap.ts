import type { App } from "obsidian";
import type { ViewRegistry } from "../view-registry";
import * as Shared from "./shared";

type ActivityAtom = Shared.ActivityAtom;
type ActivityFilterAtom = Shared.ActivityFilterAtom;

const {
  ViewKit,
  LifeOSUICore,
  formatSignedNumber,
  formatMoney,
  sum,
  activityFilterAtoms,
  groupActivityByDay,
  renderTimelineModule
} = Shared;

export function registerCalendarHeatmapView(
  registry: ViewRegistry
): void {
  registry.register("calendar-heatmap", async (container, context) => {
    const dataset = await context.consumers.activity.all();
    const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>);
    renderFilterableAggregate(container, items, "calendar-heatmap", "筛选日历原子", (body, visible) => {
      renderCalendarHeatmap(body, context, visible);
    });
  });
}

function renderCalendarHeatmap(container: HTMLElement, context: { app: App }, items: ActivityFilterAtom[]): void {
  const byDay = groupActivityByDay(items);
  ViewKit.renderMetricCards(container, {
    天数: byDay.length,
    原子: items.length,
    时间: formatSignedNumber(sum(items, "time")),
    净值: formatMoney(sum(items, "amount"))
  });
  LifeOSUICore.renderCalendarHeatmap(container, {
    app: context.app,
    title: "日历热力",
    days: byDay,
    count: byDay.length,
    detail: "范围/粒度导航 · 净值与专注双热力",
    sourceForDay: (day, series) => {
      const rows = day.items ?? [];
      const source = rows.find((item) => Math.abs(Number(series === "time" ? item.time : item.amount)) > 0) ?? rows[0];
      return source ? { sourcePath: source.sourcePath, line: source.line } : undefined;
    }
  });
  const recent = [...items].sort((left, right) => (right.occurredAt ?? 0) - (left.occurredAt ?? 0)).slice(0, 20);
  renderTimelineModule(context, container, "热力来源", recent as never);
}

function renderFilterableAggregate(
  container: HTMLElement,
  items: ActivityFilterAtom[],
  id: string,
  placeholder: string,
  callback: (body: HTMLElement, visible: ActivityFilterAtom[]) => void
): void {
  Shared.renderFilterableAggregate(container, items, id, placeholder, callback);
}
