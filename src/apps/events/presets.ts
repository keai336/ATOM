import type { PrismPresetV1 } from "../../prism/prism-presets";
import { PRISM_PRESET_SCHEMA_V1 } from "../../prism/prism-presets";
import { PRISM_SCHEMA_V1 } from "../../prism/prism-spec";

export const eventsPrismPresets: PrismPresetV1[] = [{
  schema: PRISM_PRESET_SCHEMA_V1,
  id: "activity.prism-related-links",
  appId: "events",
  label: "活动关联页面排行",
  description: "按事件原子的直接对象链接聚合，查看最频繁关联的页面及来源记录。",
  spec: {
    schema: PRISM_SCHEMA_V1,
    source: { kind: "atoms", atomType: "event" },
    scope: { kind: "all" },
    transform: { kind: "group", groupBy: "link", linkRole: "object" },
    measure: { kind: "count" },
    visual: { kind: "rank", title: "活动关联页面排行" },
    limit: 20
  },
  allowedOverrides: ["filters", "visual", "title"]
}];
