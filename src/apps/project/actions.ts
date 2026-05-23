import { endpoint, field, formatNumber, numberValue, objectAction, selectField, textValue, viewAction, type AppActionTemplate } from "../app-action-helpers";

export const projectActions: AppActionTemplate[] = [
  objectAction("project.create", "project", "新建项目", "创建项目对象页，用于项目画像、项目罗盘和预算/进度汇总。", "项目", [
    selectField("status", "状态", [["进行中", "active"], ["暂停", "paused"], ["已完成", "completed"], ["已取消", "canceled"]], "active"),
    field("goal", "目标", "text", false, ""),
    field("budget", "预算", "number", false, 0),
    field("progress", "进度", "number", false, 0)
  ], (values) => [
    "---",
    "tags: [项目]",
    `status: ${textValue(values.status, "active")}`,
    `goal: ${textValue(values.goal, "")}`,
    `budget: ${formatNumber(numberValue(values.budget, 0))}`,
    `progress: ${formatNumber(numberValue(values.progress, 0))}`,
    "---",
    "",
    `# ${textValue(values.name, "新项目")}`,
    ""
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
  })
];
