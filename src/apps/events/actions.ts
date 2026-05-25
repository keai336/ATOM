import {
  TODAY,
  dateValue,
  endpoint,
  field,
  formatNumber,
  linkValue,
  numberValue,
  selectField,
  tagText,
  textValue,
  viewAction,
  type AppActionTemplate
} from "../app-action-helpers";
import { renderPrismPresetBlock } from "../../prism/prism-presets";
import { eventsPrismPresets } from "./presets";

export const eventsActions: AppActionTemplate[] = [
  {
    id: "activity.event",
    appId: "events",
    category: "record",
    mode: "simple",
    label: "记录事件",
    description: "记录事件、关联对象、专注时间和心情值。",
    target: "editor",
    fields: [
      field("date", "日期/时间", "date", true, TODAY),
      field("description", "描述", "text", true, "完成一项事务"),
      field("related", "关联对象", "link", false, ""),
      field("tags", "标签", "tags", false, ""),
      field("focusMinutes", "专注时间", "number", false, 0),
      field("mood", "心情值", "number", false, 0)
    ],
    inputs: [endpoint("atom", "event", "事件原子")],
    outputs: [
      endpoint("atom", "event", "事件事实"),
      endpoint("resource", "activity.renderCount", "事件流统计"),
      endpoint("template", "activity:activity.event-stream.view", "事件流模板"),
      endpoint("view", "activity.event-stream", "事件流")
    ],
    impactPath: ["event atom", "activity consumers", "event-stream", "diary-profile"],
    render: (values, context) => {
      const focus = numberValue(values.focusMinutes, 0);
      const mood = numberValue(values.mood, 0);
      const valueLines: string[] = [];
      if (focus > 0 || mood > 0) {
        if (mood > 0) {
          valueLines.push(`  - ${focus}, ${mood}`);
        } else {
          valueLines.push(`  - ${focus}`);
        }
      }
      return [
        `- ${dateValue(values.date, context.currentDate)} ${textValue(values.description, "完成一项事务")} ${linkValue(values.related, "")} ${tagText(values.tags)}`.trim(),
        ...valueLines
      ].join("\n");
    }
  },
  {
    id: "activity.diary-profile",
    appId: "events",
    category: "view",
    mode: "simple",
    label: "插入日记画像",
    description: "插入当前日记或指定日记的画像视图。",
    target: "editor",
    templateId: "activity:activity.diary-profile.view",
    impactPath: ["event/bill atoms", "activity consumers", "diary-profile", "current note"],
    fields: [
      selectField("scope", "范围", [
        ["当前日记", "current"],
        ["指定日记路径", "path"]
      ], "current"),
      field("path", "日记路径", "text", false, "", "为空时使用当前文件。", { scope: "path" })
    ],
    inputs: [
      endpoint("atom", "event", "事件原子"),
      endpoint("atom", "bill", "账单原子")
    ],
    outputs: [
      endpoint("template", "activity:activity.diary-profile.view", "日记画像模板"),
      endpoint("view", "activity.diary-profile", "日记画像")
    ],
    render: (values) => {
      const path = textValue(values.path, "");
      const lines = ["```atom-view", "type: diary-profile"];
      if (textValue(values.scope, "current") === "path" && path) lines.push(`path: ${path}`);
      lines.push("```", "");
      return lines.join("\n");
    }
  },
  viewAction("activity.event-stream", "events", "插入事件流", "插入全局事件流视图。", "event-stream", "activity:activity.event-stream.view", ["event atom", "activity consumers", "event-stream"], {
    inputs: [endpoint("atom", "event", "事件原子")],
    outputs: [
      endpoint("template", "activity:activity.event-stream.view", "事件流模板"),
      endpoint("view", "activity.event-stream", "事件流")
    ]
  }),
  {
    id: "activity.calendar-heatmap",
    appId: "events",
    category: "view",
    mode: "simple",
    label: "插入活动热力图",
    description: "插入可按活动类型和指标切换的日历热力图。",
    target: "editor",
    templateId: "calendar-heatmap:calendar-heatmap.calendar-heatmap.view",
    impactPath: ["event/bill atoms", "calendar aggregation", "calendar-heatmap"],
    fields: [
      selectField("kind", "类型", [["账单", "账单"], ["专注", "专注"], ["全部", "全部"]], "全部"),
      selectField("measure", "指标", [["自动", "auto"], ["金额", "amount"], ["时间", "time"], ["次数", "count"]], "auto"),
      field("tags", "标签过滤", "tags", false, "")
    ],
    inputs: [
      endpoint("atom", "event", "事件原子"),
      endpoint("atom", "bill", "账单原子")
    ],
    outputs: [
      endpoint("template", "calendar-heatmap:calendar-heatmap.calendar-heatmap.view", "日历热力图模板"),
      endpoint("view", "calendar-heatmap.calendar-heatmap", "日历热力图")
    ],
    render: (values) => [
      "```atom-view",
      "type: calendar-heatmap",
      `kind: ${textValue(values.kind, "全部")}`,
      `measure: ${textValue(values.measure, "auto")}`,
      `tags: ${textValue(values.tags, "")}`,
      "```",
      ""
    ].join("\n")
  },
  {
    id: "activity.emotion-chart",
    appId: "events",
    category: "view",
    mode: "simple",
    label: "插入情绪趋势",
    description: "插入情绪趋势图。",
    target: "editor",
    templateId: "emotion-chart:emotion-chart.emotion-chart.view",
    impactPath: ["event atom", "mood values", "emotion-chart"],
    fields: [field("days", "天数", "number", false, 30)],
    inputs: [endpoint("atom", "event", "事件原子")],
    outputs: [
      endpoint("template", "emotion-chart:emotion-chart.emotion-chart.view", "情绪图模板"),
      endpoint("view", "emotion-chart.emotion-chart", "情绪趋势")
    ],
    render: (values) => `\`\`\`atom-view\ntype: emotion-chart\ndays: ${formatNumber(numberValue(values.days, 30))}\n\`\`\`\n`
  },
  {
    id: "activity.prism-related-links",
    appId: "events",
    category: "view",
    mode: "simple",
    label: "插入活动关联页面排行",
    description: "插入由事件应用维护的直接链接 Prism 聚合视图。",
    target: "editor",
    fields: [],
    inputs: [endpoint("atom", "event", "事件原子")],
    outputs: [endpoint("preset", "activity.prism-related-links", "活动关联页面 Prism 预设")],
    impactPath: ["event atom", "direct object links", "activity Prism preset", "rank view"],
    render: () => renderPrismPresetBlock(eventsPrismPresets[0])
  }
];
