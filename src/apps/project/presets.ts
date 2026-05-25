import type { PrismPresetV1 } from "../../prism/prism-presets";
import { PRISM_PRESET_SCHEMA_V1 } from "../../prism/prism-presets";
import { PRISM_SCHEMA_V1 } from "../../prism/prism-spec";

export const projectPrismPresets: PrismPresetV1[] = [{
  schema: PRISM_PRESET_SCHEMA_V1,
  id: "project.prism-current-activity-tags",
  appId: "project",
  label: "当前项目活动标签",
  description: "限定到链接当前项目的事件原子，再按标签聚合活动来源。",
  spec: {
    schema: PRISM_SCHEMA_V1,
    source: { kind: "atoms", atomType: "event" },
    scope: { kind: "linked-to-current", linkRole: "object" },
    transform: { kind: "group", groupBy: "tag" },
    measure: { kind: "count" },
    visual: { kind: "rank", title: "当前项目活动标签" },
    limit: 20
  },
  allowedOverrides: ["filters", "visual", "title"]
}];
