import { endpoint, objectAction, selectField, textValue, viewAction, type AppActionTemplate } from "../app-action-helpers";

export const taskActions: AppActionTemplate[] = [
  objectAction("task.create", "task", "新建任务", "创建任务对象页；任务不是共享原子，任务状态由对象配置和 taskSummary 承接。", "任务", [
    selectField("status", "状态", [["进行中", "active"], ["暂停", "paused"], ["已完成", "completed"], ["已取消", "canceled"]], "active")
  ], (values) => [
    "---",
    "tags: [任务]",
    `status: ${textValue(values.status, "active")}`,
    "---",
    "",
    `# ${textValue(values.name, "新任务")}`,
    ""
  ].join("\n"), ["task object", "taskSummary", "task-profile", "task-compass"], "task:task.object", {
    inputs: [endpoint("object", "task", "任务对象")],
    outputs: [
      endpoint("object", "task", "任务对象页"),
      endpoint("resource", "taskSummary", "任务汇总"),
      endpoint("template", "task:task.object", "任务对象模板"),
      endpoint("view", "task.profile", "任务画像")
    ]
  }),
  viewAction("task.profile", "task", "插入任务画像", "插入任务画像视图。", "task-profile", "task:task.profile-view", ["task object", "taskSummary", "task-profile"], {
    inputs: [
      endpoint("object", "task", "任务对象"),
      endpoint("resource", "taskSummary", "任务汇总")
    ],
    outputs: [
      endpoint("template", "task:task.profile-view", "任务画像模板"),
      endpoint("view", "task.profile", "任务画像")
    ]
  }),
  viewAction("task.collection", "task", "插入任务罗盘", "插入任务集合视图。", "task-compass", "task:task.collection-view", ["taskSummary", "task-compass"], {
    inputs: [endpoint("resource", "taskSummary", "任务汇总")],
    outputs: [
      endpoint("template", "task:task.collection-view", "任务集合模板"),
      endpoint("view", "task.collection", "任务罗盘")
    ]
  })
];
