import { endpoint, field, formatNumber, numberValue, objectAction, selectField, textValue, viewAction, type AppActionTemplate } from "../app-action-helpers";
import { renderPrismPresetBlock } from "../../prism/prism-presets";
import { projectPrismPresets } from "./presets";

export const projectActions: AppActionTemplate[] = [
  objectAction("project.create", "project", "新建项目", "创建项目对象页，用于项目画像、项目罗盘和投入产出汇总。", "项目", [
    selectField("status", "状态", [["活跃/其他", "active"], ["已归档", "归档"]], "active"),
    field("projectTag", "项目标签", "text", false, "健康"),
    field("expectedEffort", "期望努力值", "number", false, 100),
    field("expectedCost", "期望投入值", "number", false, 5000),
    field("goal", "项目目标", "text", false, "")
  ], (values) => [
    "---",
    "tags: [项目]",
    `status: ${textValue(values.status, "active")}`,
    `项目标签: ${textValue(values.projectTag, "健康")}`,
    `期望努力值: ${formatNumber(numberValue(values.expectedEffort, 100))}`,
    `期望投入值: ${formatNumber(numberValue(values.expectedCost, 5000))}`,
    `goal: ${textValue(values.goal, "")}`,
    "---",
    "",
    `# ${textValue(values.name, "新项目")}`,
    "",
    "## 字段说明与使用场景",
    "",
    "- `tags`: 系统标签。值为 `[项目]`。标志该文件为项目实体，用于大盘视图中进行汇总，由底层核心引擎进行统一检索。",
    "- `status`: 项目状态。标志是否为归档状态。可选值为 `active`（活跃/其他）、`归档`（已归档）。状态为“归档”时，项目会被收纳入罗盘的已归档分组中。",
    "- `项目标签`: 项目的自定义分组/分类标签（例如：健康、学习、工作）。将在罗盘视图的下拉框中自动抽取，提供极其流畅的精细过滤功能。",
    "- `期望努力值`: 期望投入的精力时间（小时）。可填入期望的课时数或努力指数，与项目关联的互动时间进行对比，动态得出“时间投入比”。",
    "- `期望投入值`: 项目金钱投入的上限预算。将结合项目相关的交易数据，实时算出并展示“金钱投入比”，并在投入超标时提供警告指示。",
    "- `goal`: 项目目标。以简短的话描述项目愿景。"
  ].join("\n"), ["project object", "projectSummary", "project-profile", "project-compass"], "project:project.object", {
    inputs: [endpoint("object", "project", "项目对象")],
    outputs: [
      endpoint("object", "project", "项目对象页"),
      endpoint("resource", "projectSummary", "项目汇总"),
      endpoint("template", "project:project.object", "项目对象模板"),
      endpoint("view", "project.profile", "项目画像")
    ]
  }),
  viewAction("project.profile", "project", "插入项目画像", "插入项目画像视图。", "project-profile", "project:project.profile-view", ["project object", "projectSummary", "project-profile"], {
    inputs: [
      endpoint("object", "project", "项目对象"),
      endpoint("resource", "projectSummary", "项目汇总")
    ],
    outputs: [
      endpoint("template", "project:project.profile-view", "项目画像模板"),
      endpoint("view", "project.profile", "项目画像")
    ]
  }),
  viewAction("project.collection", "project", "插入项目罗盘", "插入项目集合视图。", "project-compass", "project:project.collection-view", ["projectSummary", "project-compass"], {
    inputs: [endpoint("resource", "projectSummary", "项目汇总")],
    outputs: [
      endpoint("template", "project:project.collection-view", "项目集合模板"),
      endpoint("view", "project.collection", "项目罗盘")
    ]
  }),
  {
    id: "project.prism-current-activity-tags",
    appId: "project",
    category: "view",
    mode: "simple",
    label: "插入当前项目活动标签",
    description: "插入由项目应用维护的关联事件标签 Prism 聚合视图。",
    target: "editor",
    fields: [],
    inputs: [
      endpoint("object", "project", "当前项目"),
      endpoint("atom", "event", "事件原子")
    ],
    outputs: [endpoint("preset", "project.prism-current-activity-tags", "项目活动标签 Prism 预设")],
    impactPath: ["project object", "linked event atoms", "tag facet", "project Prism preset", "rank view"],
    render: () => renderPrismPresetBlock(projectPrismPresets[0])
  }
];
