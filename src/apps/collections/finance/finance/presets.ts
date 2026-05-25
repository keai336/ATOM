import type { PrismPresetV1 } from "../../../../prism/prism-presets";
import { PRISM_PRESET_SCHEMA_V1 } from "../../../../prism/prism-presets";
import { PRISM_SCHEMA_V1 } from "../../../../prism/prism-spec";

export const financePrismPresets: PrismPresetV1[] = [{
  schema: PRISM_PRESET_SCHEMA_V1,
  id: "finance.prism-expense-tags",
  appId: "finance",
  label: "支出标签排行",
  description: "排除转账并限定支出金额后，按账单标签汇总金额与来源记录。",
  spec: {
    schema: PRISM_SCHEMA_V1,
    source: { kind: "atoms", atomType: "bill" },
    scope: { kind: "all" },
    facets: [{ dimension: "tag", exclude: ["转账"], match: "all" }],
    filters: [{ field: "amount", operator: "<", value: 0 }],
    transform: { kind: "group", groupBy: "tag" },
    measure: { kind: "sum", field: "amount" },
    visual: { kind: "rank", title: "支出标签排行" },
    limit: 20
  },
  allowedOverrides: ["filters", "visual", "title"]
}];
