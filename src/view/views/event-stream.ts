import type { ViewRegistry } from "../view-registry";
import * as Shared from "./shared";

type ActivityAtom = Shared.ActivityAtom;
const {
  ViewKit,
  formatSignedNumber,
  activityFilterAtoms,
  averageNonZero,
  renderFilterableTimelineSection,
  sum
} = Shared;

export function registerEventStreamView(
  registry: ViewRegistry
): void {
  registry.register("event-stream", async (container, context) => {
      const dataset = await context.consumers.activity.events();
      const items = activityFilterAtoms(dataset.items as Array<ActivityAtom & Record<string, unknown>>);
      ViewKit.renderMetricCards(container, {
        事件: items.length,
        总时长: formatSignedNumber(sum(items, "time")),
        情绪均值: formatSignedNumber(averageNonZero(items, "emotion")),
        来源文件: new Set(items.map((atom) => atom.sourcePath)).size
      });
      renderFilterableTimelineSection(container, context, {
        title: "事件流",
        emptyTitle: "暂无事件",
        items,
        storageKey: "event-stream:events",
        placeholder: "筛选事件"
      });
    });
}


