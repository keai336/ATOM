import type { ViewRegistry } from "../../view/view-registry";
import { registerCalendarHeatmapView } from "../../view/views/calendar-heatmap";
import { registerDiaryProfileView } from "../../view/views/diary-profile";
import { registerEmotionChartView } from "../../view/views/emotion-chart";
import { registerEventStreamView } from "../../view/views/event-stream";

export function registerEventsAppViews(registry: ViewRegistry): void {
  registerDiaryProfileView(registry);
  registerEventStreamView(registry);
  registerCalendarHeatmapView(registry);
  registerEmotionChartView(registry);
}
