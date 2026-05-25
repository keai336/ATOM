import type { AppPackageManifest } from "../app-registry";
import { eventsPrismPresets } from "./presets";

export const eventsAppPackage: AppPackageManifest = {
  id: "events",
  title: "事件与日记",
  version: "1",
  description: "事件与日记应用消费事件、账单等活动原子，提供事件流、日记画像、日历热力和情绪图。",
  atomRefs: ["event", "bill"],
  objectRefs: [],
  contracts: ["activity", "calendar-heatmap", "emotion-chart"],
  consumes: [
    { atomRef: "event", relation: "any", description: "事件流、日记画像、热力图和情绪图消费事件原子。" },
    { atomRef: "bill", relation: "any", description: "日记画像按源文件展示当天账单原子。" }
  ],
  resources: ["activity.renderCount", "calendar-heatmap.renderCount", "emotion-chart.renderCount"],
  views: ["activity.event-stream", "activity.diary-profile", "calendar-heatmap.calendar-heatmap", "emotion-chart.emotion-chart"],
  templates: [
    "activity.event-stream.view",
    "activity.diary-profile.view",
    "calendar-heatmap.calendar-heatmap.view",
    "emotion-chart.emotion-chart.view"
  ],
  prismPresets: eventsPrismPresets,
  actions: [
    "activity.event",
    "activity.diary-profile",
    "activity.event-stream",
    "activity.calendar-heatmap",
    "activity.emotion-chart",
    "activity.prism-related-links"
  ],
  scripts: [
    { id: "register", path: "scripts/register.ts", kind: "register", description: "Registers the events app package with core." },
    { id: "actions", path: "actions.ts", kind: "utility", description: "Declares activity-owned user actions." },
    { id: "application-contract", path: "contract.ts", kind: "application-contract", description: "Owns activity contract metadata and diary profile template bindings." },
    { id: "view", path: "views.ts", kind: "view", description: "Registers event stream, diary profile, heatmap, and emotion views." }
  ],
  docs: ["README.md", "contract.md", "relation.mmd"],
  relationGraph: "event/bill atoms -> activity consumers -> event stream / diary profile / heatmap / emotion chart / link Prism preset"
};
